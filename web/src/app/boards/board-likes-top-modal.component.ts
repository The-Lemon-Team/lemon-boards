import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  BOARD_REACTION_PRESETS,
  BoardActor,
  BoardFilterPresetCriteria,
  BoardLikesAnalyticsView,
  BoardNoteSort,
  BoardNoteView,
  BoardView,
  GlobalTopLikedNoteView,
  NoteLikeCadence,
  SimpleBoardTab,
} from '@lemon/boards-sdk';
import { CloudThemedSelectComponent } from '@lemon/universe-ui';
import { LIKE_CADENCE_FILTERS, LIKE_CADENCE_META, likeSpanDays } from '../core/board-likes.utils';
import { BoardLikesUiService } from '../core/board-likes-ui.service';
import { stripMarkdownPreview, toActorSelectOptions } from '../core/board-style.utils';
import { BoardWorkspaceStore } from '../core/board-workspace.store';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';
import { ToastService } from '../core/toast.service';
import { toErrorMessage } from '../core/boards-api.service';

export type LikesTopScope = 'simple-board' | 'board' | 'global';

@Component({
  selector: 'app-board-likes-top-modal',
  standalone: true,
  imports: [ModalOverlayDirective, CloudThemedSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-likes-top-modal.component.html',
})
export class BoardLikesTopModalComponent implements OnInit {
  private readonly likesUi = inject(BoardLikesUiService);
  private readonly store = inject(BoardWorkspaceStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly board = input.required<BoardView>();
  readonly actors = input<BoardActor[]>([]);
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly activeSimpleBoardId = input<string>('simple-main');
  readonly canManage = input(false);
  readonly canPin = input(true);

  readonly focusNote = output<BoardNoteView>();
  readonly closed = output<void>();

  readonly scope = signal<LikesTopScope>('board');
  readonly cadence = signal<NoteLikeCadence | 'all'>('all');
  readonly reactionEmoji = signal<string>('');
  readonly sort = signal<BoardNoteSort>('likes');
  readonly actorId = signal<string>('');
  readonly fromDate = signal<string>('');
  readonly toDate = signal<string>('');
  readonly loading = signal(false);
  readonly analytics = signal<BoardLikesAnalyticsView | null>(null);
  readonly globalNotes = signal<GlobalTopLikedNoteView[]>([]);
  readonly newBoardTitle = signal('');

  readonly cadenceFilters = LIKE_CADENCE_FILTERS;
  readonly cadenceMeta = LIKE_CADENCE_META;
  readonly reactionPresets = BOARD_REACTION_PRESETS;
  readonly actorOptions = computed(() =>
    toActorSelectOptions(this.actors(), { value: '', label: 'Все персонажи', emoji: '👥' }),
  );
  readonly availableReactions = computed<string[]>(() => {
    const out = new Set<string>(this.reactionPresets);
    for (const r of this.analytics()?.byReaction ?? []) out.add(r.emoji);
    for (const note of this.displayedNotes()) {
      for (const r of note.reactionsSummary ?? []) out.add(r.emoji);
    }
    const active = this.reactionEmoji().trim();
    if (active) out.add(active);
    return Array.from(out);
  });

  readonly activeSimpleBoard = computed<SimpleBoardTab | null>(
    () => this.simpleBoards().find((t) => t.id === this.activeSimpleBoardId()) ?? this.simpleBoards().at(0) ?? null,
  );

  readonly displayedNotes = computed<Array<BoardNoteView | GlobalTopLikedNoteView>>(() =>
    this.scope() === 'global' ? this.globalNotes() : (this.analytics()?.topNotes ?? []),
  );

  ngOnInit(): void {
    void this.refresh();
  }

  setScope(next: LikesTopScope): void {
    this.scope.set(next);
    void this.refresh();
  }

  setCadence(next: NoteLikeCadence | 'all'): void {
    this.cadence.set(next);
    void this.refresh();
  }

  setSort(next: BoardNoteSort): void {
    this.sort.set(next);
    void this.refresh();
  }

  toggleReactionFilter(emoji: string): void {
    this.reactionEmoji.update((curr) => (curr === emoji ? '' : emoji));
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    const rawCadence = this.cadence();
    const cadence: NoteLikeCadence | undefined = rawCadence === 'all' ? undefined : rawCadence;
    const actorId = this.actorId().trim() || undefined;
    const fromDate = this.fromDate().trim() || undefined;
    const toDate = this.toDate().trim() || undefined;
    const reactionEmoji = this.reactionEmoji().trim() || undefined;
    const sort = this.sort();

    try {
      if (this.scope() === 'global') {
        const list = await this.likesUi.loadGlobalTop({
          minLikes: 1,
          cadence,
          actorId,
          fromDate,
          toDate,
          reactionEmoji,
          sort,
          limit: 60,
        });
        this.globalNotes.set(list);
      } else {
        const data = await this.likesUi.loadBoardAnalytics({
          simpleBoardId: this.scope() === 'simple-board' ? this.activeSimpleBoardId() : undefined,
          actorId,
          fromDate,
          toDate,
          cadence,
          reactionEmoji,
          sort,
          limit: 60,
        });
        this.analytics.set(data);
      }
    } catch (err) {
      this.toast.error(toErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  openHistory(note: BoardNoteView): void {
    void this.likesUi.openHistory(note);
  }

  pinToCurrentSimpleBoard(note: BoardNoteView): void {
    void this.store.toggleNoteOnSimpleBoard(note, this.activeSimpleBoardId());
  }

  isPinnedOnActiveSimpleBoard(noteId: string): boolean {
    return this.activeSimpleBoard()?.pinnedNoteIds.includes(noteId) ?? false;
  }

  async createTopSimpleBoardFromSelection(): Promise<void> {
    if (!this.canManage() || this.scope() === 'global') return;
    const notes = this.displayedNotes();
    const c = this.cadence();
    const rEmoji = this.reactionEmoji().trim() || null;
    const meta = c !== 'all' ? this.cadenceMeta[c] : null;
    const defaultTitle = rEmoji ? `Топ ${rEmoji}` : (meta ? `Топ: ${meta.label}` : 'Топ реакций');
    const title = this.newBoardTitle().trim() || defaultTitle;
    const icon = rEmoji || meta?.icon || '🏆';
    const criteria: BoardFilterPresetCriteria = {
      minLikes: 1,
      likeCadence: c === 'all' ? null : c,
      likedByActorId: this.actorId().trim() || null,
      reactionEmoji: rEmoji,
      sort: this.sort(),
    };
    const created = await this.store.createTopSimpleBoard(
      title,
      icon,
      notes.map((n) => n.id),
      criteria,
    );
    if (created) {
      this.newBoardTitle.set('');
      this.closed.emit();
    }
  }

  openNoteOrBoard(note: BoardNoteView | GlobalTopLikedNoteView): void {
    const slug = (note as GlobalTopLikedNoteView).boardSlug;
    if (slug && slug !== this.board().slug) {
      this.closed.emit();
      void this.router.navigate(['/boards', slug]);
      return;
    }
    this.focusNote.emit(note);
    this.closed.emit();
  }

  spanDaysFor(note: BoardNoteView): number {
    return likeSpanDays(note);
  }

  globalBoardTitle(note: BoardNoteView | GlobalTopLikedNoteView): string | null {
    return (note as GlobalTopLikedNoteView).boardTitle ?? null;
  }

  plainPreview(raw: string | null | undefined): string {
    return stripMarkdownPreview(raw);
  }

  onActorFilterChange(value: string | null): void {
    this.actorId.set(value ?? '');
    void this.refresh();
  }
}
