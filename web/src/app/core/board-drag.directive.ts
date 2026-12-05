import { Directive, ElementRef, EventEmitter, HostListener, Input, Output, inject } from '@angular/core';
import { BoardNoteView, clampNotePosition } from '@lemon/boards-sdk';

const DRAG_THRESHOLD_PX = 4;

/**
 * Zoom-aware pointer drag for a note anchor. Works in board units: pointer deltas
 * are divided by the current zoom before the position is clamped and emitted.
 */
@Directive({
  selector: '[appBoardDrag]',
  standalone: true,
})
export class BoardDragDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  @Input('appBoardDrag') note!: BoardNoteView;
  @Input() boardWidth = 1920;
  @Input() boardHeight = 1080;
  @Input() zoom = 1;

  @Output() moved = new EventEmitter<{ x: number; y: number }>();
  @Output() activated = new EventEmitter<string>();

  @HostListener('pointerdown', ['$event'])
  onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || !this.note) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, textarea, select, video, audio, [data-no-drag]')) return;

    event.preventDefault();
    event.stopPropagation();

    const element = this.host.nativeElement;
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = this.note.x;
    const startTop = this.note.y;
    let dragging = false;

    this.activated.emit(this.note.id);

    const onMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - startX) / this.zoom;
      const dy = (moveEvent.clientY - startY) / this.zoom;
      if (!dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      if (!dragging) {
        dragging = true;
        element.classList.add('is-dragging');
      }
      element.style.left = `${startLeft + dx}px`;
      element.style.top = `${startTop + dy}px`;
    };

    const onUp = (upEvent: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      element.classList.remove('is-dragging');
      if (!dragging) return;
      const dx = (upEvent.clientX - startX) / this.zoom;
      const dy = (upEvent.clientY - startY) / this.zoom;
      const position = clampNotePosition({
        x: startLeft + dx,
        y: startTop + dy,
        boardWidth: this.boardWidth,
        boardHeight: this.boardHeight,
        noteWidth: this.note.width,
      });
      element.style.left = `${position.x}px`;
      element.style.top = `${position.y}px`;
      this.moved.emit(position);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  @HostListener('click', ['$event'])
  onClick(event: MouseEvent): void {
    event.stopPropagation();
  }
}
