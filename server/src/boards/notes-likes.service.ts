import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  BoardLikesAnalyticsView,
  BoardNoteLikeActorSummary,
  BoardNoteLikeDaySummary,
  BoardNoteLikesSummaryView,
  BoardNoteSort,
  BoardNoteView,
  CreateNoteLikeInput,
  GlobalTopLikedNoteView,
  NoteLikeActorSnapshot,
  NoteLikeCadence,
  RequestIdentity,
  classifyLikeCadence,
  normalizeDateKey,
  normalizeReactionEmoji,
  normalizeSimpleBoards,
} from '@lemon/boards-sdk';
import { ActorsService } from '../actors/actors.service';
import {
  BoardMemberRow,
  NoteLikeRow,
  mapCrossLinkRow,
  mapNoteLikeRow,
  mapNoteRow,
  parseJsonObject,
  toIso,
} from '../common/rows';
import { SeasonsIntegrationService } from '../integrations/seasons-integration.service';
import { BoardAccessService } from './board-access.service';
import { BoardsRepository } from './boards.repository';

@Injectable()
export class NotesLikesService {
  constructor(
    private readonly repo: BoardsRepository,
    private readonly access: BoardAccessService,
    private readonly actors: ActorsService,
    private readonly seasons: SeasonsIntegrationService,
  ) {}

  async addLike(
    noteId: string,
    dto: CreateNoteLikeInput,
    identity: RequestIdentity,
  ): Promise<{
    like: ReturnType<typeof mapNoteLikeRow>;
    note: BoardNoteView;
    summary: BoardNoteLikesSummaryView;
  }> {
    const context = await this.access.requireNote(noteId, identity, 'post');
    const actorInput = dto.actorId?.trim();
    if (!actorInput) {
      throw new BadRequestException('actorId обязателен для лайка от имени персонажа');
    }

    const resolvedActor = await this.actors.findActor(actorInput);
    const actorId = resolvedActor?.id ?? actorInput;
    const actorMeta: NoteLikeActorSnapshot = {
      name: resolvedActor?.name ?? actorInput,
      avatar: resolvedActor?.avatarIcon ?? null,
      avatarUrl: resolvedActor?.avatarImageUrl ?? null,
      accent: resolvedActor?.accentColor ?? null,
      title: resolvedActor?.title ?? null,
    };

    const dateKey = normalizeDateKey(dto.dateKey);
    const reactionEmoji = normalizeReactionEmoji(dto.reactionEmoji);
    const noteText = dto.noteText?.trim() ? dto.noteText.trim().slice(0, 500) : null;
    const simpleBoardId = dto.simpleBoardId?.trim() ? dto.simpleBoardId.trim().slice(0, 64) : null;
    const likeId = `like-${randomUUID()}`;

    let inserted = await this.repo.insertNoteLike({
      id: likeId,
      noteId: context.note.id,
      boardId: context.row.id,
      actorId,
      actorMeta,
      profileId: identity.profileId,
      profileName: identity.profileName,
      simpleBoardId,
      dateKey,
      reactionEmoji,
      noteText,
    });

    if (this.seasons.enabled && context.view.seasonsEnabled && context.note.seasons_note_id) {
      const seasonsSync = await this.seasons.syncNoteLike(context.note.seasons_note_id, {
        actorId,
        reactionEmoji,
        noteText,
      });
      if (seasonsSync.synced && seasonsSync.seasonsLikeId) {
        await this.repo.setLikeSeasonsId(likeId, seasonsSync.seasonsLikeId);
        inserted = { ...inserted, seasons_like_id: seasonsSync.seasonsLikeId };
      }
    }

    const { row, likes, spanDays } = await this.repo.recomputeNoteLikesAggregates(noteId);
    const updatedRow = row ?? context.note;
    const linkMap = await this.repo.listCrossLinksForNotes([updatedRow.id]);
    const noteView = mapNoteRow(updatedRow, (linkMap.get(updatedRow.id) ?? []).map(mapCrossLinkRow));
    const summary = this.buildNoteSummary(noteView.id, likes, spanDays);

    return {
      like: mapNoteLikeRow(inserted),
      note: noteView,
      summary,
    };
  }

  async getNoteLikes(noteId: string, identity: RequestIdentity): Promise<BoardNoteLikesSummaryView> {
    await this.access.requireNote(noteId, identity, 'view');
    const likes = await this.repo.listNoteLikes(noteId);
    const stats = classifyLikeCadence(
      likes.map((l) => l.date_key),
      likes.length,
    );
    return this.buildNoteSummary(noteId, likes, stats.spanDays);
  }

