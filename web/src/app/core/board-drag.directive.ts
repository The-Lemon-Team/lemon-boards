import { Directive, ElementRef, EventEmitter, Input, NgZone, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { clampNotePosition } from '@lemon/boards-sdk';

export interface DraggableCanvasItem {
  id: string;
  x: number;
  y: number;
  width: number;
}

const DRAG_THRESHOLD_PX = 4;
const INTERACTIVE_SELECTOR = 'button, a, input, textarea, select, video, audio, [data-no-drag]';

/**
 * Pointer drag for a note anchor. Runs pointer tracking outside NgZone with
 * rAF-batched GPU transforms, committing clamped coordinates on drop.
 */
@Directive({
  selector: '[appBoardDrag]',
  standalone: true,
})
export class BoardDragDirective implements OnInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);

  @Input('appBoardDrag') note!: DraggableCanvasItem;
  @Input() boardWidth = 1920;
  @Input() boardHeight = 1080;
  @Input() snapColumns: number[] = [];

  @Output() moved = new EventEmitter<{ x: number; y: number }>();
  @Output() dragHover = new EventEmitter<{ x: number; y: number } | null>();
  @Output() activated = new EventEmitter<string>();
  @Output() snapColumnHover = new EventEmitter<number | null>();

  private activeCleanup: (() => void) | null = null;

  private readonly onHostPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || !this.note) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest(INTERACTIVE_SELECTOR)) return;

    event.preventDefault();
    event.stopPropagation();

    this.cleanupActiveDrag();

    const element = this.host.nativeElement;
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = this.note.x;
    const startTop = this.note.y;
    let dragging = false;
    let latestDx = 0;
    let latestDy = 0;
    let rafId = 0;
    let activeSnapCol: number | null = null;

    const nearestCol = (candidateX: number): number | null => {
      if (!this.snapColumns.length) return null;
      let best = this.snapColumns[0];
      let minDist = Math.abs(candidateX - best);
      for (let i = 1; i < this.snapColumns.length; i += 1) {
        const dist = Math.abs(candidateX - this.snapColumns[i]);
        if (dist < minDist) {
          minDist = dist;
          best = this.snapColumns[i];
        }
      }
      return best;
    };

    try {
      element.setPointerCapture(pointerId);
    } catch {
      // Ignore synthetic events without an active pointer capture target.
    }

    const applyPreviewTransform = () => {
      rafId = 0;
      element.style.transform = `translate3d(${latestDx}px, ${latestDy}px, 0) translate(-50%, -100%)`;
      if (this.dragHover.observers.length) {
        this.ngZone.run(() =>
          this.dragHover.emit({ x: startLeft + latestDx, y: startTop + latestDy }),
        );
      }
      if (this.snapColumns.length) {
        const nextCol = nearestCol(startLeft + latestDx);
        if (nextCol !== activeSnapCol) {
          activeSnapCol = nextCol;
          this.ngZone.run(() => this.snapColumnHover.emit(nextCol));
        }
      }
    };

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      latestDx = moveEvent.clientX - startX;
      latestDy = moveEvent.clientY - startY;
      if (!dragging && Math.hypot(latestDx, latestDy) < DRAG_THRESHOLD_PX) return;
      if (!dragging) {
        dragging = true;
        element.classList.add('is-dragging');
      }
      if (!rafId) {
        rafId = requestAnimationFrame(applyPreviewTransform);
      }
    };

    const finish = (upEvent: PointerEvent, cancelled: boolean) => {
      if (upEvent.pointerId !== pointerId) return;
      cleanup();
      if (cancelled || !dragging) {
        if (!cancelled) {
          this.ngZone.run(() => this.activated.emit(this.note.id));
        }
        return;
      }

      const dx = upEvent.clientX - startX;
      const dy = upEvent.clientY - startY;
      const rawX = startLeft + dx;
      const snappedX = this.snapColumns.length ? nearestCol(rawX) ?? rawX : rawX;
      const position = clampNotePosition({
        x: snappedX,
        y: startTop + dy,
        boardWidth: this.boardWidth,
        boardHeight: this.boardHeight,
        noteWidth: this.note.width,
      });
      element.style.left = `${position.x}px`;
      element.style.top = `${position.y}px`;
      this.ngZone.run(() => this.moved.emit(position));
    };

    const onUp = (upEvent: PointerEvent) => finish(upEvent, false);
    const onCancel = (cancelEvent: PointerEvent) => finish(cancelEvent, true);

    const cleanup = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (activeSnapCol !== null) {
        activeSnapCol = null;
        this.ngZone.run(() => this.snapColumnHover.emit(null));
      }
      if (this.dragHover.observers.length) {
        this.ngZone.run(() => this.dragHover.emit(null));
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      element.classList.remove('is-dragging');
      element.style.transform = '';
      try {
        if (element.hasPointerCapture(pointerId)) {
          element.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore if capture was already released.
      }
      if (this.activeCleanup === cleanup) {
        this.activeCleanup = null;
      }
    };

    this.activeCleanup = cleanup;
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  private readonly onHostClick = (event: MouseEvent): void => {
    event.stopPropagation();
  };

  ngOnInit(): void {
    const element = this.host.nativeElement;
    this.ngZone.runOutsideAngular(() => {
      element.addEventListener('pointerdown', this.onHostPointerDown);
      element.addEventListener('click', this.onHostClick);
    });
  }

  ngOnDestroy(): void {
    const element = this.host.nativeElement;
    element.removeEventListener('pointerdown', this.onHostPointerDown);
    element.removeEventListener('click', this.onHostClick);
    this.cleanupActiveDrag();
  }

  private cleanupActiveDrag(): void {
    this.activeCleanup?.();
    this.activeCleanup = null;
  }
}
