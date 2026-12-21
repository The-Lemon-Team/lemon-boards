import { Injectable, computed, inject, signal } from '@angular/core';
import {
  BOARD_REACTION_PRESETS,
  BoardActor,
  BoardLikesAnalyticsView,
  BoardNoteLikesSummaryView,
  BoardNoteSort,
  BoardNoteView,
  DEFAULT_REACTION_EMOJI,
  GlobalTopLikedNoteView,
  NoteLikeCadence,
  normalizeReactionEmoji,
} from '@lemon/boards-sdk';
import { BoardWorkspaceStore } from './board-workspace.store';
import { BoardsApiService, toErrorMessage } from './boards-api.service';
import { ToastService } from './toast.service';

const LIKE_ACTOR_STORAGE_KEY = 'lemon-boards:like-actor-id';

function readStoredLikeActor(): string | null {
  try {
    const val = localStorage.getItem(LIKE_ACTOR_STORAGE_KEY);
    return val?.trim() || null;
  } catch {
    return null;
  }
}

@Injectable()
export class BoardLikesUiService {
  private readonly store = inject(BoardWorkspaceStore);
  private readonly api = inject(BoardsApiService);
  private readonly toast = inject(ToastService);

  private readonly chosenActorId = signal<string | null>(readStoredLikeActor());

  readonly actors = computed<BoardActor[]>(() => this.store.actors());
  readonly likeActorId = computed<string>(() => {
    const actors = this.actors();
    const chosen = this.chosenActorId();
    if (chosen && actors.some((a) => a.id === chosen)) return chosen;
    const selected = this.store.selectedActorId();
    if (selected && actors.some((a) => a.id === selected)) return selected;
    const def = this.store.board()?.defaultActorId;
    if (def && actors.some((a) => a.id === def)) return def;
    return actors[0]?.id ?? chosen ?? 'actor-alexey';
  });

  readonly activeLikeActor = computed<BoardActor | null>(() => {
    const id = this.likeActorId();
    return this.actors().find((a) => a.id === id) ?? null;
  });

  readonly historyNote = signal<BoardNoteView | null>(null);
  readonly historySummary = signal<BoardNoteLikesSummaryView | null>(null);
  readonly historyLoading = signal(false);
  readonly likeBusy = signal(false);
  readonly topModalOpen = signal(false);
  readonly quickLike = signal<{ note: BoardNoteView; left: number; top: number } | null>(null);
  readonly quickLikeEmoji = signal<string>(DEFAULT_REACTION_EMOJI);
  readonly quickLikeComment = signal('');
  readonly actorMenu = signal<{ left: number; top: number } | null>(null);
  readonly actorMenuSearch = signal('');
  readonly simpleBoardMenu = signal<{ note: BoardNoteView; left: number; top: number } | null>(null);
  readonly reactionPresets = BOARD_REACTION_PRESETS;
  readonly canReact = computed(() => this.store.canPost());
  readonly boardSimpleBoards = computed(() => this.store.simpleBoards());

  selectLikeActor(actorId: string): void {
    const clean = actorId.trim();
    if (!clean) return;
    this.chosenActorId.set(clean);
    try {
      localStorage.setItem(LIKE_ACTOR_STORAGE_KEY, clean);
    } catch {
      // ignore storage errors
    }
  }

  async likeNote(
    note: BoardNoteView,
    opts?: { actorId?: string; reactionEmoji?: string; noteText?: string | null },
  ): Promise<BoardNoteLikesSummaryView | null> {
    if (!this.store.canPost()) {
      this.toast.error('Нет прав ставить реакции на этой доске');
      return null;
    }
    const actorId = (opts?.actorId || this.likeActorId()).trim();
    const reactionEmoji = normalizeReactionEmoji(opts?.reactionEmoji);
    this.likeBusy.set(true);
    try {
      const res = await this.api.addNoteLike(note.id, {
        actorId,
        reactionEmoji,
        noteText: opts?.noteText?.trim() || null,
        simpleBoardId: this.store.activeSimpleBoardId() || null,
      });
      this.store.applyUpdatedNote(res.note);
      if (this.historyNote()?.id === note.id) {
        this.historyNote.set(res.note);
        this.historySummary.set(res.summary);
      }
      const actorName = res.like.actorMeta.name || actorId;
      this.toast.success(`${reactionEmoji} Реакция от ${actorName}`);
      return res.summary;
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      return null;
    } finally {
      this.likeBusy.set(false);
    }
  }