  async removeLike(
    noteId: string,
    likeId: string,
    identity: RequestIdentity,
  ): Promise<{
    deleted: boolean;
    likeId: string;
    note: BoardNoteView;
    summary: BoardNoteLikesSummaryView;
  }> {
    const context = await this.access.requireNote(noteId, identity, 'post');
    const revoked = await this.repo.revokeNoteLike(noteId, likeId);
    if (!revoked) {
      throw new NotFoundException(`Лайк '${likeId}' не найден`);
    }

    if (this.seasons.enabled && context.view.seasonsEnabled && context.note.seasons_note_id) {
      await this.seasons.removeNoteLike(context.note.seasons_note_id, revoked.seasons_like_id);
    }

    const { row, likes, spanDays } = await this.repo.recomputeNoteLikesAggregates(noteId);
    const updatedRow = row ?? context.note;
    const linkMap = await this.repo.listCrossLinksForNotes([updatedRow.id]);
    const noteView = mapNoteRow(updatedRow, (linkMap.get(updatedRow.id) ?? []).map(mapCrossLinkRow));
    const summary = this.buildNoteSummary(noteView.id, likes, spanDays);

    return {
      deleted: true,
      likeId,
      note: noteView,
      summary,
    };
  }

  async listGlobalTopLiked(
    filters: {
      minLikes?: number;
      likeCadence?: NoteLikeCadence;
      likedByActorId?: string;
      likedFromDate?: string;
      likedToDate?: string;
      reactionEmoji?: string;
      search?: string;
      sort?: BoardNoteSort;
      limit?: number;
    },
    identity: RequestIdentity,
  ): Promise<GlobalTopLikedNoteView[]> {
    const boards = await this.repo.listBoards(identity.profileId);
    const members = await this.repo.loadMembers();
    const byBoard = new Map<string, BoardMemberRow[]>();
    for (const member of members) {
      const list = byBoard.get(member.board_id) ?? [];
      list.push(member);
      byBoard.set(member.board_id, list);
    }

    const visibleBoardIds = boards
      .filter((row) => !row.is_archived && this.access.canView(row, byBoard.get(row.id) ?? [], identity))
      .map((row) => row.id);

    const rows = await this.repo.listGlobalTopLikedNotes(visibleBoardIds, filters);
    const linkMap = await this.repo.listCrossLinksForNotes(rows.map((r) => r.id));

    return rows.map((row) => {
      const note = mapNoteRow(row, (linkMap.get(row.id) ?? []).map(mapCrossLinkRow));
      const tabs = normalizeSimpleBoards(row.board_simple_boards);
      const simpleBoardsMeta = tabs
        .filter((tab) => tab.pinnedNoteIds.includes(note.id))
        .map((tab) => ({ id: tab.id, title: tab.title, icon: tab.icon }));
      return {
        ...note,
        boardSlug: row.board_slug,
        boardTitle: row.board_title,
        simpleBoardsMeta,
      };
    });
  }

  async getBoardLikesAnalytics(
    slug: string,
    opts: {
      simpleBoardId?: string;
      actorId?: string;
      fromDate?: string;
      toDate?: string;
      cadence?: NoteLikeCadence;
      reactionEmoji?: string;
      sort?: BoardNoteSort;
      limit?: number;
    },
    identity: RequestIdentity,
  ): Promise<BoardLikesAnalyticsView> {
    const context = await this.access.requireBoard(slug, identity, 'view');
    const simpleBoardId = opts.simpleBoardId?.trim() || null;
    const reactionEmoji = opts.reactionEmoji?.trim() ? normalizeReactionEmoji(opts.reactionEmoji) : undefined;

    const [likes, noteRows] = await Promise.all([
      this.repo.listBoardNoteLikes(context.row.id, {
        simpleBoardId,
        actorId: opts.actorId,
        fromDate: opts.fromDate,
        toDate: opts.toDate,
        reactionEmoji,
      }),
      this.repo.listNotes(context.row.id, {
        simpleBoardId: simpleBoardId ?? undefined,
        likedByActorId: opts.actorId,
        likedFromDate: opts.fromDate,
        likedToDate: opts.toDate,
        reactionEmoji,
        likeCadence: opts.cadence && opts.cadence !== 'none' ? opts.cadence : undefined,
        minLikes: 1,
        sort: opts.sort ?? 'likes',
        limit: opts.limit ?? 50,
      }),
    ]);

    const linkMap = await this.repo.listCrossLinksForNotes(noteRows.map((r) => r.id));
    const topNotes = noteRows.map((row) => mapNoteRow(row, (linkMap.get(row.id) ?? []).map(mapCrossLinkRow)));

    const byCadence: BoardLikesAnalyticsView['byCadence'] = {
      daily: 0,
      weekly: 0,
      persistent: 0,
      recurring: 0,
      once: 0,
    };
    const uniqueNoteIds = new Set<string>();
    for (const like of likes) uniqueNoteIds.add(like.note_id);
    for (const note of topNotes) {
      if (note.likeCadence !== 'none') {
        byCadence[note.likeCadence] += 1;
      }
    }

    const { byActor, byDay, byReaction } = this.aggregateActorAndDayBreakdowns(likes);

    return {
      boardId: context.row.id,
      boardSlug: context.view.slug,
      simpleBoardId,
      totalLikes: likes.length,
      uniqueNotesLiked: uniqueNoteIds.size,
      byCadence,
      topNotes,
      byActor,
      byDay,
      byReaction,
    };
  }

