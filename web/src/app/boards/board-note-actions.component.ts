import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, input, output, signal } from '@angular/core';
import { BoardNoteView, SimpleBoardTab } from '@lemon/boards-sdk';
import { BoardLikesUiService } from '../core/board-likes-ui.service';

@Component({
  selector: 'app-board-note-actions',
  standalone: true,
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-note-actions.component.html',
  host: {
    '(document:click)': 'closeMenus()',
    '(document:keydown.escape)': 'closeMenus()',
  },
})
export class BoardNoteActionsComponent implements OnDestroy {
  private readonly likesUi = inject(BoardLikesUiService, { optional: true });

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
  readonly pinnedSimpleCount = computed(
    () => this.simpleBoards().filter((tab) => tab.pinnedNoteIds.includes(this.note().id)).length,
  );
  readonly hasLikesUi = Boolean(this.likesUi);
  readonly isSimpleBoardMenuOpen = computed(() => this.likesUi?.simpleBoardMenu()?.note.id === this.note().id);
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

  toggleSimpleBoardMenu(event: Event): void {
    event.stopPropagation();
    const rect = (event.currentTarget as HTMLElement | null)?.getBoundingClientRect();
    this.likesUi?.openSimpleBoardMenu(this.note(), rect);
  }

  closeMenus(): void {
    // Menus live in root viewport-clamped portals via BoardLikesUiService.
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
