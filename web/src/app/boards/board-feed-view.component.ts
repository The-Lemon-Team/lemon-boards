import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { BoardCrossRefView, BoardNoteView, SimpleBoardTab } from '@lemon/boards-sdk';
import { perfCount } from '../core/board-perf-monitor.service';
import {
  DiaryDay,
  diaryTimeLabel,
  groupDiaryNotes,
  shiftDateKey,
  todayMoscowKey,
} from '../core/timeline-diary.utils';
import { BoardFeedGuideComponent } from './board-feed-guide.component';
import { TimelineInspectRequest } from './board-horizontal-timeline.component';
import { BoardNoteCardComponent } from './board-note-card.component';

const STACK_DAY_THRESHOLD = 4;

export interface FeedDayView extends DiaryDay {
  isExpanded: boolean;
  canStack: boolean;
  leadNotes: BoardNoteView[];
  stackNotes: BoardNoteView[];
  tailNotes: BoardNoteView[];
}

/**
 * Air path (Vertical Timeline): centered dashed vertical spine with messages flowing
 * chronologically through the day. Fixed column width avoids scroll-driven reflow,
 * busy days auto-fold into browseable stacks, and the bottom chat dock owns creation.
 */
@Component({
  selector: 'app-board-feed-view',
  standalone: true,
  imports: [BoardFeedGuideComponent, BoardNoteCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-feed-view.component.html',
})
export class BoardFeedViewComponent {
  private readonly ngZone = inject(NgZone);
  private readonly scrollHost = viewChild<ElementRef<HTMLElement>>('feedScroll');
  private readonly loadMoreAnchor = viewChild<ElementRef<HTMLElement>>('loadMoreAnchor');
  private hasLoaded = false;
  private lastHeadId: string | null = null;

  readonly notes = input.required<BoardNoteView[]>();
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly canPost = input(true);
  readonly canPin = input(true);
  readonly canEdit = input(true);
  readonly canDelete = input(true);
  readonly hasMore = input(false);
  readonly loadingMore = input(false);
  readonly totalCount = input<number | null>(null);

  readonly switchToBoard = output<void>();
  readonly edit = output<BoardNoteView>();
  readonly remove = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
  readonly favorite = output<BoardNoteView>();
  readonly reply = output<BoardNoteView>();
  readonly tagClick = output<string>();
  readonly crossRefClick = output<BoardCrossRefView>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();
  readonly openModal = output<TimelineInspectRequest>();
  readonly addInDay = output<string>();
  readonly loadMore = output<void>();
  readonly requestAll = output<void>();

  readonly compact = signal(true);
  readonly newestFirst = signal(true);
  readonly showScrollTop = signal(false);
  readonly selectedDay = signal<string | null>(null);
  readonly expandedDays = signal<Record<string, boolean>>({});
  readonly stackIndices = signal<Record<string, number>>({});
  readonly todayKey = todayMoscowKey();
  readonly yesterdayKey = shiftDateKey(this.todayKey, -1);

  readonly days = computed(() =>
    groupDiaryNotes(this.notes(), new Date(), {
      newestDays: this.newestFirst(),
      newestNotesInDay: this.newestFirst(),
    }),
  );
  readonly visibleDays = computed<FeedDayView[]>(() => {
    const filter = this.selectedDay();
    const expandedMap = this.expandedDays();
    const filtered = filter ? this.days().filter((day) => day.key === filter) : this.days();
    return filtered.map((day) => {
      const canStack = day.notes.length > STACK_DAY_THRESHOLD;
      const isExpanded = Boolean(expandedMap[day.key]);
      if (!canStack || isExpanded) {
        return {
          ...day,
          canStack,
          isExpanded,
          leadNotes: day.notes,
          stackNotes: [],
          tailNotes: [],
        };
      }
      return {
        ...day,
        canStack: true,
        isExpanded: false,
        leadNotes: day.notes.slice(0, 2),
        stackNotes: day.notes.slice(2, -1),
        tailNotes: day.notes.slice(-1),
      };
    });
  });

  constructor() {
    effect(() => {
      const days = this.days();
      const headId = days[0]?.notes[days[0].notes.length - 1]?.id ?? null;
      if (!this.hasLoaded) {
        this.hasLoaded = true;
        this.lastHeadId = headId;
        return;
      }
      if (headId && headId !== this.lastHeadId) {
        this.lastHeadId = headId;
        requestAnimationFrame(() => this.resetScroll());
      } else {
        this.lastHeadId = headId;
      }
    });

    effect((onCleanup) => {
      const root = this.scrollHost()?.nativeElement;
      const anchor = this.loadMoreAnchor()?.nativeElement;
      if (!root || !anchor || !this.hasMore() || typeof IntersectionObserver === 'undefined') return;
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting) && this.hasMore() && !this.loadingMore()) {
            this.loadMore.emit();
          }
        },
        { root, rootMargin: '320px 0px' },
      );
      observer.observe(anchor);
      onCleanup(() => observer.disconnect());
    });

    effect((onCleanup) => {
      const host = this.scrollHost()?.nativeElement;
      if (!host) return;
      const handler = () => {
        perfCount('feed.scrollEvent');
        const next = host.scrollTop > 320;
        if (next !== this.showScrollTop()) {
          this.ngZone.run(() => this.showScrollTop.set(next));
        }
      };
      this.ngZone.runOutsideAngular(() => {
        host.addEventListener('scroll', handler, { passive: true });
      });
      onCleanup(() => host.removeEventListener('scroll', handler));
    });
  }

  timeOf(note: BoardNoteView): string {
    return diaryTimeLabel(note);
  }

  selectDay(dayKey: string | null): void {
    this.selectedDay.set(dayKey);
    if (dayKey && this.hasMore()) {
      this.requestAll.emit();
    }
  }

  selectDateInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.selectDay(val || null);
  }

  toggleDayExpanded(dayKey: string): void {
    this.expandedDays.update((map) => ({ ...map, [dayKey]: !map[dayKey] }));
  }

  activeStackIndex(day: FeedDayView): number {
    const saved = this.stackIndices()[day.key] ?? 0;
    return Math.max(0, Math.min(saved, Math.max(0, day.stackNotes.length - 1)));
  }

  activeStackNote(day: FeedDayView): BoardNoteView {
    return day.stackNotes[this.activeStackIndex(day)] ?? day.stackNotes[0];
  }

  stepStack(day: FeedDayView, delta: number): void {
    const total = day.stackNotes.length;
    if (total <= 1) return;
    const current = this.activeStackIndex(day);
    const next = (current + delta + total) % total;
    this.stackIndices.update((map) => ({ ...map, [day.key]: next }));
  }

  openDayModal(day: FeedDayView, stackOnly = false): void {
    const list = stackOnly && day.stackNotes.length ? day.stackNotes : day.notes;
    const initialIndex = stackOnly && day.stackNotes.length ? this.activeStackIndex(day) : 0;
    this.openModal.emit({
      notes: list,
      initialIndex,
      title: stackOnly ? `Стопка за ${day.label} (${list.length})` : `${day.label} · все сообщения (${list.length})`,
      subtitle: day.key,
    });
  }

  openNoteInDayModal(day: FeedDayView, note: BoardNoteView): void {
    const idx = Math.max(0, day.notes.findIndex((item) => item.id === note.id));
    this.openModal.emit({
      notes: day.notes,
      initialIndex: idx,
      title: `${day.label} · запись`,
      subtitle: `${day.key}${note.time ? ` · ${note.time.slice(0, 5)}` : ''}`,
    });
  }

  onCardClick(day: FeedDayView, note: BoardNoteView, event: MouseEvent): void {
    if (!this.compact()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, video, audio, [data-no-drag]')) return;
    this.openNoteInDayModal(day, note);
  }

  onFeedScroll(): void {
    perfCount('feed.scrollEvent');
    const host = this.scrollHost()?.nativeElement;
    if (!host) return;
    const next = host.scrollTop > 320;
    if (next !== this.showScrollTop()) {
      this.showScrollTop.set(next);
    }
  }

  toggleCompact(): void {
    this.compact.update((v) => !v);
  }

  toggleOrder(): void {
    this.newestFirst.update((v) => !v);
  }

  resetScroll(): void {
    this.scrollHost()?.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
