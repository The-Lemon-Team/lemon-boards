import { NgZone } from '@angular/core';
import { clampNotePosition } from '@lemon/boards-sdk';
import { CanvasViewportState } from './board-guides.utils';

const PAN_THRESHOLD_PX = 4;
const PAN_MARGIN_PX = 140;
const SCROLL_IDLE_MS = 120;
const VIEWPORT_SYNC_MS = 45;
const ZOOM_NOTIFY_MS = 55;
const WHEEL_LINE_PX = 32;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2.0;
const STAGE_NO_PAN_SELECTOR = 'button, a, input, textarea, select, video, audio, .note-anchor, [data-no-drag]';
const STAGE_NO_HAND_PAN_SELECTOR = 'button, a, input, textarea, select, [data-no-drag]';
const STAGE_NO_CLICK_SELECTOR = '.note-anchor, button, a, input, textarea, select';

export type CanvasToolMode = 'select' | 'hand';

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function hasScrollableAncestor(target: HTMLElement | null, boundary: HTMLElement): boolean {
  let el: HTMLElement | null = target;
  while (el && el !== boundary) {
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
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
  private panX = 0;
  private panY = 0;
  private zoom = 1;
  private toolMode: CanvasToolMode = 'select';
  private spacePressed = false;
  private rafId = 0;
  private isPanningActive = false;
  private lastViewportKey = '';
  private lastViewportNotifyTs = 0;
  private viewportTrailingTimer?: ReturnType<typeof setTimeout>;
  private lastZoomNotifyTs = 0;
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
    hostEl: HTMLElement,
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
          if (!rect) return;
          this.viewportWidth = rect.width;
          this.viewportHeight = rect.height;
          this.clampAndApply();
        });
        this.observer.observe(hostEl);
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
    this.applyTransform();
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
    this.setZoom(1);
    this.setPan(0, 0, true);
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
    this.zoom = nextZoom;
    this.panX = 0;
    this.panY = 0;
    this.applyTransform(true);
    this.notifyZoom(true);
  }

  stepZoom(delta: number): void {
    this.setZoom(this.zoom + delta, undefined, true);
  }

  setZoom(nextZoom: number, anchorClient?: { x: number; y: number }, immediateNotify = false): void {
    const clamped = clampValue(Math.round(nextZoom * 100) / 100, MIN_ZOOM, MAX_ZOOM);
    const prevZoom = this.zoom;
    if (Math.abs(clamped - prevZoom) < 0.001) return;

    let nextPanX = this.panX;
    let nextPanY = this.panY;
    if (anchorClient && this.stageEl) {
      const rect = this.stageEl.getBoundingClientRect();
      const vx = anchorClient.x - (rect.left + rect.width / 2);
      const vy = anchorClient.y - (rect.top + rect.height / 2);
      const bx = (vx - this.panX) / prevZoom;
      const by = (vy - this.panY) / prevZoom;
      nextPanX = vx - bx * clamped;
      nextPanY = vy - by * clamped;
    }

    this.zoom = clamped;
    this.setPan(nextPanX, nextPanY, true, immediateNotify);
    this.notifyZoom(immediateNotify);
  }

  centerOnPoint(x: number, y: number): void {
    const { width, height } = this.callbacks.getBoardSize();
    this.setPan((width / 2 - x) * this.zoom, (height / 2 - y + 80) * this.zoom, true, true);
  }

  panToBoardPoint(x: number, y: number, immediate = true): void {
    const { width, height } = this.callbacks.getBoardSize();
    this.setPan((width / 2 - x) * this.zoom, (height / 2 - y) * this.zoom, immediate, true);
  }

  centerCanvas(): void {
    this.setPan(0, 0, true, true);
  }

  clampAndApply(): void {
    const limits = this.panLimits();
    this.panX = clampValue(this.panX, -limits.x, limits.x);
    this.panY = clampValue(this.panY, -limits.y, limits.y);
    this.applyTransform(true);
  }

  private panLimits(): { x: number; y: number } {
    const { width: boardWidth, height: boardHeight } = this.callbacks.getBoardSize();
    const scaledW = boardWidth * this.zoom;
    const scaledH = boardHeight * this.zoom;
    return {
      x: Math.max(0, (scaledW - this.viewportWidth) / 2 + (scaledW > this.viewportWidth ? PAN_MARGIN_PX : 0)),
      y: Math.max(0, (scaledH - this.viewportHeight) / 2 + (scaledH > this.viewportHeight ? PAN_MARGIN_PX : 0)),
    };
  }

  private notifyZoom(immediate = false): void {
    if (!this.callbacks.onZoomChange) return;
    const emit = () => {
      this.lastZoomNotifyTs = performance.now();
      const value = this.zoom;
      this.ngZone.run(() => this.callbacks.onZoomChange?.(value));
    };
    if (this.zoomTrailingTimer) {
      clearTimeout(this.zoomTrailingTimer);
      this.zoomTrailingTimer = undefined;
    }
    const elapsed = performance.now() - this.lastZoomNotifyTs;
    if (immediate || elapsed >= ZOOM_NOTIFY_MS) {
      emit();
    } else {
      this.zoomTrailingTimer = setTimeout(() => {
        this.zoomTrailingTimer = undefined;
        emit();
      }, ZOOM_NOTIFY_MS - elapsed);
    }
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
    if (Math.abs(event.deltaX) < 0.5 && Math.abs(event.deltaY) < 0.5) return;
    const target = event.target as HTMLElement | null;
    if (!event.ctrlKey && hasScrollableAncestor(target, stage)) return;

    event.preventDefault();
    const deltaScale = event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? Math.max(320, this.viewportHeight) : 1;
    const rawX = event.deltaX * deltaScale;
    const rawY = event.deltaY * deltaScale;

    if (event.shiftKey || (Math.abs(rawX) > Math.abs(rawY) && !event.ctrlKey)) {
      const dx = event.shiftKey && Math.abs(rawX) < 0.5 ? rawY : rawX;
      const dy = event.shiftKey && Math.abs(rawX) < 0.5 ? 0 : rawY;
      this.markScrolling(stage);
      this.setPan(this.panX - dx, this.panY - dy);
      return;
    }

    this.markScrolling(stage);
    const factor = Math.exp(-rawY * (event.ctrlKey ? 0.004 : 0.0014));
    this.setZoom(this.zoom * factor, { x: event.clientX, y: event.clientY });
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
