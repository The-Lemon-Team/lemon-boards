import { NgZone } from '@angular/core';
import { clampNotePosition } from '@lemon/boards-sdk';
import { CanvasViewportState } from './board-guides.utils';
import { perfCount, perfMeasure } from './board-perf-monitor.service';

const PAN_THRESHOLD_PX = 4;
const PAN_MARGIN_X = 80;
const PAN_MARGIN_Y = 120;
const SCROLL_IDLE_MS = 140;
const VIEWPORT_SYNC_MS = 60;
const ZOOM_NOTIFY_MS = 90;
const ZOOM_LERP_RATE = 22;
const WHEEL_LINE_PX = 32;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2.0;
const STAGE_NO_PAN_SELECTOR = 'button, a, input, textarea, select, video, audio, .note-anchor, .sat-anchor, [data-no-drag]';
const STAGE_NO_HAND_PAN_SELECTOR = 'button, a, input, textarea, select, [data-no-drag]';
const STAGE_NO_CLICK_SELECTOR = '.note-anchor, .sat-anchor, button, a, input, textarea, select';

export type CanvasToolMode = 'select' | 'hand';

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function hasScrollableAncestor(target: HTMLElement | null, boundary: HTMLElement): boolean {
  return perfMeasure('stage.hasScrollableAncestor', () => {
    let el: HTMLElement | null = target;
    while (el && el !== boundary) {
      // Stop walking once we reach the transformed canvas wrapper: stage itself is never natively scrolled.
      if (el.classList.contains('board-surface') || el.classList.contains('board-scale')) {
        return false;
      }
      // Fast geometry check first avoids expensive getComputedStyle() on ~95% of non-overflowing nodes.
      if (el.scrollHeight > el.clientHeight + 2) {
        const overflowY = window.getComputedStyle(el).overflowY;
        if (overflowY === 'auto' || overflowY === 'scroll') {
          return true;
        }
      }
      el = el.parentElement;
    }
    return false;
  });
}

export interface StagePanCallbacks {
  getBoardSize: () => { width: number; height: number };
  onStageClick?: (point: { x: number; y: number; clientX: number; clientY: number }) => void;
  onZoomChange?: (zoom: number) => void;
  onToolModeChange?: (mode: CanvasToolMode) => void;
  /** Called outside NgZone so leaf HUDs (minimap/compass) can update without full-app CD. */
  onViewportChange?: (state: CanvasViewportState) => void;
  onPanningChange?: (isPanning: boolean) => void;
}

/**
 * Shared bounded canvas pan + cursor-anchored wheel zoom controller.
 * Runs pointer/wheel listeners outside NgZone with rAF-batched GPU transforms.
 */
export class BoardStagePanController {
  private observer?: ResizeObserver;
  private viewportWidth = 0;
  private viewportHeight = 0;
  private stageCenterX = 0;
  private stageCenterY = 0;
  private panX = 0;
  private panY = 0;
  private zoom = 1;
  private targetPanX = 0;
  private targetPanY = 0;
  private targetZoom = 1;
  private zoomAnimRafId = 0;
  private zoomAnimLastTs = 0;
  private toolMode: CanvasToolMode = 'select';
  private spacePressed = false;
  private rafId = 0;
  private isPanningActive = false;
  private lastViewportKey = '';
  private lastViewportNotifyTs = 0;
  private viewportTrailingTimer?: ReturnType<typeof setTimeout>;
  private lastZoomNotifyTs = 0;
  private lastNotifiedZoomPct = 100;
  private zoomTrailingTimer?: ReturnType<typeof setTimeout>;
  private scrollIdleTimer?: ReturnType<typeof setTimeout>;
  private suppressNextClick = false;
  private detachListeners: (() => void) | null = null;
  private stageEl: HTMLElement | null = null;
  private scaleEl: HTMLElement | null = null;
  private surfaceEl: HTMLElement | null = null;
  private panGesture: {
    pointerId: number;
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
    moved: boolean;
  } | null = null;

