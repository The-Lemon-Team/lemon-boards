import { Injectable, computed, inject, signal } from '@angular/core';
import {
  BoardActor,
  BoardCommentReactionsSummaryView,
  BoardNoteCommentView,
  BoardNoteView,
  UpdateNoteCommentInput,
  normalizeEmotionEmoji,
} from '@lemon/boards-sdk';
import { BoardWorkspaceStore } from './board-workspace.store';
import { BoardsApiService, toErrorMessage } from './boards-api.service';
import { ToastService } from './toast.service';

const COMMENT_ACTOR_STORAGE_KEY = 'lemon-boards:comment-actor-id';

function readStoredCommentActor(): string | null {
  try {
    const val = localStorage.getItem(COMMENT_ACTOR_STORAGE_KEY);
    return val?.trim() || null;
  } catch {
    return null;
  }
}

@Injectable()
export class BoardCommentsUiService {
  private readonly store = inject(BoardWorkspaceStore);
  private readonly api = inject(BoardsApiService);
  private readonly toast = inject(ToastService);

  private readonly chosenActorId = signal<string | null>(readStoredCommentActor());

  readonly actors = computed<BoardActor[]>(() => this.store.actors());
  readonly commentActorId = computed<string>(() => {
    const actors = this.actors();
    const chosen = this.chosenActorId();
    if (chosen && actors.some((a) => a.id === chosen)) return chosen;
    const selected = this.store.selectedActorId();
    if (selected && actors.some((a) => a.id === selected)) return selected;
    const def = this.store.board()?.defaultActorId;
    if (def && actors.some((a) => a.id === def)) return def;
    return actors[0]?.id ?? chosen ?? 'actor-alexey';
  });

  readonly activeNote = signal<BoardNoteView | null>(null);
  readonly comments = signal<BoardNoteCommentView[]>([]);
  readonly emotionsSummary = signal<Array<{ emoji: string; count: number }>>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly emotionFilter = signal<string | null>(null);
  readonly replyToComment = signal<BoardNoteCommentView | null>(null);
  readonly reactionHistoryCommentId = signal<string | null>(null);
  readonly reactionHistory = signal<BoardCommentReactionsSummaryView | null>(null);
  readonly reactionHistoryLoading = signal(false);
  readonly canPost = computed(() => this.store.canPost());

  selectCommentActor(actorId: string): void {
    const clean = actorId.trim();
    if (!clean) return;
    this.chosenActorId.set(clean);
    try {
      localStorage.setItem(COMMENT_ACTOR_STORAGE_KEY, clean);
    } catch {
      // ignore storage errors
    }
  }

  async openComments(note: BoardNoteView): Promise<void> {
    this.activeNote.set(note);
    this.comments.set([]);
    this.emotionsSummary.set([]);
    this.emotionFilter.set(null);
    this.replyToComment.set(null);
    this.loading.set(true);
    try {
      const res = await this.api.listNoteComments(note.id);
      if (this.activeNote()?.id === note.id) {
        this.comments.set(res.comments);
        this.emotionsSummary.set(res.emotionsSummary);
      }
    } catch (err) {
      this.toast.error(`Не удалось загрузить комментарии: ${toErrorMessage(err)}`);
    } finally {
      this.loading.set(false);
    }
  }

  closeComments(): void {
    this.activeNote.set(null);
    this.comments.set([]);
    this.emotionsSummary.set([]);
    this.emotionFilter.set(null);
    this.replyToComment.set(null);
    this.closeReactionHistory();
  }

  async openReactionHistory(commentId: string): Promise<void> {
    const note = this.activeNote();
    if (!note) return;
    if (this.reactionHistoryCommentId() === commentId) {
      this.closeReactionHistory();
      return;
    }
    this.reactionHistoryCommentId.set(commentId);
    this.reactionHistory.set(null);
    this.reactionHistoryLoading.set(true);
    try {
      const summary = await this.api.listCommentReactions(note.id, commentId);
      if (this.reactionHistoryCommentId() === commentId) {
        this.reactionHistory.set(summary);
      }
    } catch (err) {
      this.toast.error(`Не удалось загрузить реакции: ${toErrorMessage(err)}`);
    } finally {
      this.reactionHistoryLoading.set(false);
    }
  }

  closeReactionHistory(): void {
    this.reactionHistoryCommentId.set(null);
    this.reactionHistory.set(null);
  }

