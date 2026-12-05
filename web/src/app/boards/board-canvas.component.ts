import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BoardNoteView, BoardView } from '@lemon/boards-sdk';
import { BoardDragDirective } from '../core/board-drag.directive';
import { boardStyleVars } from '../core/board-style.utils';
import { BoardNoteCardComponent } from './board-note-card.component';

@Component({
  selector: 'app-board-canvas',
  standalone: true,
  imports: [BoardNoteCardComponent, BoardDragDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-canvas.component.html',
})
export class BoardCanvasComponent {
  readonly board = input.required<BoardView>();
  readonly notes = input.required<BoardNoteView[]>();
  readonly zoom = input(1);
  readonly focusedNoteId = input<string | null>(null);
  readonly canPin = input(true);
  readonly canEdit = input(true);
  readonly canDelete = input(true);

  readonly canvasClick = output<{ x: number; y: number; clientX: number; clientY: number }>();
  readonly noteMoved = output<{ note: BoardNoteView; x: number; y: number }>();
  readonly noteActivated = output<string>();
  readonly noteEdit = output<BoardNoteView>();
  readonly noteDelete = output<BoardNoteView>();
  readonly notePin = output<BoardNoteView>();
  readonly tagClick = output<string>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();

  readonly styleVars = computed(() => boardStyleVars(this.board().style));
  readonly scaledWidth = computed(() => Math.round(this.board().width * this.zoom()));
  readonly scaledHeight = computed(() => Math.round(this.board().height * this.zoom()));
  readonly pattern = computed(() => this.board().style.pattern);

  hasDecoration(name: string): boolean {
    return this.board().style.decorations.includes(name as never);
  }

  onCanvasClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest('.note-anchor, button, a')) return;
    const surface = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (event.clientX - surface.left) / this.zoom();
    const y = (event.clientY - surface.top) / this.zoom();
    this.canvasClick.emit({ x, y, clientX: event.clientX, clientY: event.clientY });
  }
}
