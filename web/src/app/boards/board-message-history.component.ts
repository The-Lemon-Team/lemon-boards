import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { BoardNoteView } from '@lemon/boards-sdk';
import { ChatFeedComponent, ChatMessage } from '@lemon/universe-ui';
import { boardNoteToChatMessage } from '../core/board-chat.utils';
import { BoardDragDropService } from '../core/board-drag-drop.service';

const PAGE_SIZE = 10;

function hasSameMessageContent(a: BoardNoteView, b: BoardNoteView): boolean {
  return (
    a.id === b.id &&
    a.content === b.content &&
    a.isPinned === b.isPinned &&
    a.style === b.style &&
    a.actorId === b.actorId &&
    a.actorName === b.actorName &&
    a.actorAvatar === b.actorAvatar &&
    a.actorAccent === b.actorAccent &&
    a.workstationUser === b.workstationUser &&
    a.actorTitle === b.actorTitle &&
    a.linkUrl === b.linkUrl &&
    a.linkTitle === b.linkTitle &&
    a.createdAt === b.createdAt &&
    a.timelinesNoteId === b.timelinesNoteId &&
    a.seasonsNoteId === b.seasonsNoteId &&
    a.tags === b.tags &&
    a.media === b.media
  );
}

function areMessageArraysEqual(a: ChatMessage[], b: ChatMessage[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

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
export class BoardMessageHistoryComponent implements AfterViewInit, OnDestroy {
  private readonly ngZone = inject(NgZone);
  private readonly dnd = inject(BoardDragDropService, { optional: true });
  private readonly scrollHost = viewChild<ElementRef<HTMLElement>>('historyScroll');

  readonly notes = input.required<BoardNoteView[]>();
  readonly boardId = input.required<string>();

  readonly focus = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly tagClick = output<string>();

  readonly pageSize = PAGE_SIZE;
  readonly visibleCount = signal(PAGE_SIZE);

  private lastBoardId = '';
  private detachScroll: (() => void) | null = null;
  private activeDragCleanup: (() => void) | null = null;
  private readonly messageCache = new Map<string, { note: BoardNoteView; msg: ChatMessage }>();

  private readonly sortedNotes = computed<BoardNoteView[]>(() =>
    this.notes()
      .map((note) => ({ note, time: Date.parse(note.createdAt) || 0 }))
      .sort((a, b) => b.time - a.time)
      .map((entry) => entry.note),
  );

  readonly total = computed(() => this.notes().length);
  readonly hasMore = computed(() => this.visibleCount() < this.total());

  readonly visibleMessages = computed<ChatMessage[]>(
    () =>
      this.sortedNotes()
        .slice(0, this.visibleCount())
        .map((note) => this.toCachedChatMessage(note)),
    { equal: areMessageArraysEqual },
  );

  constructor() {
    effect(
      () => {
        const boardId = this.boardId();
        if (boardId === this.lastBoardId) return;
        this.lastBoardId = boardId;
        this.messageCache.clear();
        this.visibleCount.set(PAGE_SIZE);
      },
      { allowSignalWrites: true },
    );
  }

  ngAfterViewInit(): void {
    const host = this.scrollHost()?.nativeElement;
    if (!host) return;
    this.ngZone.runOutsideAngular(() => {
      const onScroll = () => {
        if (!this.hasMore()) return;
        if (host.scrollTop + host.clientHeight >= host.scrollHeight - 48) {
          this.ngZone.run(() => this.loadMore());
        }
      };
      const onPointerDown = (event: PointerEvent) => {
        if (event.button !== 0 || !this.dnd) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest('button, a, input, [data-no-drag]')) return;
        const row = target?.closest<HTMLElement>('.lemon-chat-message');
        if (!row) return;
        const rows = Array.from(host.querySelectorAll<HTMLElement>('.lemon-chat-message'));
        const idx = rows.indexOf(row);
        const note = idx >= 0 ? this.sortedNotes()[idx] : undefined;
        if (!note) return;
        this.activeDragCleanup?.();
        this.activeDragCleanup = this.dnd.runGhostPointerDrag({
          startEvent: event,
          note,
          sourceType: 'history',
          ghostHint: 'Перетащите на доску или в корзину',
          ngZone: this.ngZone,
          onDropFallback: () => {
            this.activeDragCleanup = null;
          },
        });
      };
      host.addEventListener('scroll', onScroll, { passive: true });
      host.addEventListener('pointerdown', onPointerDown);
      this.detachScroll = () => {
        host.removeEventListener('scroll', onScroll);
        host.removeEventListener('pointerdown', onPointerDown);
      };
    });
  }

  ngOnDestroy(): void {
    this.activeDragCleanup?.();
    this.activeDragCleanup = null;
    this.detachScroll?.();
    this.detachScroll = null;
  }

  loadMore(): void {
    this.visibleCount.update((count) => Math.min(count + PAGE_SIZE, this.total()));
  }

  onSelect(message: ChatMessage): void {
    const note = this.notes().find((item) => item.id === message.id);
    if (note) this.focus.emit(note);
  }

  onPin(message: ChatMessage): void {
    const note = this.notes().find((item) => item.id === message.id);
    if (note) this.pin.emit(note);
  }

  private toCachedChatMessage(note: BoardNoteView): ChatMessage {
    const cached = this.messageCache.get(note.id);
    if (cached && (cached.note === note || hasSameMessageContent(cached.note, note))) {
      return cached.msg;
    }
    const msg = boardNoteToChatMessage(note);
    this.messageCache.set(note.id, { note, msg });
    return msg;
  }
}
