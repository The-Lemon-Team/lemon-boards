import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { BoardActor, BoardCrossRefView, BoardNoteView, BoardView, CreateNoteInput, SimpleBoardTab } from '@lemon/boards-sdk';
import { relativeTime } from '../core/board-style.utils';
import {
  diaryDayKey,
  diaryTimeLabel,
  groupDiaryNotes,
  shiftDateKey,
  todayMoscowKey,
} from '../core/timeline-diary.utils';
import { TimelineInspectRequest } from './board-horizontal-timeline.component';
import { BoardNoteCardComponent } from './board-note-card.component';
import { DiaryOpenComposerEvent, DiaryQuickAddComponent } from './diary-quick-add.component';

/**
 * Unified Diary view (`DIARY` / `'diary'`): day-grouped feed with sticky frosted day
 * labels, full card actions, TimeLines sync controls when linked, and infinite scroll.
 */
@Component({
  selector: 'app-timeline-board-view',
  standalone: true,
  imports: [BoardNoteCardComponent, DiaryQuickAddComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './timeline-board-view.component.html',
})
export class TimelineBoardViewComponent implements OnDestroy {
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly loadMoreAnchor = viewChild<ElementRef<HTMLElement>>('loadMoreAnchor');
  private readonly topQuickAdd = viewChild<DiaryQuickAddComponent>('topQuickAdd');
  private lastSeenRecentId: string | null = null;
  private initializedRecentTracking = false;
  private pendingAddSource: 'top' | 'day' | null = null;
  private readonly entryTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly dayTimers = new Map<string, ReturnType<typeof setTimeout>>();

  readonly board = input.required<BoardView>();
  readonly notes = input.required<BoardNoteView[]>();
  readonly actors = input<BoardActor[]>([]);
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly selectedActorId = input<string | null>(null);
  readonly recentNoteId = input<string | null>(null);
  readonly replyToNote = input<BoardNoteView | null>(null);
  readonly busy = input(false);
  readonly canPost = input(true);
  readonly canPin = input(true);
  readonly canEdit = input(true);
  readonly canDelete = input(true);
  readonly hasMore = input(false);
  readonly loadingMore = input(false);
  readonly totalCount = input<number | null>(null);
  readonly composerOpen = input(false);

  readonly refresh = output<void>();
  readonly refreshFull = output<void>();
  readonly hide = output<BoardNoteView>();
  readonly restore = output<BoardNoteView>();
  readonly edit = output<BoardNoteView>();
  readonly remove = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
  readonly favorite = output<BoardNoteView>();
  readonly reply = output<BoardNoteView>();
  readonly clearReply = output<void>();
  readonly tagClick = output<string>();
  readonly crossRefClick = output<BoardCrossRefView>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();
  readonly openModal = output<TimelineInspectRequest>();
  readonly loadMore = output<void>();
  readonly requestAll = output<void>();
  readonly quickCreate = output<CreateNoteInput>();
  readonly actorChange = output<string | null>();
  readonly openComposer = output<DiaryOpenComposerEvent>();
  readonly closeComposer = output<void>();

  readonly showHidden = signal(false);
  readonly showScrollTop = signal(false);
  readonly selectedDay = signal<string | null>(null);
  readonly inlineAddDayKey = signal<string | null>(null);
  readonly topResetToken = signal(0);
  readonly inlineResetToken = signal(0);
  readonly enteringNoteIds = signal<Set<string>>(new Set());
  readonly enteringDayKeys = signal<Set<string>>(new Set());
  readonly todayKey = todayMoscowKey();
  readonly yesterdayKey = shiftDateKey(this.todayKey, -1);

  readonly canQuickAdd = computed(() => this.canPost() && this.board().boardKind !== 'TIMELINE');

  readonly hiddenCount = computed(() => this.notes().filter((note) => note.hiddenAt).length);

  readonly visibleNotes = computed(() => {
    const dayFilter = this.selectedDay();
    const includeHidden = this.showHidden();
    const list = this.notes().filter((note) => {
      if (note.hiddenAt && !includeHidden) return false;
      return true;
    });
    const days = groupDiaryNotes(list, new Date(), { newestDays: true, newestNotesInDay: true });
    return dayFilter ? days.filter((day) => day.key === dayFilter) : days;
  });

  readonly loadedCount = computed(() =>
    this.visibleNotes().reduce((sum, day) => sum + day.notes.length, 0),
  );

  readonly displayTotal = computed(() => {
    const board = this.board();
    return this.totalCount() ?? board.notesCount ?? this.notes().length;
  });

  readonly syncedLabel = computed(() => {
    const iso = this.board().timelinesSyncedAt;
    return iso ? relativeTime(iso) : 'ещё не синхронизировано';
  });

  readonly timeLabel = (note: BoardNoteView): string => diaryTimeLabel(note);

  constructor() {
    effect((onCleanup) => {
      const root = this.scroller()?.nativeElement;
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
      const root = this.scroller()?.nativeElement;
      if (!root) return;
      let rafPending = false;
      const syncVisibility = () => {
        rafPending = false;
        const next = root.scrollTop > 260;
        if (next !== this.showScrollTop()) {
          this.showScrollTop.set(next);
        }
      };
      const onScroll = () => {
        if (rafPending) return;
        rafPending = true;
        requestAnimationFrame(syncVisibility);
      };
      root.addEventListener('scroll', onScroll, { passive: true });
      onCleanup(() => root.removeEventListener('scroll', onScroll));
    });

    effect(
      () => {
        const recentId = this.recentNoteId();
        if (!this.initializedRecentTracking) {
          this.initializedRecentTracking = true;
          this.lastSeenRecentId = recentId;
          return;
        }
        if (!recentId) {
          this.lastSeenRecentId = null;
          return;
        }
        if (recentId === this.lastSeenRecentId) return;
        this.lastSeenRecentId = recentId;

        if (this.pendingAddSource === 'top') {
          this.topResetToken.update((n) => n + 1);
        } else if (this.pendingAddSource === 'day') {
          this.inlineResetToken.update((n) => n + 1);
          this.inlineAddDayKey.set(null);
        }
        this.pendingAddSource = null;

        const allNotes = untracked(() => this.notes());
        const note = allNotes.find((item) => item.id === recentId);
        if (!note) return;

        const noteDay = diaryDayKey(note);
        const currentDayFilter = untracked(() => this.selectedDay());
        if (currentDayFilter && currentDayFilter !== noteDay) {
          this.selectedDay.set(noteDay);
        }

        const dayNoteCount = allNotes.filter((item) => !item.hiddenAt && diaryDayKey(item) === noteDay).length;
        if (dayNoteCount === 1) {
          this.markDayEntering(noteDay);
        }
        this.markNoteEntering(recentId);

        requestAnimationFrame(() => {
          requestAnimationFrame(() => this.scrollNoteIntoView(recentId));
        });
      },
      { allowSignalWrites: true },
    );
  }

  ngOnDestroy(): void {
    for (const timer of this.entryTimers.values()) clearTimeout(timer);
    for (const timer of this.dayTimers.values()) clearTimeout(timer);
    this.entryTimers.clear();
    this.dayTimers.clear();
  }

  isEnteringNote(noteId: string): boolean {
    return this.enteringNoteIds().has(noteId);
  }

  isEnteringDay(dayKey: string): boolean {
    return this.enteringDayKeys().has(dayKey);
  }

  onQuickCreate(source: 'top' | 'day', input: CreateNoteInput): void {
    this.pendingAddSource = source;
    this.quickCreate.emit(input);
  }

  toggleDayInlineAdd(dayKey: string): void {
    this.inlineAddDayKey.update((current) => (current === dayKey ? null : dayKey));
  }

  focusTopQuickAdd(): void {
    this.scroller()?.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
    this.topQuickAdd()?.focus();
  }

  private markNoteEntering(noteId: string): void {
    const prevTimer = this.entryTimers.get(noteId);
    if (prevTimer) clearTimeout(prevTimer);
    this.enteringNoteIds.update((set) => {
      const next = new Set(set);
      next.add(noteId);
      return next;
    });
    this.entryTimers.set(
      noteId,
      setTimeout(() => {
        this.entryTimers.delete(noteId);
        this.enteringNoteIds.update((set) => {
          if (!set.has(noteId)) return set;
          const next = new Set(set);
          next.delete(noteId);
          return next;
        });
      }, 1750),
    );
  }

  private markDayEntering(dayKey: string): void {
    const prevTimer = this.dayTimers.get(dayKey);
    if (prevTimer) clearTimeout(prevTimer);
    this.enteringDayKeys.update((set) => {
      const next = new Set(set);
      next.add(dayKey);
      return next;
    });
    this.dayTimers.set(
      dayKey,
      setTimeout(() => {
        this.dayTimers.delete(dayKey);
        this.enteringDayKeys.update((set) => {
          if (!set.has(dayKey)) return set;
          const next = new Set(set);
          next.delete(dayKey);
          return next;
        });
      }, 1100),
    );
  }

  private scrollNoteIntoView(noteId: string): void {
    const root = this.scroller()?.nativeElement;
    if (!root) return;
    const escapedId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(noteId) : noteId;
    const target = root.querySelector<HTMLElement>(`[data-diary-note-id="${escapedId}"]`);
    if (!target) return;
    const rootRect = root.getBoundingClientRect();
    const elRect = target.getBoundingClientRect();
    const topSafe = rootRect.top + 56;
    const bottomSafe = rootRect.bottom - 140;
    if (elRect.top < topSafe || elRect.bottom > bottomSafe) {
      const delta = elRect.top - (rootRect.top + 72);
      root.scrollTo({ top: Math.max(0, root.scrollTop + delta), behavior: 'smooth' });
    }
  }

  scrollToTop(): void {
    this.scroller()?.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
  }

  selectDay(key: string | null): void {
    this.selectedDay.set(key);
    if (key && this.hasMore()) {
      this.requestAll.emit();
    }
  }

  selectDateInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.selectDay(val || null);
  }

  openDayModal(day: { key: string; label: string; notes: BoardNoteView[] }): void {
    if (!day.notes.length) return;
    this.openModal.emit({
      notes: day.notes,
      initialIndex: 0,
      title: `${day.label} · записи (${day.notes.length})`,
      subtitle: day.key,
    });
  }

  onRemove(note: BoardNoteView): void {
    if (note.isEditable === false) {
      if (note.hiddenAt) this.restore.emit(note);
      else this.hide.emit(note);
      return;
    }
    this.remove.emit(note);
  }

  clearFilters(): void {
    this.selectedDay.set(null);
    this.showHidden.set(false);
  }
}