  setEmotionFilter(emoji: string | null): void {
    this.emotionFilter.set(emoji === this.emotionFilter() ? null : emoji);
  }

  setReplyTarget(comment: BoardNoteCommentView | null): void {
    this.replyToComment.set(comment);
  }

  async addComment(content: string, emotionEmoji?: string | null, parentCommentId?: string | null): Promise<boolean> {
    const note = this.activeNote();
    if (!note) return false;
    if (!this.store.canPost()) {
      this.toast.error('Нет прав комментировать на этой доске');
      return false;
    }
    const clean = content.trim();
    if (!clean) return false;
    this.busy.set(true);
    try {
      const res = await this.api.addNoteComment(note.id, {
        actorId: this.commentActorId(),
        content: clean,
        emotionEmoji: normalizeEmotionEmoji(emotionEmoji),
        parentCommentId: parentCommentId ?? this.replyToComment()?.id ?? null,
      });
      this.store.applyUpdatedNote(res.note);
      this.activeNote.set(res.note);
      this.comments.update((list) => [...list, res.comment]);
      this.emotionsSummary.set(res.emotionsSummary);
      this.replyToComment.set(null);
      return true;
    } catch (err) {
      this.toast.error(`Ошибка отправки комментария: ${toErrorMessage(err)}`);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  async updateComment(commentId: string, patch: UpdateNoteCommentInput): Promise<boolean> {
    const note = this.activeNote();
    if (!note || !this.store.canPost()) return false;
    this.busy.set(true);
    try {
      const res = await this.api.updateNoteComment(note.id, commentId, patch);
      this.store.applyUpdatedNote(res.note);
      this.activeNote.set(res.note);
      this.comments.update((list) => list.map((c) => (c.id === commentId ? res.comment : c)));
      this.emotionsSummary.set(res.emotionsSummary);
      return true;
    } catch (err) {
      this.toast.error(`Ошибка изменения комментария: ${toErrorMessage(err)}`);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  async deleteComment(commentId: string): Promise<boolean> {
    const note = this.activeNote();
    if (!note || !this.store.canPost()) return false;
    this.busy.set(true);
    try {
      const res = await this.api.deleteNoteComment(note.id, commentId);
      this.store.applyUpdatedNote(res.note);
      this.activeNote.set(res.note);
      this.comments.update((list) => list.filter((c) => c.id !== commentId && c.parentCommentId !== commentId));
      this.emotionsSummary.set(res.emotionsSummary);
      if (this.replyToComment()?.id === commentId) {
        this.replyToComment.set(null);
      }
      return true;
    } catch (err) {
      this.toast.error(`Ошибка удаления комментария: ${toErrorMessage(err)}`);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  async toggleReaction(
    commentId: string,
    reactionEmoji: string,
    opts?: { actorId?: string; mode?: 'add' | 'toggle' },
  ): Promise<void> {
    const note = this.activeNote();
    if (!note || !this.store.canPost()) return;
    this.busy.set(true);
    try {
      const res = await this.api.toggleCommentReaction(note.id, commentId, {
        actorId: (opts?.actorId || this.commentActorId()).trim(),
        reactionEmoji,
        mode: opts?.mode ?? 'add',
      });
      this.store.applyUpdatedNote(res.note);
      this.comments.update((list) => list.map((c) => (c.id === commentId ? res.comment : c)));
      if (this.reactionHistoryCommentId() === commentId) {
        this.reactionHistory.set(res.summary);
      }
    } catch (err) {
      this.toast.error(`Ошибка реакции: ${toErrorMessage(err)}`);
    } finally {
      this.busy.set(false);
    }
  }

  async removeReaction(commentId: string, reactionId: string): Promise<void> {
    const note = this.activeNote();
    if (!note || !this.store.canPost() || this.busy()) return;
    this.busy.set(true);
    try {
      const res = await this.api.removeCommentReaction(note.id, commentId, reactionId);
      this.store.applyUpdatedNote(res.note);
      this.comments.update((list) => list.map((c) => (c.id === commentId ? res.comment : c)));
      if (this.reactionHistoryCommentId() === commentId) {
        this.reactionHistory.set(res.summary);
      }
      this.toast.success('Реакция удалена');
    } catch (err) {
      this.toast.error(`Ошибка удаления реакции: ${toErrorMessage(err)}`);
    } finally {
      this.busy.set(false);
    }
  }
}