  private buildNoteSummary(
    noteId: string,
    likes: NoteLikeRow[],
    spanDays: number,
  ): BoardNoteLikesSummaryView {
    const stats = classifyLikeCadence(
      likes.map((l) => l.date_key),
      likes.length,
    );
    const { byActor, byDay, byReaction } = this.aggregateActorAndDayBreakdowns(likes);
    const firstLikedAt = likes.length > 0 ? toIso(likes[likes.length - 1].created_at) : null;
    const lastLikedAt = likes.length > 0 ? toIso(likes[0].created_at) : null;

    return {
      noteId,
      likesCount: likes.length,
      likedDaysCount: stats.likedDaysCount,
      firstLikedAt,
      lastLikedAt,
      spanDays,
      cadence: stats.cadence,
      byActor,
      byDay,
      byReaction,
      items: likes.map(mapNoteLikeRow),
    };
  }

  private aggregateActorAndDayBreakdowns(likes: NoteLikeRow[]): {
    byActor: BoardNoteLikeActorSummary[];
    byDay: BoardNoteLikeDaySummary[];
    byReaction: Array<{ emoji: string; count: number }>;
  } {
    const actorGroups = new Map<string, NoteLikeRow[]>();
    const dayGroups = new Map<string, NoteLikeRow[]>();
    const reactionCounts = new Map<string, number>();

    for (const like of likes) {
      const aList = actorGroups.get(like.actor_id) ?? [];
      aList.push(like);
      actorGroups.set(like.actor_id, aList);

      const dList = dayGroups.get(like.date_key) ?? [];
      dList.push(like);
      dayGroups.set(like.date_key, dList);

      const emoji = normalizeReactionEmoji(like.reaction_emoji);
      reactionCounts.set(emoji, (reactionCounts.get(emoji) ?? 0) + 1);
    }

    const byActor: BoardNoteLikeActorSummary[] = Array.from(actorGroups.entries())
      .map(([actorId, group]) => {
        const latest = group[0];
        const meta = parseJsonObject(latest.actor_meta) ?? {};
        const actorMeta: NoteLikeActorSnapshot = {
          name: typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : actorId,
          avatar: typeof meta.avatar === 'string' ? meta.avatar : null,
          avatarUrl: typeof meta.avatarUrl === 'string' ? meta.avatarUrl : null,
          accent: typeof meta.accent === 'string' ? meta.accent : null,
          title: typeof meta.title === 'string' ? meta.title : null,
        };
        const stats = classifyLikeCadence(
          group.map((g) => g.date_key),
          group.length,
        );
        const dailyMap = new Map<string, number>();
        for (const item of group) {
          dailyMap.set(item.date_key, (dailyMap.get(item.date_key) ?? 0) + 1);
        }
        const dailyCounts = Array.from(dailyMap.entries())
          .map(([dateKey, count]) => ({ dateKey, count }))
          .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

        return {
          actorId,
          actorMeta,
          totalLikes: group.length,
          likedDaysCount: stats.likedDaysCount,
          firstLikedAt: toIso(group[group.length - 1].created_at),
          lastLikedAt: toIso(latest.created_at),
          cadence: stats.cadence,
          dailyCounts,
        };
      })
      .sort((a, b) => b.totalLikes - a.totalLikes || a.actorId.localeCompare(b.actorId));

    const byDay: BoardNoteLikeDaySummary[] = Array.from(dayGroups.entries())
      .map(([dateKey, group]) => {
        const perActor = new Map<
          string,
          { actorId: string; actorName: string; actorAvatar: string | null; actorAccent: string | null; count: number }
        >();
        for (const item of group) {
          const meta = parseJsonObject(item.actor_meta) ?? {};
          const existing = perActor.get(item.actor_id);
          if (existing) {
            existing.count += 1;
          } else {
            perActor.set(item.actor_id, {
              actorId: item.actor_id,
              actorName: typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : item.actor_id,
              actorAvatar: typeof meta.avatar === 'string' ? meta.avatar : null,
              actorAccent: typeof meta.accent === 'string' ? meta.accent : null,
              count: 1,
            });
          }
        }
        return {
          dateKey,
          totalLikes: group.length,
          actors: Array.from(perActor.values()).sort((a, b) => b.count - a.count),
        };
      })
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

    const byReaction = Array.from(reactionCounts.entries())
      .map(([emoji, count]) => ({ emoji, count }))
      .sort((a, b) => b.count - a.count || a.emoji.localeCompare(b.emoji));

    return { byActor, byDay, byReaction };
  }
}