  constructor(
    private readonly ngZone: NgZone,
    private readonly callbacks: StagePanCallbacks,
  ) {}

  attach(
    _hostEl: HTMLElement,
    stageEl: HTMLElement,
    scaleEl: HTMLElement,
    surfaceEl: HTMLElement,
  ): void {
    this.detach();
    this.stageEl = stageEl;
    this.scaleEl = scaleEl;
    this.surfaceEl = surfaceEl;

    this.ngZone.runOutsideAngular(() => {
      if (typeof ResizeObserver !== 'undefined') {
        this.observer = new ResizeObserver((entries) => {
          const rect = entries[0]?.contentRect;
          if (!rect || rect.width <= 0 || rect.height <= 0) return;
          this.viewportWidth = rect.width;
          this.viewportHeight = rect.height;
          this.refreshStageCenter();
          this.clampAndApply();
        });
        this.observer.observe(stageEl);
      }

      const onPointerDown = (event: PointerEvent) => this.onPointerDown(event, stageEl);
      const onPointerMove = (event: PointerEvent) => this.onPointerMove(event, stageEl);
      const onPointerUp = (event: PointerEvent) => this.onPointerUp(event, stageEl);
      const onWheel = (event: WheelEvent) => this.onWheel(event, stageEl);
      const onClick = (event: MouseEvent) => this.onClick(event);
      const onAuxClick = (event: MouseEvent) => {
        if (event.button === 1) event.preventDefault();
      };
      const onKeyDown = (event: KeyboardEvent) => this.onKeyDown(event, stageEl);
      const onKeyUp = (event: KeyboardEvent) => this.onKeyUp(event, stageEl);
      const onWindowBlur = () => {
        if (this.spacePressed) {
          this.spacePressed = false;
          this.syncStageToolClass();
        }
      };

      stageEl.addEventListener('pointerdown', onPointerDown, { capture: true });
      stageEl.addEventListener('pointermove', onPointerMove, { passive: true });
      stageEl.addEventListener('pointerup', onPointerUp);
      stageEl.addEventListener('pointercancel', onPointerUp);
      stageEl.addEventListener('wheel', onWheel, { passive: false });
      stageEl.addEventListener('click', onClick);
      stageEl.addEventListener('auxclick', onAuxClick);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onWindowBlur);

      this.detachListeners = () => {
        stageEl.removeEventListener('pointerdown', onPointerDown, { capture: true });
        stageEl.removeEventListener('pointermove', onPointerMove);
        stageEl.removeEventListener('pointerup', onPointerUp);
        stageEl.removeEventListener('pointercancel', onPointerUp);
        stageEl.removeEventListener('wheel', onWheel);
        stageEl.removeEventListener('click', onClick);
        stageEl.removeEventListener('auxclick', onAuxClick);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onWindowBlur);
      };
    });

    this.syncStageToolClass();
    this.viewportWidth = stageEl.clientWidth || this.viewportWidth;
    this.viewportHeight = stageEl.clientHeight || this.viewportHeight;
    this.refreshStageCenter();
    this.syncTargetsToCurrent();
    this.applyTransform(true);
  }

  detach(): void {
    this.observer?.disconnect();
    this.observer = undefined;
    this.detachListeners?.();
    this.detachListeners = null;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.stopZoomAnimation();
    if (this.scrollIdleTimer) {
      clearTimeout(this.scrollIdleTimer);
      this.scrollIdleTimer = undefined;
    }
    if (this.viewportTrailingTimer) {
      clearTimeout(this.viewportTrailingTimer);
      this.viewportTrailingTimer = undefined;
    }
    if (this.zoomTrailingTimer) {
      clearTimeout(this.zoomTrailingTimer);
      this.zoomTrailingTimer = undefined;
    }
  }

  getZoom(): number {
    return this.zoom;
  }

  getViewportState(): CanvasViewportState {
    const { width: boardWidth, height: boardHeight } = this.callbacks.getBoardSize();
    return {
      panX: this.panX,
      panY: this.panY,
      zoom: this.zoom,
      viewportWidth: this.viewportWidth || (this.stageEl?.clientWidth ?? 1200),
      viewportHeight: this.viewportHeight || (this.stageEl?.clientHeight ?? 800),
      boardWidth,
      boardHeight,
      isPanning: this.isPanningActive,
    };
  }

  getToolMode(): CanvasToolMode {
    return this.toolMode;
  }

  setToolMode(mode: CanvasToolMode): void {
    if (this.toolMode === mode) return;
    this.toolMode = mode;
    this.syncStageToolClass();
    if (this.callbacks.onToolModeChange) {
      this.ngZone.run(() => this.callbacks.onToolModeChange?.(mode));
    }
  }

  private isEffectiveHandMode(): boolean {
    return this.toolMode === 'hand' || this.spacePressed;
  }

  private syncStageToolClass(): void {
    if (!this.stageEl) return;
    const hand = this.isEffectiveHandMode();
    this.stageEl.classList.toggle('is-hand-tool', hand);
    this.stageEl.classList.toggle('is-select-tool', !hand);
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    return Boolean(el && (el.closest('input, textarea, select') || el.isContentEditable));
  }

  private onKeyDown(event: KeyboardEvent, _stage: HTMLElement): void {
    if (this.isTypingTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Space' && !event.repeat) {
      event.preventDefault();
      this.spacePressed = true;
      this.syncStageToolClass();
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'v') {
      this.setToolMode('select');
    } else if (key === 'h') {
      this.setToolMode('hand');
    } else if (key === '0') {
      this.resetView();
    } else if (key === '1') {
      this.fitToViewport();
    } else if (key === '=' || key === '+') {
      this.stepZoom(0.15);
    } else if (key === '-') {
      this.stepZoom(-0.15);
    }
  }

  private onKeyUp(event: KeyboardEvent, _stage: HTMLElement): void {
    if (event.code === 'Space' && this.spacePressed) {
      this.spacePressed = false;
      this.syncStageToolClass();
    }
  }

  resetView(): void {
    this.animateToCamera(1, 0, 0);
  }

  fitToViewport(): void {
    const { width, height } = this.callbacks.getBoardSize();
    const vw = this.viewportWidth || (this.stageEl?.clientWidth ?? 1200);
    const vh = this.viewportHeight || (this.stageEl?.clientHeight ?? 800);
    const nextZoom = clampValue(
      Math.min((vw - 48) / Math.max(1, width), (vh - 190) / Math.max(1, height)),
      MIN_ZOOM,
      1,
    );
    this.animateToCamera(nextZoom, 0, 0);
  }

  stepZoom(delta: number): void {
    const nextZoom = clampValue(Math.round((this.targetZoom + delta) * 100) / 100, MIN_ZOOM, MAX_ZOOM);
    this.animateToCamera(nextZoom, this.targetPanX, this.targetPanY);
  }

  setZoom(nextZoom: number, anchorClient?: { x: number; y: number }, immediateNotify = false): void {
    const clamped = clampValue(nextZoom, MIN_ZOOM, MAX_ZOOM);
    const prevZoom = this.zoom;
    if (Math.abs(clamped - prevZoom) < 0.0002) return;

    let nextPanX = this.panX;
    let nextPanY = this.panY;
    if (anchorClient && this.stageEl) {
      const { vx, vy } = this.clientToStageOffset(anchorClient.x, anchorClient.y);
      const bx = (vx - this.panX) / prevZoom;
      const by = (vy - this.panY) / prevZoom;
      nextPanX = vx - bx * clamped;
      nextPanY = vy - by * clamped;
    }

    this.stopZoomAnimation();
    this.zoom = clamped;
    this.targetZoom = clamped;
    this.setPan(nextPanX, nextPanY, true, immediateNotify);
    this.targetPanX = this.panX;
    this.targetPanY = this.panY;
    this.notifyZoom(immediateNotify);
  }

  centerOnPoint(x: number, y: number): void {
    const { width, height } = this.callbacks.getBoardSize();
    this.animateToCamera(this.targetZoom, (width / 2 - x) * this.targetZoom, (height / 2 - y + 80) * this.targetZoom);
  }

  panToBoardPoint(x: number, y: number, immediate = true): void {
    this.stopZoomAnimation();
    const { width, height } = this.callbacks.getBoardSize();
    this.setPan((width / 2 - x) * this.zoom, (height / 2 - y) * this.zoom, immediate, true);
    this.syncTargetsToCurrent();
  }

  centerCanvas(): void {
    this.animateToCamera(this.targetZoom, 0, 0);
  }

  clampAndApply(): void {
    this.stopZoomAnimation();
    const limits = this.panLimits(this.zoom);
    this.panX = clampValue(this.panX, -limits.x, limits.x);
    this.panY = clampValue(this.panY, -limits.y, limits.y);
    this.syncTargetsToCurrent();
    this.applyTransform(true);
  }

  private panLimits(zoom = this.zoom): { x: number; y: number } {
    const { width: boardWidth, height: boardHeight } = this.callbacks.getBoardSize();
    const vw = this.viewportWidth || (this.stageEl?.clientWidth ?? 0);
    const vh = this.viewportHeight || (this.stageEl?.clientHeight ?? 0);
    const scaledW = boardWidth * zoom;
    const scaledH = boardHeight * zoom;
    const extraX = scaledW > vw - 120 ? PAN_MARGIN_X : 0;
    const extraY = scaledH > vh - 220 ? PAN_MARGIN_Y : 0;
    return {
      x: Math.max(0, (scaledW - vw) / 2 + extraX),
      y: Math.max(0, (scaledH - vh) / 2 + extraY),
    };
  }

  private refreshStageCenter(): void {
    if (!this.stageEl) return;
    const rect = this.stageEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.stageCenterX = rect.left + rect.width / 2;
      this.stageCenterY = rect.top + rect.height / 2;
    }
  }

  private clientToStageOffset(clientX: number, clientY: number): { vx: number; vy: number } {
    if (!this.stageCenterX && !this.stageCenterY) {
      this.refreshStageCenter();
    }
    return {
      vx: clientX - this.stageCenterX,
      vy: clientY - this.stageCenterY,
    };
  }

  private syncTargetsToCurrent(): void {
    this.targetZoom = this.zoom;
    this.targetPanX = this.panX;
    this.targetPanY = this.panY;
  }

  private stopZoomAnimation(): void {
    if (this.zoomAnimRafId) {
      cancelAnimationFrame(this.zoomAnimRafId);
      this.zoomAnimRafId = 0;
    }
    this.zoomAnimLastTs = 0;
  }

  private animateToCamera(nextZoom: number, nextPanX: number, nextPanY: number): void {
    const clampedZoom = clampValue(nextZoom, MIN_ZOOM, MAX_ZOOM);
    const limits = this.panLimits(clampedZoom);
    this.targetZoom = clampedZoom;
    this.targetPanX = clampValue(nextPanX, -limits.x, limits.x);
    this.targetPanY = clampValue(nextPanY, -limits.y, limits.y);
    if (this.stageEl) this.markScrolling(this.stageEl);
    this.startZoomAnimation();
  }

  private startZoomAnimation(): void {
    if (this.zoomAnimRafId) return;
    this.zoomAnimLastTs = performance.now();
    const step = (now: number) => {
      this.zoomAnimRafId = 0;
      const dt = Math.min(0.05, Math.max(0.004, (now - this.zoomAnimLastTs) / 1000));
      this.zoomAnimLastTs = now;
      const alpha = 1 - Math.exp(-dt * ZOOM_LERP_RATE);

      const dz = this.targetZoom - this.zoom;
      const dx = this.targetPanX - this.panX;
      const dy = this.targetPanY - this.panY;

      const settled = Math.abs(dz) < 0.0008 && Math.abs(dx) < 0.4 && Math.abs(dy) < 0.4;
      if (settled) {
        this.zoom = this.targetZoom;
        this.panX = this.targetPanX;
        this.panY = this.targetPanY;
        this.applyTransform(true);
        this.notifyZoom(true);
        return;
      }

      this.zoom += dz * alpha;
      const limits = this.panLimits(this.zoom);
      this.panX = clampValue(this.panX + dx * alpha, -limits.x, limits.x);
      this.panY = clampValue(this.panY + dy * alpha, -limits.y, limits.y);
      this.applyTransform(false);
      this.notifyZoom(false);
      if (this.stageEl) this.markScrolling(this.stageEl);
      this.zoomAnimRafId = requestAnimationFrame(step);
    };
    this.zoomAnimRafId = requestAnimationFrame(step);
  }

  private notifyZoom(immediate = false): void {
    if (!this.callbacks.onZoomChange) return;
    const emit = () => {
      this.lastZoomNotifyTs = performance.now();
      const rounded = Math.round(this.zoom * 100) / 100;
      const pct = Math.round(rounded * 100);
      if (!immediate && pct === this.lastNotifiedZoomPct) return;
      this.lastNotifiedZoomPct = pct;
      perfCount('stage.zoomNotifyZone');
      this.ngZone.run(() => this.callbacks.onZoomChange?.(rounded));
    };
    if (this.zoomTrailingTimer) {
      clearTimeout(this.zoomTrailingTimer);
      this.zoomTrailingTimer = undefined;
    }
    if (immediate) {
      emit();
      return;
    }
    const elapsed = performance.now() - this.lastZoomNotifyTs;
    const delay = elapsed >= ZOOM_NOTIFY_MS ? 16 : ZOOM_NOTIFY_MS - elapsed;
    this.zoomTrailingTimer = setTimeout(() => {
      this.zoomTrailingTimer = undefined;
      emit();
    }, delay);
  }

  private setPan(x: number, y: number, immediate = false, immediateNotify = false): void {
    const limits = this.panLimits();
    this.panX = clampValue(x, -limits.x, limits.x);
    this.panY = clampValue(y, -limits.y, limits.y);
    if (immediate) {
      this.applyTransform(immediateNotify);
    } else if (!this.rafId) {
      this.rafId = requestAnimationFrame(() => {
        this.rafId = 0;
        this.applyTransform(false);
      });
    }
  }

  private applyTransform(immediateNotify = false): void {
    if (!this.scaleEl) return;
    this.scaleEl.style.transform = `translate3d(${this.panX}px, ${this.panY}px, 0) scale(${this.zoom})`;
    this.scheduleViewportNotify(immediateNotify);
  }

  private scheduleViewportNotify(immediate: boolean): void {
    if (!this.callbacks.onViewportChange) return;
    if (this.viewportTrailingTimer) {
      clearTimeout(this.viewportTrailingTimer);
      this.viewportTrailingTimer = undefined;
    }
    const elapsed = performance.now() - this.lastViewportNotifyTs;
    if (immediate || elapsed >= VIEWPORT_SYNC_MS) {
      this.emitViewportNow();
    } else {
      this.viewportTrailingTimer = setTimeout(() => {
        this.viewportTrailingTimer = undefined;
        this.emitViewportNow();
      }, VIEWPORT_SYNC_MS - elapsed);
    }
  }

  private emitViewportNow(): void {
    if (!this.callbacks.onViewportChange) return;
    this.lastViewportNotifyTs = performance.now();
    const { width: boardWidth, height: boardHeight } = this.callbacks.getBoardSize();
    const vw = this.viewportWidth || (this.stageEl?.clientWidth ?? 0);
    const vh = this.viewportHeight || (this.stageEl?.clientHeight ?? 0);
    const px = Math.round(this.panX);
    const py = Math.round(this.panY);
    const z = Math.round(this.zoom * 1000) / 1000;
    const key = `${px}:${py}:${z}:${Math.round(vw)}:${Math.round(vh)}:${boardWidth}:${boardHeight}:${this.isPanningActive ? 1 : 0}`;
    if (key === this.lastViewportKey) return;
    this.lastViewportKey = key;
    const snapshot: CanvasViewportState = {
      panX: this.panX,
      panY: this.panY,
      zoom: this.zoom,
      viewportWidth: vw,
      viewportHeight: vh,
      boardWidth,
      boardHeight,
      isPanning: this.isPanningActive,
    };
    this.callbacks.onViewportChange(snapshot);
  }

  private markScrolling(stage: HTMLElement): void {
    stage.classList.add('is-scrolling');
    if (this.scrollIdleTimer) clearTimeout(this.scrollIdleTimer);
    this.scrollIdleTimer = setTimeout(() => {
      stage.classList.remove('is-scrolling');
      this.scrollIdleTimer = undefined;
    }, SCROLL_IDLE_MS);
  }

  private onPointerDown(event: PointerEvent, stage: HTMLElement): void {
    const isMiddle = event.button === 1;
    const isPrimary = event.button === 0;
    if (!isMiddle && !isPrimary) return;

    const target = event.target as HTMLElement | null;
    const handMode = this.isEffectiveHandMode();

    if (isMiddle) {
      if (target?.closest(STAGE_NO_HAND_PAN_SELECTOR)) return;
      event.preventDefault();
      event.stopPropagation();
    } else if (handMode) {
      if (target?.closest(STAGE_NO_HAND_PAN_SELECTOR)) return;
      event.preventDefault();
      event.stopPropagation();
    } else {
      if (target?.closest(STAGE_NO_PAN_SELECTOR)) return;
    }

    this.stopZoomAnimation();
    this.syncTargetsToCurrent();
    this.panGesture = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseX: this.panX,
      baseY: this.panY,
      moved: false,
    };
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without an active pointer capture target.
    }
  }

  private onPointerMove(event: PointerEvent, stage: HTMLElement): void {
    const gesture = this.panGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.moved && Math.hypot(dx, dy) < PAN_THRESHOLD_PX) return;
    if (!gesture.moved) {
      gesture.moved = true;
      this.isPanningActive = true;
      stage.classList.add('is-panning');
      if (this.callbacks.onPanningChange) {
        this.ngZone.run(() => this.callbacks.onPanningChange?.(true));
      }
    }
    this.setPan(gesture.baseX + dx, gesture.baseY + dy);
    this.targetPanX = this.panX;
    this.targetPanY = this.panY;
  }

  private onPointerUp(event: PointerEvent, stage: HTMLElement): void {
    const gesture = this.panGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.moved) this.suppressNextClick = true;
    this.panGesture = null;
    const wasPanning = this.isPanningActive;
    this.isPanningActive = false;
    stage.classList.remove('is-panning');
    if (wasPanning) {
      this.scheduleViewportNotify(true);
      if (this.callbacks.onPanningChange) {
        this.ngZone.run(() => this.callbacks.onPanningChange?.(false));
      }
    }
    try {
      if (stage.hasPointerCapture(event.pointerId)) {
        stage.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore if capture was already released.
    }
  }

  private onWheel(event: WheelEvent, stage: HTMLElement): void {
    if (Math.abs(event.deltaX) < 0.1 && Math.abs(event.deltaY) < 0.1) return;
    perfCount('stage.wheel');
    const target = event.target as HTMLElement | null;
    if (!event.ctrlKey && hasScrollableAncestor(target, stage)) return;

    event.preventDefault();
    const deltaScale = event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? Math.max(320, this.viewportHeight) : 1;
    const rawX = event.deltaX * deltaScale;
    const rawY = event.deltaY * deltaScale;

    if (event.shiftKey || (Math.abs(rawX) > Math.abs(rawY) && !event.ctrlKey)) {
      this.stopZoomAnimation();
      const dx = event.shiftKey && Math.abs(rawX) < 0.5 ? rawY : rawX;
      const dy = event.shiftKey && Math.abs(rawX) < 0.5 ? 0 : rawY;
      this.markScrolling(stage);
      this.setPan(this.panX - dx, this.panY - dy);
      this.syncTargetsToCurrent();
      return;
    }

    if (!this.scrollIdleTimer) this.refreshStageCenter();
    this.markScrolling(stage);
    const isTrackpadPinch = event.ctrlKey && event.deltaMode === 0 && Math.abs(rawY) < 48;

    if (isTrackpadPinch) {
      // Trackpad pinch gestures already emit continuous high-rate deltas: track 1:1 on next rAF.
      const factor = Math.exp(-clampValue(rawY, -60, 60) * 0.0085);
      const nextZoom = clampValue(this.targetZoom * factor, MIN_ZOOM, MAX_ZOOM);
      const { vx, vy } = this.clientToStageOffset(event.clientX, event.clientY);
      const bx = (vx - this.targetPanX) / this.targetZoom;
      const by = (vy - this.targetPanY) / this.targetZoom;
      const limits = this.panLimits(nextZoom);
      this.stopZoomAnimation();
      this.zoom = nextZoom;
      this.targetZoom = nextZoom;
      this.panX = clampValue(vx - bx * nextZoom, -limits.x, limits.x);
      this.panY = clampValue(vy - by * nextZoom, -limits.y, limits.y);
      this.targetPanX = this.panX;
      this.targetPanY = this.panY;
      if (!this.rafId) {
        this.rafId = requestAnimationFrame(() => {
          this.rafId = 0;
          this.applyTransform(false);
          this.notifyZoom(false);
        });
      }
      return;
    }

    // Mouse wheel (Ctrl+scroll or plain scroll): moderate per-notch step + smooth rAF glide.
    const clampedY = clampValue(rawY, -160, 160);
    const coeff = event.ctrlKey ? 0.0018 : 0.0014;
    const factor = Math.exp(-clampedY * coeff);
    const nextTargetZoom = clampValue(this.targetZoom * factor, MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(nextTargetZoom - this.targetZoom) < 0.0002) return;

    const { vx, vy } = this.clientToStageOffset(event.clientX, event.clientY);
    const bx = (vx - this.targetPanX) / this.targetZoom;
    const by = (vy - this.targetPanY) / this.targetZoom;
    const limits = this.panLimits(nextTargetZoom);
    this.targetZoom = nextTargetZoom;
    this.targetPanX = clampValue(vx - bx * nextTargetZoom, -limits.x, limits.x);
    this.targetPanY = clampValue(vy - by * nextTargetZoom, -limits.y, limits.y);
    this.startZoomAnimation();
  }

  private onClick(event: MouseEvent): void {
    if (this.suppressNextClick) {
      this.suppressNextClick = false;
      return;
    }
    if (!this.callbacks.onStageClick || !this.surfaceEl) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest(STAGE_NO_CLICK_SELECTOR)) return;
    const rect = this.surfaceEl.getBoundingClientRect();
    const { width, height } = this.callbacks.getBoardSize();
    const activeScale = rect.width / Math.max(1, width) || 1;
    const point = clampNotePosition({
      x: (event.clientX - rect.left) / activeScale,
      y: (event.clientY - rect.top) / activeScale,
      boardWidth: width,
      boardHeight: height,
      noteWidth: 264,
    });
    this.ngZone.run(() => {
      this.callbacks.onStageClick?.({
        x: point.x,
        y: point.y,
        clientX: event.clientX,
        clientY: event.clientY,
      });
    });
  }
}
