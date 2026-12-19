import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  BoardCommentReactionEventView,
  BoardCommentReactionsSummaryView,
  BoardNoteCommentView,
  BoardNoteCommentsResponse,
  BoardNoteView,
  CreateNoteCommentInput,
  NoteLikeActorSnapshot,
  RequestIdentity,
  ToggleCommentReactionInput,
  UpdateNoteCommentInput,
  normalizeEmotionEmoji,
  normalizeReactionEmoji,
} from '@lemon/boards-sdk';
import { ActorsService } from '../actors/actors.service';
import {
  CommentReactionRow,
  NoteCommentRow,
  mapCommentReactionRow,
  mapCrossLinkRow,
  mapNoteCommentRow,
  mapNoteRow,
  parseJsonObject,
} from '../common/rows';
import { BoardAccessService } from './board-access.service';
import { BoardsRepository } from './boards.repository';

@Injectable()
export class NotesCommentsService {
  constructor(
    private readonly repo: BoardsRepository,
    private readonly access: BoardAccessService,
    private readonly actors: ActorsService,
  ) {}

  private async resolveActorSnapshot(rawActorId: string): Promise<{
    actorId: string;
    actorMeta: NoteLikeActorSnapshot;
  }> {
    const clean = rawActorId?.trim();
    if (!clean) {
      throw new BadRequestException('actorId обязателен для комментария от имени персонажа');
    }
    const resolved = await this.actors.findActor(clean);
    return {
      actorId: resolved?.id ?? clean,
      actorMeta: {
        name: resolved?.name ?? clean,
        avatar: resolved?.avatarIcon ?? null,
        avatarUrl: resolved?.avatarImageUrl ?? null,
        accent: resolved?.accentColor ?? null,
        title: resolved?.title ?? null,
      },
    };
  }

