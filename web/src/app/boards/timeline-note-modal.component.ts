import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { BoardCrossRefView, BoardNoteView, SimpleBoardTab } from '@lemon/boards-sdk';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';
import { BoardNoteCardComponent } from './board-note-card.component';

export interface TimelineModalListItem {
  id: string;
  idx: number;
  time: string;
  actorName: string;
  snippet: string;
}

/**
 * Shared modal for inspecting a single message or paging through a stacked
 * cluster of messages from either Horizontal (Earth) or Vertical (Air) timelines.
 */
@Component({
  selector: 'app-timeline-note-modal',
  standalone: true,
  imports: [ModalOverlayDirective, BoardNoteCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './timeline-note-modal.component.html',
})
export class TimelineNoteModalComponent {
  private lastInitSignature = '';
  private readonly preloadedUrls = new Set<string>();

  readonly notes = input.required<BoardNoteView[]>();
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly title = input('Сообщения в слоте');
  readonly subtitle = input('');
  readonly initialIndex = input(0);
  readonly canPost = input(true);
  readonly canPin = input(true);
  readonly canFavorite = input(true);
  readonly canEdit = input(true);
  readonly canDelete = input(true);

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

  readonly activeIndex = signal(0);

  readonly listItems = computed<TimelineModalListItem[]>(() =>
    this.notes().map((note, idx) => {
      const text = ((note.title ? `${note.title}: ` : '') + (note.content || '')).trim();
      return {
        id: note.id,
        idx,
        time: note.time || '—',
        actorName: note.actorName,
        snippet: text.slice(0, 64) || 'Без текста',
      };
    }),
  );

  readonly activeNote = computed<BoardNoteView | null>(() => {
    const list = this.notes();
    if (!list.length) return null;
    const idx = Math.max(0, Math.min(this.activeIndex(), list.length - 1));
    return list[idx] ?? list[0];
  });

  constructor() {
    effect(
      () => {
        const list = this.notes();
        const start = this.initialIndex();
        const sig = `${start}:${list.map((n) => n.id).join(',')}`;
        if (sig !== this.lastInitSignature) {
          this.lastInitSignature = sig;
          const clamped = list.length ? Math.max(0, Math.min(start, list.length - 1)) : 0;
          this.activeIndex.set(clamped);
        } else {
          const cur = untracked(() => this.activeIndex());
          if (list.length && cur >= list.length) {
            this.activeIndex.set(list.length - 1);
          }
        }
      },
      { allowSignalWrites: true },
    );

    effect(() => {
      const list = this.notes();
      const idx = this.activeIndex();
      if (list.length <= 1 || typeof Image === 'undefined') return;
      const neighbors = [(idx + 1) % list.length, (idx - 1 + list.length) % list.length];
      for (const nIdx of neighbors) {
        const note = list[nIdx];
        if (!note) continue;
        for (const item of note.media) {
          if (item.kind !== 'IMAGE') continue;
          const url = item.thumbnailUrl || item.url;
          if (!url || this.preloadedUrls.has(url)) continue;
          this.preloadedUrls.add(url);
          const img = new Image();
          img.decoding = 'async';
          img.src = url;
          break;
        }
      }
    });
  }

  selectIndex(idx: number): void {
    if (this.activeIndex() === idx) return;
    this.activeIndex.set(idx);
  }

  step(delta: number): void {
    const total = this.notes().length;
    if (total <= 1) return;
    this.activeIndex.update((idx) => (idx + delta + total) % total);
  }
}
