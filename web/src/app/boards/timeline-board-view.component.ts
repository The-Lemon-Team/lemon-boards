import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { BoardNoteView, BoardView } from '@lemon/boards-sdk';
import { relativeTime } from '../core/board-style.utils';
import { diaryTimeLabel, groupDiaryNotes } from '../core/timeline-diary.utils';
import { BoardNoteCardComponent } from './board-note-card.component';

/**
 * Read-only diary for a `TIMELINE` board: the whole surface is the linked TimeLine feed.
 * Content is a local snapshot, so the feed stays readable when TimeLines is offline.
 */
@Component({
  selector: 'app-timeline-board-view',
  standalone: true,
  imports: [RouterLink, BoardNoteCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './timeline-board-view.component.html',
})
export class TimelineBoardViewComponent {
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private scrolledOnce = false;

  readonly board = input.required<BoardView>();
  readonly notes = input.required<BoardNoteView[]>();
  readonly busy = input(false);

  readonly refresh = output<void>();
  readonly refreshFull = output<void>();
  readonly hide = output<BoardNoteView>();
  readonly restore = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();

  readonly search = signal('');
  readonly activeTag = signal<string | null>(null);
  readonly showHidden = signal(false);

  readonly hiddenCount = computed(() => this.notes().filter((note) => note.hiddenAt).length);
  readonly filtered = computed(() => {
    const needle = this.search().trim().toLowerCase();
    const tag = this.activeTag()?.toLowerCase() ?? null;
    return this.notes().filter((note) => {
      if (note.hiddenAt && !this.showHidden()) return false;
      if (tag && !note.tags.some((item) => item.toLowerCase() === tag)) return false;
      if (!needle) return true;
      const haystack = `${note.content} ${note.source?.title ?? ''} ${note.tags.join(' ')} ${note.actorName}`;
      return haystack.toLowerCase().includes(needle);
    });
  });
  readonly days = computed(() => groupDiaryNotes(this.filtered()));
  readonly total = computed(() => this.filtered().length);
  readonly syncedLabel = computed(() => {
    const iso = this.board().timelinesSyncedAt;
    return iso ? relativeTime(iso) : 'ещё не синхронизировано';
  });

  readonly timeLabel = (note: BoardNoteView): string => diaryTimeLabel(note);

  constructor() {
    // A diary opens on the latest entry, not at the beginning of history.
    effect(() => {
      const days = this.days();
      if (this.scrolledOnce || days.length === 0) return;
      this.scrolledOnce = true;
      queueMicrotask(() => {
        const host = this.scroller()?.nativeElement;
        if (host) host.scrollTop = host.scrollHeight;
      });
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  toggleTag(tag: string): void {
    this.activeTag.set(this.activeTag() === tag ? null : tag);
  }

  clearFilters(): void {
    this.search.set('');
    this.activeTag.set(null);
    this.showHidden.set(false);
  }

  onRemove(note: BoardNoteView): void {
    if (note.hiddenAt) this.restore.emit(note);
    else this.hide.emit(note);
  }
}