  private buildEmotionsSummary(rows: NoteCommentRow[]): Array<{ emoji: string; count: number }> {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const emoji = normalizeEmotionEmoji(row.emotion_emoji);
      if (!emoji) continue;
      counts.set(emoji, (counts.get(emoji) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([emoji, count]) => ({ emoji, count }))
      .sort((a, b) => b.count - a.count || a.emoji.localeCompare(b.emoji));
  }

  private async loadNoteView(noteId: string): Promise<BoardNoteView> {
    const row = await this.repo.findNoteById(noteId);
    if (!row) throw new NotFoundException('Заметка не найдена');
    const linkMap = await this.repo.listCrossLinksForNotes([row.id]);
    return mapNoteRow(row, (linkMap.get(row.id) ?? []).map(mapCrossLinkRow));
  }

  async listComments(noteId: string, identity: RequestIdentity): Promise<BoardNoteCommentsResponse> {
    await this.access.requireNote(noteId, identity, 'view');
    const rows = await this.repo.listNoteComments(noteId);
    return {
      noteId,
      commentsCount: rows.length,
      comments: rows.map(mapNoteCommentRow),
      emotionsSummary: this.buildEmotionsSummary(rows),
    };
  }

  async addComment(
    noteId: string,
    dto: CreateNoteCommentInput,
    identity: RequestIdentity,
  ): Promise<{ comment: BoardNoteCommentView; note: BoardNoteView; emotionsSummary: Array<{ emoji: string; count: number }> }> {
    const context = await this.access.requireNote(noteId, identity, 'post');
    const content = dto.content?.trim();
    if (!content) {
      throw new BadRequestException('Текст комментария не может быть пустым');
    }

    let parentCommentId: string | null = dto.parentCommentId?.trim() || null;
    if (parentCommentId) {
      const parent = await this.repo.findNoteComment(context.note.id, parentCommentId);
      if (!parent) {
        throw new NotFoundException(`Родительский комментарий '${parentCommentId}' не найден`);
      }
      // Flatten replies to 1 level for clean threads.
      if (parent.parent_comment_id) {
        parentCommentId = parent.parent_comment_id;
      }
    }

    const { actorId, actorMeta } = await this.resolveActorSnapshot(dto.actorId);
    const commentId = `cmt-${randomUUID()}`;
    const inserted = await this.repo.createNoteComment({
      id: commentId,
      noteId: context.note.id,
      boardId: context.row.id,
      parentCommentId,
      actorId,
      actorMeta,
      profileId: identity.profileId,
      profileName: identity.profileName,
      content: content.slice(0, 2000),
      emotionEmoji: normalizeEmotionEmoji(dto.emotionEmoji),
    });

    const { row, comments } = await this.repo.recomputeNoteCommentsAggregates(context.note.id);
    const updatedRow = row ?? context.note;
    const linkMap = await this.repo.listCrossLinksForNotes([updatedRow.id]);
    const noteView = mapNoteRow(updatedRow, (linkMap.get(updatedRow.id) ?? []).map(mapCrossLinkRow));

    return {
      comment: mapNoteCommentRow(inserted),
      note: noteView,
      emotionsSummary: this.buildEmotionsSummary(comments),
    };
  }

  async updateComment(
    noteId: string,
    commentId: string,
    dto: UpdateNoteCommentInput,
    identity: RequestIdentity,
  ): Promise<{ comment: BoardNoteCommentView; note: BoardNoteView; emotionsSummary: Array<{ emoji: string; count: number }> }> {
    const context = await this.access.requireNote(noteId, identity, 'post');
    const existing = await this.repo.findNoteComment(context.note.id, commentId);
    if (!existing) {
      throw new NotFoundException(`Комментарий '${commentId}' не найден`);
    }

    const patch: {
      content?: string;
      emotionEmoji?: string | null;
      actorId?: string;
      actorMeta?: NoteLikeActorSnapshot;
    } = {};

    if (dto.content !== undefined) {
      const clean = dto.content.trim();
      if (!clean) throw new BadRequestException('Текст комментария не может быть пустым');
      patch.content = clean.slice(0, 2000);
    }
    if (dto.emotionEmoji !== undefined) {
      patch.emotionEmoji = normalizeEmotionEmoji(dto.emotionEmoji);
    }
    if (dto.actorId !== undefined) {
      const resolved = await this.resolveActorSnapshot(dto.actorId);
      patch.actorId = resolved.actorId;
      patch.actorMeta = resolved.actorMeta;
    }

    const updatedComment = await this.repo.updateNoteComment(context.note.id, commentId, patch);
    if (!updatedComment) {
      throw new NotFoundException(`Комментарий '${commentId}' не найден`);
    }

    const { row, comments } = await this.repo.recomputeNoteCommentsAggregates(context.note.id);
    const updatedRow = row ?? context.note;
    const linkMap = await this.repo.listCrossLinksForNotes([updatedRow.id]);
    const noteView = mapNoteRow(updatedRow, (linkMap.get(updatedRow.id) ?? []).map(mapCrossLinkRow));

    return {
      comment: mapNoteCommentRow(updatedComment),
      note: noteView,
      emotionsSummary: this.buildEmotionsSummary(comments),
    };
  }

  async deleteComment(
    noteId: string,
    commentId: string,
    identity: RequestIdentity,
  ): Promise<{ deleted: boolean; commentId: string; note: BoardNoteView; emotionsSummary: Array<{ emoji: string; count: number }> }> {
    const context = await this.access.requireNote(noteId, identity, 'post');
    const deleted = await this.repo.softDeleteNoteComment(context.note.id, commentId);
    if (!deleted) {
      throw new NotFoundException(`Комментарий '${commentId}' не найден`);
    }

    const { row, comments } = await this.repo.recomputeNoteCommentsAggregates(context.note.id);
    const updatedRow = row ?? context.note;
    const linkMap = await this.repo.listCrossLinksForNotes([updatedRow.id]);
    const noteView = mapNoteRow(updatedRow, (linkMap.get(updatedRow.id) ?? []).map(mapCrossLinkRow));

    return {
      deleted: true,
      commentId,
      note: noteView,
      emotionsSummary: this.buildEmotionsSummary(comments),
    };
  }

  private buildReactionsSummaryView(
    commentId: string,
    rows: CommentReactionRow[],
  ): BoardCommentReactionsSummaryView {
    const byEmoji = new Map<string, number>();
    const byActorMap = new Map<string, { actorId: string; actorMeta: NoteLikeActorSnapshot; totalReactions: number }>();
    const items = rows.map(mapCommentReactionRow);

    for (const r of rows) {
      const emoji = normalizeReactionEmoji(r.reaction_emoji);
      byEmoji.set(emoji, (byEmoji.get(emoji) ?? 0) + 1);
      const existing = byActorMap.get(r.actor_id);
      if (existing) {
        existing.totalReactions += 1;
      } else {
        const meta = parseJsonObject(r.actor_meta) ?? {};
        byActorMap.set(r.actor_id, {
          actorId: r.actor_id,
          actorMeta: {
            name: typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : r.actor_id,
            avatar: typeof meta.avatar === 'string' ? meta.avatar : null,
            avatarUrl: typeof meta.avatarUrl === 'string' ? meta.avatarUrl : null,
            accent: typeof meta.accent === 'string' ? meta.accent : null,
            title: typeof meta.title === 'string' ? meta.title : null,
          },
          totalReactions: 1,
        });
      }
    }

    return {
      commentId,
      reactionsCount: items.length,
      byReaction: Array.from(byEmoji.entries())
        .map(([emoji, count]) => ({ emoji, count }))
        .sort((a, b) => b.count - a.count || a.emoji.localeCompare(b.emoji)),
      byActor: Array.from(byActorMap.values()).sort(
        (a, b) => b.totalReactions - a.totalReactions || a.actorId.localeCompare(b.actorId),
      ),
      items,
    };
  }

  async listReactions(
    noteId: string,
    commentId: string,
    identity: RequestIdentity,
  ): Promise<BoardCommentReactionsSummaryView> {
    const context = await this.access.requireNote(noteId, identity, 'view');
    const existing = await this.repo.findNoteComment(context.note.id, commentId);
    if (!existing) {
      throw new NotFoundException(`Комментарий '${commentId}' не найден`);
    }
    const rows = await this.repo.listCommentReactions(existing.id);
    return this.buildReactionsSummaryView(existing.id, rows);
  }

  async toggleReaction(
    noteId: string,
    commentId: string,
    dto: ToggleCommentReactionInput,
    identity: RequestIdentity,
  ): Promise<{
    reacted: boolean;
    reactionId: string | null;
    reaction: BoardCommentReactionEventView | null;
    summary: BoardCommentReactionsSummaryView;
    comment: BoardNoteCommentView;
    note: BoardNoteView;
  }> {
    const context = await this.access.requireNote(noteId, identity, 'post');
    const existing = await this.repo.findNoteComment(context.note.id, commentId);
    if (!existing) {
      throw new NotFoundException(`Комментарий '${commentId}' не найден`);
    }

    const { actorId, actorMeta } = await this.resolveActorSnapshot(dto.actorId);
    const reactionEmoji = normalizeReactionEmoji(dto.reactionEmoji);
    const toggle = await this.repo.toggleCommentReaction({
      id: `cr-${randomUUID()}`,
      commentId: existing.id,
      noteId: context.note.id,
      boardId: context.row.id,
      actorId,
      actorMeta,
      profileId: identity.profileId,
      reactionEmoji,
      mode: dto.mode,
    });

    const updatedComment = (await this.repo.recomputeCommentReactionsAggregates(existing.id)) ?? existing;
    const rows = await this.repo.listCommentReactions(existing.id);
    const noteView = await this.loadNoteView(context.note.id);
    return {
      reacted: toggle.reacted,
      reactionId: toggle.reactionId,
      reaction: toggle.row ? mapCommentReactionRow(toggle.row) : null,
      summary: this.buildReactionsSummaryView(existing.id, rows),
      comment: mapNoteCommentRow(updatedComment),
      note: noteView,
    };
  }

  async removeReaction(
    noteId: string,
    commentId: string,
    reactionId: string,
    identity: RequestIdentity,
  ): Promise<{
    deleted: boolean;
    reactionId: string;
    summary: BoardCommentReactionsSummaryView;
    comment: BoardNoteCommentView;
    note: BoardNoteView;
  }> {
    const context = await this.access.requireNote(noteId, identity, 'post');
    const existing = await this.repo.findNoteComment(context.note.id, commentId);
    if (!existing) {
      throw new NotFoundException(`Комментарий '${commentId}' не найден`);
    }
    const revoked = await this.repo.revokeCommentReaction(existing.id, reactionId);
    if (!revoked) {
      throw new NotFoundException(`Реакция '${reactionId}' не найдена`);
    }
    const updatedComment = (await this.repo.recomputeCommentReactionsAggregates(existing.id)) ?? existing;
    const rows = await this.repo.listCommentReactions(existing.id);
    const noteView = await this.loadNoteView(context.note.id);
    return {
      deleted: true,
      reactionId,
      summary: this.buildReactionsSummaryView(existing.id, rows),
      comment: mapNoteCommentRow(updatedComment),
      note: noteView,
    };
  }
}
