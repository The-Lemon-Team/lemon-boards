import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { BoardCrossRefView, BoardNoteView, SimpleBoardTab } from '@lemon/boards-sdk';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';
import { BoardNoteCardComponent } from './board-note-card.component';

const PAGE_STEP = 24;

/**
 * Folder-style interactive modal for browsing a stack of notes (Desktop or Simple Board)
 * and placing/removing individual cards onto the board surface.
 */
@Component({
  selector: 'app-stack-folder-modal',
  standalone: true,
  imports: [ModalOverlayDirective, BoardNoteCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stack-folder-modal.component.html',
})
export class StackFolderModalComponent {
  readonly notes = input.required<BoardNoteView[]>();
  readonly title = input('Папка сообщений');
  readonly subtitle = input('');
  readonly pinnedIds = input<string[]>([]);
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly surfaceActive = input(true);
  readonly readOnlyStack = input(false);
  readonly canRemoveFromStack = input(false);
  readonly canCreateInStack = input(false);
  readonly placeLabel = input('📤 На стол');
  readonly removeLabel = input('📥 В папку');
  readonly canManage = input(false);
  readonly canPost = input(true);
  readonly canPin = input(true);
  readonly canEdit = input(true);
  readonly canDelete = input(true);

  readonly togglePlace = output<BoardNoteView>();
  readonly createInStack = output<void>();
  readonly removeFromStack = output<BoardNoteView>();
  readonly inspectNote = output<BoardNoteView>();
  readonly edit = output<BoardNoteView>();
  readonly remove = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
  readonly favorite = output<BoardNoteView>();
  readonly reply = output<BoardNoteView>();
  readonly tagClick = output<string>();
  readonly crossRefClick = output<BoardCrossRefView>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();
  readonly closed = output<void>();

  readonly search = signal('');
  readonly onlyPlaced = signal(false);
  readonly limit = signal(PAGE_STEP);

  readonly pinnedSet = computed(() => new Set(this.pinnedIds()));

  readonly filteredNotes = computed(() => {
    const query = this.search().trim().toLowerCase();
    const placedOnly = this.onlyPlaced();
    const set = this.pinnedSet();
    return this.notes().filter((note) => {
      if (placedOnly && !set.has(note.id)) return false;
      if (!query) return true;
      const hay = `${note.title ?? ''} ${note.content} ${note.tags.join(' ')} ${note.actorName}`.toLowerCase();
      return hay.includes(query);
    });
  });

  readonly visibleNotes = computed(() => this.filteredNotes().slice(0, this.limit()));
  readonly hasMore = computed(() => this.filteredNotes().length > this.limit());
  readonly remainingCount = computed(() => Math.max(0, this.filteredNotes().length - this.limit()));

  onSearchInput(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.limit.set(PAGE_STEP);
  }

  isPlaced(noteId: string): boolean {
    return this.pinnedSet().has(noteId);
  }

  showMore(): void {
    this.limit.update((n) => n + PAGE_STEP);
  }
}
