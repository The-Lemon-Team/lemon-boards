import { ChangeDetectionStrategy, Component, OnDestroy, input, output, signal } from '@angular/core';
import { BoardNoteView } from '@lemon/boards-sdk';

@Component({
  selector: 'app-board-note-actions',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-note-actions.component.html',
})
export class BoardNoteActionsComponent implements OnDestroy {
  readonly note = input.required<BoardNoteView>();
  readonly compact = input(false);
  readonly showPin = input(true);
  readonly showFavorite = input(true);
  readonly canPin = input(true);
  readonly canFavorite = input(true);
  readonly canReply = input(false);
  readonly canInspect = input(false);
  readonly canEdit = input(true);
  readonly canDelete = input(true);
  readonly canStash = input(false);
  readonly removeTitle = input('Удалить заметку');
  readonly removeIcon = input('🗑️');
  readonly confirmRemove = input(true);
  readonly stashTitle = input('Убрать со стола в стопку');

  readonly inspect = output<BoardNoteView>();
  readonly favorite = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly reply = output<BoardNoteView>();
  readonly edit = output<BoardNoteView>();
  readonly stash = output<BoardNoteView>();
  readonly remove = output<BoardNoteView>();

  readonly armedDelete = signal(false);
  private disarmTimer?: ReturnType<typeof setTimeout>;

  ngOnDestroy(): void {
    this.clearDisarmTimer();
  }

  onRemoveClick(event: Event): void {
    event.stopPropagation();
    if (!this.confirmRemove()) {
      this.remove.emit(this.note());
      return;
    }
    if (!this.armedDelete()) {
      this.armedDelete.set(true);
      this.clearDisarmTimer();
      this.disarmTimer = setTimeout(() => this.armedDelete.set(false), 3000);
      return;
    }
    this.disarmDelete();
    this.remove.emit(this.note());
  }

  disarmDelete(): void {
    this.clearDisarmTimer();
    if (this.armedDelete()) this.armedDelete.set(false);
  }

  private clearDisarmTimer(): void {
    if (this.disarmTimer) {
      clearTimeout(this.disarmTimer);
      this.disarmTimer = undefined;
    }
  }
}
