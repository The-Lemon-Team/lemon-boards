import { Directive, ElementRef, EventEmitter, Input, NgZone, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { BoardDesktopWidget, BoardNoteView, clampNotePosition } from '@lemon/boards-sdk';
import { BoardDragDropService } from './board-drag-drop.service';
import { SmartGuideLine, SmartSnapResult } from './board-guides.utils';
import { perfCount, perfMeasure } from './board-perf-monitor.service';

export type SmartSnapResolver = (candidate: {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  altKey: boolean;
}) => SmartSnapResult;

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
  private readonly dnd = inject(BoardDragDropService, { optional: true });

  @Input('appBoardDrag') note!: DraggableCanvasItem;
  @Input() boardWidth = 1920;
  @Input() boardHeight = 1080;
  @Input() snapColumns: number[] = [];
  @Input() snapResolver?: SmartSnapResolver;
  @Input() dndNote?: BoardNoteView;
  @Input() dndWidget?: BoardDesktopWidget;
  @Input() dndSourceView: 'desktop' | 'board' = 'board';
  @Input() dndSourceSimpleBoardId?: string | null;

  @Output() moved = new EventEmitter<{ x: number; y: number; clientX?: number; clientY?: number }>();
  @Output() dragHover = new EventEmitter<{ x: number; y: number; clientX?: number; clientY?: number } | null>();
  @Output() activated = new EventEmitter<string>();
  @Output() snapColumnHover = new EventEmitter<number | null>();
  @Output() smartGuidesChange = new EventEmitter<SmartGuideLine[]>();
  @Output() draggingChange = new EventEmitter<boolean>();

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
    const cssLeft = Number.parseFloat(element.style.left);
    const cssTop = Number.parseFloat(element.style.top);
    const startLeft = Number.isFinite(cssLeft) ? cssLeft : this.note.x;
    const startTop = Number.isFinite(cssTop) ? cssTop : this.note.y;
    const scaleEl = element.closest('.board-scale') as HTMLElement | null;
    const dragScale = scaleEl ? (scaleEl.getBoundingClientRect().width / Math.max(1, this.boardWidth) || 1) : 1;
    const itemHeight = Math.max(60, element.offsetHeight || 160);
    let dragging = false;
    let latestDx = 0;
    let latestDy = 0;
    let latestClientX = event.clientX;
    let latestClientY = event.clientY;
    let latestAltKey = event.altKey;
    let rafId = 0;
    let activeSnapCol: number | null = null;
    let lastGuidesSig = '';
    let lastHoverStackId: string | null = null;
    let emittedDragHover = false;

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

    const emitGuidesIfChanged = (guides: SmartGuideLine[]) => {
      const sig = guides.map((g) => `${g.id}:${g.start}:${g.end}:${g.isCenter ? 1 : 0}`).join('|');
      if (sig === lastGuidesSig) return;
      lastGuidesSig = sig;
      if (this.smartGuidesChange.observers.length) {
        this.ngZone.run(() => this.smartGuidesChange.emit(guides));
      }
    };

    const applyPreviewTransform = () => {
      rafId = 0;
      perfMeasure('drag.rafPreview', () => {
        let previewDx = latestDx;
        let previewDy = latestDy;
        if (this.snapResolver) {
          const resolved = this.snapResolver({
            id: this.note.id,
            x: startLeft + latestDx,
            y: startTop + latestDy,
            width: this.note.width || 248,
            height: itemHeight,
            altKey: latestAltKey,
          });
          previewDx = resolved.x - startLeft;
          previewDy = resolved.y - startTop;
          emitGuidesIfChanged(resolved.guides);
        }
        element.style.transform = `translate3d(${previewDx}px, ${previewDy}px, 0) translate(-50%, -100%)`;
        let nextStackId: string | null = null;
        if (this.dnd) {
          const res = this.dnd.updateHoverFromPoint(latestClientX, latestClientY, (fn) => this.ngZone.run(fn));
          nextStackId = res.stackDropId;
        }
        if (this.dragHover.observers.length) {
          if (nextStackId !== lastHoverStackId) {
            lastHoverStackId = nextStackId;
            emittedDragHover = nextStackId !== null;
            perfCount('drag.ngZoneRun.hover');
            this.ngZone.run(() =>
              this.dragHover.emit(
                nextStackId !== null
                  ? {
                      x: startLeft + previewDx,
                      y: startTop + previewDy,
                      clientX: latestClientX,
                      clientY: latestClientY,
                    }
                  : null,
              ),
            );
          }
        }
        if (this.snapColumns.length) {
          const nextCol = nearestCol(startLeft + previewDx);
          if (nextCol !== activeSnapCol) {
            activeSnapCol = nextCol;
            this.ngZone.run(() => this.snapColumnHover.emit(nextCol));
          }
        }
      });
    };

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      perfCount('drag.pointermove');
      latestDx = (moveEvent.clientX - startX) / dragScale;
      latestDy = (moveEvent.clientY - startY) / dragScale;
      latestClientX = moveEvent.clientX;
      latestClientY = moveEvent.clientY;
      latestAltKey = moveEvent.altKey;
      if (!dragging && Math.hypot(latestDx, latestDy) * dragScale < DRAG_THRESHOLD_PX) return;
      if (!dragging) {
        dragging = true;
        element.classList.add('is-dragging');
        if (this.draggingChange.observers.length) {
          this.ngZone.run(() => this.draggingChange.emit(true));
        }
        if (this.dnd) {
          const payload = this.dndWidget
            ? { kind: 'widget' as const, widget: this.dndWidget, sourceView: this.dndSourceView }
            : this.dndNote
              ? {
                  kind: 'note' as const,
                  note: this.dndNote,
                  sourceType: 'canvas' as const,
                  sourceSimpleBoardId: this.dndSourceSimpleBoardId ?? null,
                }
              : null;
          if (payload) {
            this.ngZone.run(() => this.dnd!.startDrag(payload));
          }
        }
      }
      if (!rafId) {
        rafId = requestAnimationFrame(applyPreviewTransform);
      }
    };

    const finish = (upEvent: PointerEvent, cancelled: boolean) => {
      if (upEvent.pointerId !== pointerId) return;
      const dndHit =
        !cancelled && dragging && this.dnd ? this.dnd.resolveDropAtPoint(upEvent.clientX, upEvent.clientY) : null;
      const handledByDnd = Boolean(
        dndHit && this.dnd && this.ngZone.run(() => this.dnd!.dispatchDrop(dndHit)),
      );
      cleanup();
      if (this.dnd && dragging) {
        this.ngZone.run(() => this.dnd!.endDrag());
      }
      if (cancelled || !dragging) {
        if (!cancelled) {
          this.ngZone.run(() => this.activated.emit(this.note.id));
        }
        return;
      }
      if (handledByDnd) {
        return;
      }

      const dx = (upEvent.clientX - startX) / dragScale;
      const dy = (upEvent.clientY - startY) / dragScale;
      let targetX = startLeft + dx;
      let targetY = startTop + dy;
      if (this.snapResolver) {
        const resolved = this.snapResolver({
          id: this.note.id,
          x: targetX,
          y: targetY,
          width: this.note.width || 248,
          height: itemHeight,
          altKey: upEvent.altKey,
        });
        targetX = resolved.x;
        targetY = resolved.y;
      }
      const snappedX = this.snapColumns.length ? nearestCol(targetX) ?? targetX : targetX;
      const position = clampNotePosition({
        x: snappedX,
        y: targetY,
        boardWidth: this.boardWidth,
        boardHeight: this.boardHeight,
        noteWidth: this.note.width,
      });
      element.style.left = `${position.x}px`;
      element.style.top = `${position.y}px`;
      this.ngZone.run(() =>
        this.moved.emit({
          x: position.x,
          y: position.y,
          clientX: upEvent.clientX,
          clientY: upEvent.clientY,
        }),
      );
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
      if (lastGuidesSig) {
        lastGuidesSig = '';
        if (this.smartGuidesChange.observers.length) {
          this.ngZone.run(() => this.smartGuidesChange.emit([]));
        }
      }
      if (dragging && this.draggingChange.observers.length) {
        this.ngZone.run(() => this.draggingChange.emit(false));
      }
      if (emittedDragHover && this.dragHover.observers.length) {
        emittedDragHover = false;
        lastHoverStackId = null;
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
