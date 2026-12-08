import { NgZone } from '@angular/core';
import { clampNotePosition } from '@lemon/boards-sdk';

const PAN_THRESHOLD_PX = 4;
const PAN_MARGIN_PX = 24;
const SCROLL_IDLE_MS = 120;
const WHEEL_LINE_PX = 32;
const STAGE_NO_PAN_SELECTOR = 'button, a, input, textarea, select, video, audio, .note-anchor, [data-no-drag]';
const STAGE_NO_CLICK_SELECTOR = '.note-anchor, button, a, input, textarea, select';

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export interface StagePanCallbacks {
  getBoardSize: () => { width: number; height: number };
  onStageClick?: (point: { x: number; y: number; clientX: number; clientY: number }) => void;
}

/**
 * Shared 1:1 bounded canvas panning + wheel scroll controller.
 * Runs pointer/wheel listeners outside NgZone with rAF-batched GPU transforms.
 */
export class BoardStagePanController {
  private observer?: ResizeObserver;
  private viewportWidth = 0;
  private viewportHeight = 0;
  private panX = 0;
  private panY = 0;
  private rafId = 0;
  private scrollIdleTimer?: ReturnType<typeof setTimeout>;
  private suppressNextClick = false;
  private detachListeners: (() => void) | null = null;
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

      stageEl.addEventListener('pointerdown', onPointerDown);
      stageEl.addEventListener('pointermove', onPointerMove, { passive: true });
      stageEl.addEventListener('pointerup', onPointerUp);
      stageEl.addEventListener('pointercancel', onPointerUp);
      stageEl.addEventListener('wheel', onWheel, { passive: false });
      stageEl.addEventListener('click', onClick);

      this.detachListeners = () => {
        stageEl.removeEventListener('pointerdown', onPointerDown);
        stageEl.removeEventListener('pointermove', onPointerMove);
        stageEl.removeEventListener('pointerup', onPointerUp);
        stageEl.removeEventListener('pointercancel', onPointerUp);
        stageEl.removeEventListener('wheel', onWheel);
        stageEl.removeEventListener('click', onClick);
      };
    });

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
  }

  resetView(): void {
    this.setPan(0, 0, true);
  }

  centerOnPoint(x: number, y: number): void {
    const { width, height } = this.callbacks.getBoardSize();
    this.setPan(width / 2 - x, height / 2 - y + 80, true);
  }

  clampAndApply(): void {
    const limits = this.panLimits();
    this.panX = clampValue(this.panX, -limits.x, limits.x);
    this.panY = clampValue(this.panY, -limits.y, limits.y);
    this.applyTransform();
  }

  private panLimits(): { x: number; y: number } {
    const { width: boardWidth, height: boardHeight } = this.callbacks.getBoardSize();
    return {
      x: Math.max(0, (boardWidth - this.viewportWidth) / 2 + (boardWidth > this.viewportWidth ? PAN_MARGIN_PX : 0)),
      y: Math.max(0, (boardHeight - this.viewportHeight) / 2 + (boardHeight > this.viewportHeight ? PAN_MARGIN_PX : 0)),
    };
  }

  private setPan(x: number, y: number, immediate = false): void {
    const limits = this.panLimits();
    this.panX = clampValue(x, -limits.x, limits.x);
    this.panY = clampValue(y, -limits.y, limits.y);
    if (immediate) {
      this.applyTransform();
    } else if (!this.rafId) {
      this.rafId = requestAnimationFrame(() => {
        this.rafId = 0;
        this.applyTransform();
      });
    }
  }

  private applyTransform(): void {
    if (!this.scaleEl) return;
    this.scaleEl.style.transform = `translate3d(${this.panX}px, ${this.panY}px, 0)`;
  }

  private onPointerDown(event: PointerEvent, stage: HTMLElement): void {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest(STAGE_NO_PAN_SELECTOR)) return;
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
      stage.classList.add('is-panning');
    }
    this.setPan(gesture.baseX + dx, gesture.baseY + dy);
  }

  private onPointerUp(event: PointerEvent, stage: HTMLElement): void {
    const gesture = this.panGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.moved) this.suppressNextClick = true;
    this.panGesture = null;
    stage.classList.remove('is-panning');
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
    event.preventDefault();
    const scale = event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? Math.max(320, this.viewportHeight) : 1;
    const rawX = event.deltaX * scale;
    const rawY = event.deltaY * scale;
    const dx = event.shiftKey && Math.abs(rawX) < 0.5 ? rawY : rawX;
    const dy = event.shiftKey && Math.abs(rawX) < 0.5 ? 0 : rawY;

    stage.classList.add('is-scrolling');
    if (this.scrollIdleTimer) clearTimeout(this.scrollIdleTimer);
    this.scrollIdleTimer = setTimeout(() => {
      stage.classList.remove('is-scrolling');
      this.scrollIdleTimer = undefined;
    }, SCROLL_IDLE_MS);

    this.setPan(this.panX - dx, this.panY - dy);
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
    const point = clampNotePosition({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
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
