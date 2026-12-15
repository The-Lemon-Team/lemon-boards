import { ChangeDetectionStrategy, Component, OnDestroy, computed, input, output, signal } from '@angular/core';
import { BoardNoteView, SimpleBoardTab } from '@lemon/boards-sdk';

@Component({
  selector: 'app-board-note-actions',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-note-actions.component.html',
  host: {
    '(document:click)': 'closeSimpleBoardMenu()',
    '(document:keydown.escape)': 'closeSimpleBoardMenu()',
  },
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
  readonly simpleBoards = input<SimpleBoardTab[]>([]);

  readonly inspect = output<BoardNoteView>();
  readonly favorite = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
  readonly reply = output<BoardNoteView>();
  readonly edit = output<BoardNoteView>();
  readonly stash = output<BoardNoteView>();
  readonly remove = output<BoardNoteView>();

  readonly armedDelete = signal(false);
  readonly simpleBoardMenuOpen = signal(false);
  readonly pinnedSimpleCount = computed(
    () => this.simpleBoards().filter((tab) => tab.pinnedNoteIds.includes(this.note().id)).length,
  );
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

  toggleSimpleBoardMenu(): void {
    this.simpleBoardMenuOpen.update((v) => !v);
  }

  closeSimpleBoardMenu(): void {
    if (this.simpleBoardMenuOpen()) this.simpleBoardMenuOpen.set(false);
  }

  isPinnedOnSimpleBoard(tab: SimpleBoardTab): boolean {
    return tab.pinnedNoteIds.includes(this.note().id);
  }

  onToggleSimpleBoard(event: Event, simpleBoardId: string): void {
    event.stopPropagation();
    this.toggleSimpleBoardPin.emit({ note: this.note(), simpleBoardId });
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