  async openHistory(note: BoardNoteView): Promise<void> {
    this.historyNote.set(note);
    this.historySummary.set(null);
    this.historyLoading.set(true);
    try {
      const summary = await this.api.getNoteLikes(note.id);
      if (this.historyNote()?.id === note.id) {
        this.historySummary.set(summary);
      }
    } catch (err) {
      this.toast.error(toErrorMessage(err));
    } finally {
      this.historyLoading.set(false);
    }
  }

  closeHistory(): void {
    this.historyNote.set(null);
    this.historySummary.set(null);
  }

  async removeLike(noteId: string, likeId: string): Promise<void> {
    if (this.likeBusy()) return;
    this.likeBusy.set(true);
    try {
      const res = await this.api.removeNoteLike(noteId, likeId);
      this.store.applyUpdatedNote(res.note);
      if (this.historyNote()?.id === noteId) {
        this.historyNote.set(res.note);
        this.historySummary.set(res.summary);
      }
      this.toast.success('Лайк удалён из истории');
    } catch (err) {
      this.toast.error(toErrorMessage(err));
    } finally {
      this.likeBusy.set(false);
    }
  }

  openTopModal(): void {
    this.closeQuickLike();
    this.topModalOpen.set(true);
  }

  closeTopModal(): void {
    this.topModalOpen.set(false);
  }

  openQuickLike(note: BoardNoteView, rect?: DOMRect, initialEmoji?: string): void {
    this.closeActorMenu();
    this.closeSimpleBoardMenu();
    const pos = this.clampPopoverRect(rect, 316, 330);
    this.quickLikeEmoji.set(normalizeReactionEmoji(initialEmoji));
    this.quickLikeComment.set('');
    this.quickLike.set({ note, ...pos });
  }

  openActorMenu(rect?: DOMRect): void {
    this.closeQuickLike();
    this.closeSimpleBoardMenu();
    this.actorMenuSearch.set('');
    this.actorMenu.set(this.clampPopoverRect(rect, 268, 300));
  }

  closeActorMenu(): void {
    this.actorMenu.set(null);
    this.actorMenuSearch.set('');
  }

  openSimpleBoardMenu(note: BoardNoteView, rect?: DOMRect): void {
    this.closeQuickLike();
    this.closeActorMenu();
    this.simpleBoardMenu.set({ note, ...this.clampPopoverRect(rect, 224, 220) });
  }

  closeSimpleBoardMenu(): void {
    this.simpleBoardMenu.set(null);
  }

  private clampPopoverRect(rect: DOMRect | undefined, width: number, height: number): { left: number; top: number } {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const rawLeft = rect ? rect.left - width + rect.width : vw / 2 - width / 2;
    const rawTop = rect ? rect.bottom + 6 : vh / 2 - height / 2;
    return {
      left: Math.max(12, Math.min(rawLeft, vw - width - 12)),
      top: Math.max(12, Math.min(rawTop, vh - height - 12)),
    };
  }

  setQuickLikeEmoji(emoji: string): void {
    this.quickLikeEmoji.set(normalizeReactionEmoji(emoji));
  }

  setCustomQuickEmoji(raw: string): void {
    const cleaned = raw.trim().slice(0, 16);
    if (cleaned) {
      this.quickLikeEmoji.set(normalizeReactionEmoji(cleaned));
    }
  }

  closeQuickLike(): void {
    this.quickLike.set(null);
    this.quickLikeEmoji.set(DEFAULT_REACTION_EMOJI);
    this.quickLikeComment.set('');
  }

  async submitQuickLike(): Promise<void> {
    const target = this.quickLike();
    if (!target || this.likeBusy()) return;
    const comment = this.quickLikeComment().trim() || null;
    const res = await this.likeNote(target.note, {
      actorId: this.likeActorId(),
      reactionEmoji: this.quickLikeEmoji(),
      noteText: comment,
    });
    if (res) {
      this.closeQuickLike();
    }
  }

  loadBoardAnalytics(query: {
    simpleBoardId?: string;
    actorId?: string;
    fromDate?: string;
    toDate?: string;
    cadence?: NoteLikeCadence;
    reactionEmoji?: string;
    sort?: BoardNoteSort;
    limit?: number;
  }): Promise<BoardLikesAnalyticsView> {
    return this.api.getBoardLikesAnalytics(this.store.slug(), query);
  }

  loadGlobalTop(query: {
    minLikes?: number;
    cadence?: NoteLikeCadence;
    actorId?: string;
    fromDate?: string;
    toDate?: string;
    reactionEmoji?: string;
    search?: string;
    sort?: BoardNoteSort;
    limit?: number;
  }): Promise<GlobalTopLikedNoteView[]> {
    return this.api.getTopLikedNotes(query);
  }
}
