import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { BoardNoteView } from '@lemon/boards-sdk';
import { ChatFeedComponent, ChatMessage } from '@lemon/universe-ui';
import { boardNoteToChatMessage } from '../core/board-chat.utils';

const PAGE_SIZE = 10;

/**
 * Message history below the pinned stack. Newest-first, initially 10 messages,
 * then one more page per scroll-to-bottom (infinite scroll).
 */
@Component({
  selector: 'app-board-message-history',
  standalone: true,
  imports: [ChatFeedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-message-history.component.html',
})
export class BoardMessageHistoryComponent {
  readonly notes = input.required<BoardNoteView[]>();
  readonly boardId = input.required<string>();

  readonly focus = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly tagClick = output<string>();

  readonly pageSize = PAGE_SIZE;
  readonly visibleCount = signal(PAGE_SIZE);

  private lastBoardId = '';

  readonly messages = computed<ChatMessage[]>(() =>
    [...this.notes()]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(boardNoteToChatMessage),
  );

  readonly total = computed(() => this.messages().length);

  readonly visibleMessages = computed(() => this.messages().slice(0, this.visibleCount()));
  readonly hasMore = computed(() => this.visibleCount() < this.messages().length);

  constructor() {
    effect(
      () => {
        const boardId = this.boardId();
        if (boardId === this.lastBoardId) return;
        this.lastBoardId = boardId;
        this.visibleCount.set(PAGE_SIZE);
      },
      { allowSignalWrites: true },
    );
  }

  onScroll(event: Event): void {
    const target = event.target as HTMLElement;
    if (target.scrollTop + target.clientHeight >= target.scrollHeight - 48) this.loadMore();
  }

  loadMore(): void {
    this.visibleCount.update((count) => Math.min(count + PAGE_SIZE, this.messages().length));
  }

  onSelect(message: ChatMessage): void {
    const note = this.notes().find((item) => item.id === message.id);
    if (note) this.focus.emit(note);
  }

  onPin(message: ChatMessage): void {
    const note = this.notes().find((item) => item.id === message.id);
    if (note) this.pin.emit(note);
  }
}
