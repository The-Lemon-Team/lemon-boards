import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  BoardCrossRefView,
  BoardNoteFilters,
  BoardNoteMedia,
  BoardNoteView,
  BoardTodoItem,
  BoardView,
  CreateNoteInput,
  NoteMediaKind,
  NoteStyle,
  RequestIdentity,
  TransferNoteInput,
  TransferNoteResult,
  UpdateNoteInput,
  buildOccurredAtIso,
  clamp,
  clampNotePosition,
  computeTodoProgress,
  mediaKindFromMime,
  normalizeAccentColor,
  normalizeDateKey,
  normalizeDesktopConfig,
  normalizeNoteSemanticType,
  normalizeNoteStyle,
  normalizeNoteGeo,
  parseNoteGeoText,
  normalizeSimpleBoards,
  normalizeTags,
  normalizeTimeHm,
  normalizeTodoPriority,
  normalizeWorkstationUser,
  parseTimeToMinutes,
} from '@lemon/boards-sdk';
import { mapCrossLinkRow, mapNoteRow } from '../common/rows';
import { DatabaseService } from '../database/database.service';
import { SeasonsIntegrationService } from '../integrations/seasons-integration.service';
import { TimelinesIntegrationService } from '../integrations/timelines-integration.service';
import { ActorsService } from '../actors/actors.service';
import { BoardAccessService } from './board-access.service';
import { BoardsRepository } from './boards.repository';

interface ActorAttribution {
  actorId: string | null;
  actorName: string;
  actorAvatar: string | null;
  actorAccent: string | null;
  actorTitle: string | null;
}

@Injectable()
export class NotesService {
  constructor(
    _db: DatabaseService,
    private readonly repo: BoardsRepository,
    private readonly access: BoardAccessService,
    private readonly actors: ActorsService,
    private readonly seasons: SeasonsIntegrationService,
    private readonly timelines: TimelinesIntegrationService,
  ) {}

  private isCacheableNoteListQuery(filters: BoardNoteFilters): boolean {
    return !(
      filters.tag ||
      filters.actorId ||
      filters.style ||
      filters.pinnedOnly ||
      filters.favoriteOnly ||
      filters.search ||
      filters.workstationUser ||
      filters.dateKey ||
      filters.fromDate ||
      filters.toDate ||
      filters.simpleBoardId ||
      filters.minLikes ||
      filters.likeCadence ||
      filters.likedByActorId ||
      filters.likedFromDate ||
      filters.likedToDate ||
      filters.reactionEmoji
    );
  }

  async listNotesPageWithEtag(
    slug: string,
    filters: BoardNoteFilters,
    identity: RequestIdentity,
    ifNoneMatch?: string,
  ): Promise<{
    notes: BoardNoteView[];
    total: number;
    hasMore: boolean;
    etag: string | null;
    notModified: boolean;
  }> {
    const context = await this.access.requireBoard(slug, identity, 'view', { light: true });
    let etag: string | null = null;
    let fingerprintTotal: number | null = null;

    if (this.isCacheableNoteListQuery(filters)) {
      const fp = await this.repo.getNotesFingerprint(context.row.id, Boolean(filters.includeHidden));
      fingerprintTotal = fp.total;
      const limitKey = filters.limit ?? 'all';
      const offsetKey = filters.offset ?? 0;
      const sortKey = filters.sort ?? 'canvas';
      etag = `W/"notes:${context.row.id}:${filters.includeHidden ? 1 : 0}:${limitKey}:${offsetKey}:${sortKey}:${fp.total}:${fp.maxUpdatedMs}:${fp.crossLinksCount}"`;
      if (ifNoneMatch && ifNoneMatch.trim() === etag) {
        const offset = Math.max(0, Number(filters.offset ?? 0));
        const hasMore = Boolean(filters.limit && offset + filters.limit < fp.total);
        return { notes: [], total: fp.total, hasMore, etag, notModified: true };
      }
    }

    const [rows, total] = await Promise.all([
      this.repo.listNotes(context.row.id, filters),
      fingerprintTotal !== null
        ? Promise.resolve(fingerprintTotal)
        : filters.limit
          ? this.repo.countNotes(context.row.id, filters)
          : Promise.resolve(-1),
    ]);
    const linkMap = await this.repo.listCrossLinksForNotes(rows.map((r) => r.id));
    const notes = rows.map((row) => mapNoteRow(row, (linkMap.get(row.id) ?? []).map(mapCrossLinkRow)));
    const resolvedTotal = total >= 0 ? total : notes.length;
    const offset = Math.max(0, Number(filters.offset ?? 0));
    const hasMore = Boolean(filters.limit && offset + notes.length < resolvedTotal);
    return { notes, total: resolvedTotal, hasMore, etag, notModified: false };
  }

  async listNotesPage(
    slug: string,
    filters: BoardNoteFilters,
    identity: RequestIdentity,
  ): Promise<{ notes: BoardNoteView[]; total: number; hasMore: boolean }> {
    const { notes, total, hasMore } = await this.listNotesPageWithEtag(slug, filters, identity);
    return { notes, total, hasMore };
  }

  async listNotes(slug: string, filters: BoardNoteFilters, identity: RequestIdentity): Promise<BoardNoteView[]> {
    const { notes } = await this.listNotesPage(slug, filters, identity);
    return notes;
  }

  async getNote(id: string, identity: RequestIdentity): Promise<BoardNoteView> {
    const context = await this.access.requireNote(id, identity, 'view', { light: true });
    const linkMap = await this.repo.listCrossLinksForNotes([context.note.id]);
    return mapNoteRow(context.note, (linkMap.get(context.note.id) ?? []).map(mapCrossLinkRow));
  }

  async createNote(
    slug: string,
    dto: CreateNoteInput,
    identity: RequestIdentity,
    options: { skipSeasonsSync?: boolean } = {},
  ): Promise<BoardNoteView> {
    const context = await this.access.requireBoard(slug, identity, 'post');
    if (context.view.boardKind === 'TIMELINE') {
      throw new ForbiddenException('Timeline-доска доступна только для чтения');
    }

    const externalRef = dto.externalRef?.trim() || null;
    if (externalRef) {
      const existing = await this.repo.findNoteByExternalRef(context.row.id, externalRef);
      if (existing) {
        const linkMap = await this.repo.listCrossLinksForNotes([existing.id]);
        return mapNoteRow(existing, (linkMap.get(existing.id) ?? []).map(mapCrossLinkRow));
      }
    }

    const content = (dto.content ?? '').trim();
    const media = this.buildMedia(dto.media ?? []);
    const todoItems = this.buildTodoItems(dto.todoItems ?? []);
    if (!content && media.length === 0 && todoItems.length === 0) {
      throw new BadRequestException('Заметка должна содержать текст, медиа или задачи');
    }

    const style = normalizeNoteStyle(dto.style ?? this.inferStyle(media, todoItems));
    const semanticType = normalizeNoteSemanticType(dto.semanticType, style);
    const defaultEmoji = style === 'IDEA' ? '💡' : style === 'CALENDAR' ? '📅' : null;
    const width = clamp(dto.width ?? 280, 220, 420);
    const position = clampNotePosition({
      x: dto.x ?? context.view.width / 2,
      y: dto.y ?? context.view.height / 2,
      boardWidth: context.view.width,
      boardHeight: context.view.height,
      noteWidth: width,
    });
    const actor = await this.resolveActor(dto, context.view, identity);
    const subActor = dto.subActorId?.trim()
      ? await this.actors.resolveActorSnapshot(dto.subActorId.trim())
      : null;
    const workstationUser = normalizeWorkstationUser(dto.workstationUser ?? identity.workstationUser);
    const isPinned = Boolean(dto.isPinned);
    const isFavorite = Boolean(dto.isFavorite);
    const now = new Date();
    const nowIso = now.toISOString();
    const dateKey = normalizeDateKey(dto.dateKey, now);
    const time = normalizeTimeHm(dto.time, now);
    const timeMinutes = parseTimeToMinutes(time);
    const occurredAt = buildOccurredAtIso(dateKey, time);

    let replyToNoteId: string | null = null;
    let replyToAuthorName: string | null = null;
    let replyToTextSnippet: string | null = null;
    if (dto.replyToNoteId?.trim()) {
      const parent = await this.repo.findNoteById(dto.replyToNoteId.trim());
      if (parent && parent.board_id === context.row.id) {
        replyToNoteId = parent.id;
        replyToAuthorName = parent.actor_name;
        replyToTextSnippet = (parent.content || '').slice(0, 140);
      }
    }

    const id = `note-${randomUUID()}`;
    const zIndex = (await this.repo.maxZIndex(context.row.id)) + 1;

    const row = await this.repo.createNote({
      id,
      board_id: context.row.id,
      x: position.x,
      y: position.y,
      z_index: zIndex,
      width,
      style,
      title: dto.title?.trim() || null,
      semantic_type: semanticType,
      mood_emoji: dto.moodEmoji?.trim() || dto.statusEmoji?.trim() || defaultEmoji,
      date_key: dateKey,
      time,
      time_minutes: timeMinutes,
      occurred_at: occurredAt,
      actor_id: actor.actorId,
      actor_name: actor.actorName,
      actor_avatar: actor.actorAvatar,
      actor_accent: actor.actorAccent,
      actor_title: actor.actorTitle,
      sub_actor_id: subActor?.actorId ?? dto.subActorId?.trim() ?? null,
      sub_actor_name: subActor?.actorName ?? dto.subActorName?.trim() ?? null,
      sub_actor_avatar: subActor?.actorAvatar ?? dto.subActorAvatar?.trim() ?? null,
      workstation_user: workstationUser,
      author_profile_id: identity.profileId,
      author_profile_name: identity.profileName,
      content,
      status_emoji: dto.statusEmoji?.trim() || dto.moodEmoji?.trim() || defaultEmoji,
      accent_color: normalizeAccentColor(dto.accentColor),
      has_pin: dto.hasPin ?? true,
      is_pinned: isPinned,
      pinned_at: isPinned ? nowIso : null,
      is_favorite: isFavorite,
      favorited_at: isFavorite ? nowIso : null,
      is_pinned_to_hero: Boolean(dto.isPinnedToHero),
      tags: normalizeTags(dto.tags),
      link_title: dto.linkTitle?.trim() || null,
      link_url: dto.linkUrl?.trim() || null,
      media,
      todo_items: todoItems,
      event_at: dto.eventAt ? new Date(dto.eventAt).toISOString() : null,
      reply_to_note_id: replyToNoteId,
      reply_to_author_name: replyToAuthorName,
      reply_to_text_snippet: replyToTextSnippet,
      weather: dto.weather ?? null,
      world_moment: dto.worldMoment ?? null,
      geo: normalizeNoteGeo(dto.geo) ?? parseNoteGeoText(content),
      shared_with_group: Boolean(dto.sharedWithGroup),
      external_ref: externalRef,
    });

    let note = mapNoteRow(row);
    if (!options.skipSeasonsSync) {
      note = await this.pushToIntegrations(context.view, note);
    }
    return note;
  }

  async updateNote(id: string, dto: UpdateNoteInput, identity: RequestIdentity): Promise<BoardNoteView> {
    const context = await this.access.requireNote(id, identity, 'post');
    if (context.note.source_note_id) {
      throw new ForbiddenException('Запись из TimeLines доступна только для чтения');
    }
    const current = mapNoteRow(context.note);
    const fields: Record<string, unknown> = {};

    if (dto.isPinned !== undefined && dto.isPinned !== current.isPinned) {
      this.access.assertAccess(context.row, context.members, identity, 'pin');
      fields.is_pinned = dto.isPinned;
      fields.pinned_at = dto.isPinned ? new Date().toISOString() : null;
    }
    if (dto.isFavorite !== undefined && dto.isFavorite !== current.isFavorite) {
      this.access.assertAccess(context.row, context.members, identity, 'pin');
      fields.is_favorite = dto.isFavorite;
      fields.favorited_at = dto.isFavorite ? new Date().toISOString() : null;
    }
    if (dto.isPinnedToHero !== undefined) {
      fields.is_pinned_to_hero = Boolean(dto.isPinnedToHero);
    }
    if (dto.title !== undefined) fields.title = dto.title?.trim() || null;
    if (dto.content !== undefined) fields.content = dto.content.trim();
    if (dto.style !== undefined) fields.style = normalizeNoteStyle(dto.style);
    if (dto.semanticType !== undefined) fields.semantic_type = normalizeNoteSemanticType(dto.semanticType, current.style);
    if (dto.moodEmoji !== undefined) fields.mood_emoji = dto.moodEmoji?.trim() || null;
    if (dto.dateKey !== undefined || dto.time !== undefined) {
      const nextDateKey = dto.dateKey !== undefined ? normalizeDateKey(dto.dateKey) : current.dateKey;
      const nextTime = dto.time !== undefined ? normalizeTimeHm(dto.time) : current.time;
      fields.date_key = nextDateKey;
      fields.time = nextTime;
      fields.time_minutes = parseTimeToMinutes(nextTime);
      fields.occurred_at = buildOccurredAtIso(nextDateKey, nextTime);
    }
    if (dto.accentColor !== undefined) fields.accent_color = normalizeAccentColor(dto.accentColor);
    if (dto.tags !== undefined) fields.tags = normalizeTags(dto.tags);
    if (dto.statusEmoji !== undefined) fields.status_emoji = dto.statusEmoji?.trim() || null;
    if (dto.linkTitle !== undefined) fields.link_title = dto.linkTitle?.trim() || null;
    if (dto.linkUrl !== undefined) fields.link_url = dto.linkUrl?.trim() || null;
    if (dto.hasPin !== undefined) fields.has_pin = dto.hasPin;
    if (dto.eventAt !== undefined) {
      fields.event_at = dto.eventAt ? new Date(dto.eventAt).toISOString() : null;
    }
    if (dto.weather !== undefined) fields.weather = dto.weather ?? null;
    if (dto.worldMoment !== undefined) fields.world_moment = dto.worldMoment ?? null;
    if (dto.geo !== undefined) fields.geo = dto.geo === null ? null : normalizeNoteGeo(dto.geo);
    if (dto.sharedWithGroup !== undefined) fields.shared_with_group = Boolean(dto.sharedWithGroup);
    if (dto.width !== undefined) fields.width = clamp(dto.width, 220, 420);
    if (dto.todoItems !== undefined) fields.todo_items = this.buildTodoItems(dto.todoItems, current.todoItems);
    if (dto.media !== undefined) fields.media = this.buildMedia(dto.media);
    if (dto.actorId !== undefined) {
      const actor = await this.resolveActor({ actorId: dto.actorId } as CreateNoteInput, context.view, identity);
      fields.actor_id = actor.actorId;
      fields.actor_name = actor.actorName;
      fields.actor_avatar = actor.actorAvatar;
      fields.actor_accent = actor.actorAccent;
      fields.actor_title = actor.actorTitle;
    }
    if (dto.subActorId !== undefined) {
      const subActor = dto.subActorId?.trim()
        ? await this.actors.resolveActorSnapshot(dto.subActorId.trim())
        : null;
      fields.sub_actor_id = subActor?.actorId ?? null;
      fields.sub_actor_name = subActor?.actorName ?? null;
      fields.sub_actor_avatar = subActor?.actorAvatar ?? null;
    }

    const row = await this.repo.updateNote(id, fields);
    if (!row) throw new NotFoundException('Заметка не найдена');
    const linkMap = await this.repo.listCrossLinksForNotes([row.id]);
    return this.pushToIntegrations(
      context.view,
      mapNoteRow(row, (linkMap.get(row.id) ?? []).map(mapCrossLinkRow)),
    );
  }

  async moveNote(
    id: string,
    dto: { x: number; y: number; bringToFront?: boolean },
    identity: RequestIdentity,
  ): Promise<{ id: string; x: number; y: number; zIndex: number; updatedAt: string }> {
    const context = await this.access.requireNote(id, identity, 'post', { light: true });
    const width = Number(context.note.width);
    const position = clampNotePosition({
      x: dto.x,
      y: dto.y,
      boardWidth: Number(context.row.width),
      boardHeight: Number(context.row.height),
      noteWidth: width,
    });
    const row = await this.repo.moveNotePosition(
      id,
      context.row.id,
      position.x,
      position.y,
      Boolean(dto.bringToFront),
    );
    if (!row) throw new NotFoundException('Заметка не найдена');
    return {
      id,
      x: Number(row.x),
      y: Number(row.y),
      zIndex: Number(row.z_index),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  async setPinned(id: string, pinned: boolean | undefined, identity: RequestIdentity): Promise<BoardNoteView> {
    const context = await this.access.requireNote(id, identity, 'pin');
    const next = pinned ?? !context.note.is_pinned;
    const row = await this.repo.updateNote(id, {
      is_pinned: next,
      pinned_at: next ? new Date().toISOString() : null,
    });
    if (!row) throw new NotFoundException('Заметка не найдена');
    const linkMap = await this.repo.listCrossLinksForNotes([row.id]);
    return this.pushToIntegrations(
      context.view,
      mapNoteRow(row, (linkMap.get(row.id) ?? []).map(mapCrossLinkRow)),
    );
  }

  async setFavorite(id: string, favorite: boolean | undefined, identity: RequestIdentity): Promise<BoardNoteView> {
    const context = await this.access.requireNote(id, identity, 'pin');
    const next = favorite ?? !Boolean(context.note.is_favorite);
    const row = await this.repo.updateNote(id, {
      is_favorite: next,
      favorited_at: next ? new Date().toISOString() : null,
    });
    if (!row) throw new NotFoundException('Заметка не найдена');
    const linkMap = await this.repo.listCrossLinksForNotes([row.id]);
    return mapNoteRow(row, (linkMap.get(row.id) ?? []).map(mapCrossLinkRow));
  }

  async createCrossLink(
    dto: { sourceNoteId: string; targetNoteId: string; relationType?: string; relationLabel?: string },
    identity: RequestIdentity,
  ): Promise<BoardCrossRefView> {
    const sourceCtx = await this.access.requireNote(dto.sourceNoteId, identity, 'post');
    const targetCtx = await this.access.requireNote(dto.targetNoteId, identity, 'view');
    if (sourceCtx.view.privacy === 'PUBLIC' && targetCtx.view.privacy === 'PRIVATE') {
      throw new ForbiddenException('Нельзя ссылаться из публичной доски на приватную');
    }
    const row = await this.repo.createCrossLink({
      id: `xref-${randomUUID()}`,
      sourceBoardId: sourceCtx.row.id,
      sourceNoteId: sourceCtx.note.id,
      targetBoardId: targetCtx.row.id,
      targetNoteId: targetCtx.note.id,
      relationType: dto.relationType?.trim() || 'CHILD_SESSION',
      relationLabel: dto.relationLabel?.trim() || targetCtx.view.title,
      previewCache: {
        targetBoardSlug: targetCtx.view.slug,
        targetBoardTitle: targetCtx.view.title,
        targetTime: targetCtx.note.time,
        targetDateKey: targetCtx.note.date_key,
        targetSnippet: (targetCtx.note.content || '').slice(0, 120),
      },
    });
    return mapCrossLinkRow({
      ...row,
      target_board_slug: targetCtx.view.slug,
      target_board_title: targetCtx.view.title,
      target_time: targetCtx.note.time,
      target_date_key: targetCtx.note.date_key,
      target_snippet: (targetCtx.note.content || '').slice(0, 120),
    });
  }

  async deleteCrossLink(id: string, identity: RequestIdentity): Promise<{ deleted: boolean }> {
    const link = await this.repo.findCrossLinkById(id);
    if (!link) return { deleted: false };
    await this.access.requireNote(link.source_note_id, identity, 'post', { light: true });
    return { deleted: await this.repo.deleteCrossLink(id) };
  }

  /** Moves or copies a note to another board or Simple Board subboard, optionally linking to parent. */
  async transferNote(
    id: string,
    dto: TransferNoteInput,
    identity: RequestIdentity,
  ): Promise<TransferNoteResult> {
    const perm = dto.mode === 'move' ? 'post' : 'view';
    const sourceCtx = await this.access.requireNote(id, identity, perm);
    const sourceNote = mapNoteRow(sourceCtx.note);
    const targetSlug = dto.targetBoardSlug?.trim() || sourceCtx.view.slug;
    const targetCtx = await this.access.requireBoard(targetSlug, identity, 'post');
    const sameBoard = targetCtx.view.id === sourceCtx.view.id;
    const targetSimpleBoardId = dto.targetSimpleBoardId?.trim() || null;

    if (dto.mode === 'move' && sourceNote.source) {
      throw new ForbiddenException('Запись из TimeLines нельзя перенести целиком, но её можно скопировать');
    }

    if (sameBoard && dto.mode === 'move') {
      await this.access.requireNote(id, identity, 'pin');
      await this.applySameBoardMove(
        sourceCtx.view,
        sourceNote,
        dto.sourceSimpleBoardId?.trim() || null,
        targetSimpleBoardId,
        dto.x,
        dto.y,
      );
      const updated = await this.getNote(sourceNote.id, identity);
      return {
        mode: 'move',
        note: updated,
        sourceNoteId: sourceNote.id,
        sourceBoardId: sourceCtx.view.id,
        sourceBoardSlug: sourceCtx.view.slug,
        targetBoardId: targetCtx.view.id,
        targetBoardSlug: targetCtx.view.slug,
        targetSimpleBoardId,
        removedFromSource: false,
        parentLinkCreated: false,
      };
    }

    if (dto.mode === 'copy') {
      return this.copyNoteToTarget(
        sourceCtx.view,
        sourceNote,
        targetCtx.view,
        targetSimpleBoardId,
        Boolean(dto.linkParent),
        dto.x,
        dto.y,
        identity,
      );
    }

    return this.moveNoteBetweenBoards(
      sourceCtx.view,
      sourceNote,
      targetCtx.view,
      dto.sourceSimpleBoardId?.trim() || null,
      targetSimpleBoardId,
      dto.x,
      dto.y,
      identity,
    );
  }

  private buildCopiedNoteInput(
    source: BoardNoteView,
    targetBoard: BoardView,
    targetX?: number,
    targetY?: number,
    replyToNoteId?: string,
  ): CreateNoteInput {
    const width = clamp(source.width || 280, 220, 420);
    const position = clampNotePosition({
      x: targetX ?? Math.round(targetBoard.width / 2),
      y: targetY ?? Math.round(targetBoard.height / 2),
      boardWidth: targetBoard.width,
      boardHeight: targetBoard.height,
      noteWidth: width,
    });
    return {
      x: position.x,
      y: position.y,
      width,
      content: source.content,
      title: source.title,
      style: source.style,
      semanticType: source.semanticType,
      moodEmoji: source.moodEmoji,
      dateKey: source.dateKey,
      time: source.time,
      accentColor: source.accentColor,
      tags: [...source.tags],
      actorId: source.actorId,
      actorName: source.actorName,
      actorAvatar: source.actorAvatar,
      actorAccent: source.actorAccent,
      actorTitle: source.actorTitle,
      subActorId: source.subActorId,
      subActorName: source.subActorName,
      subActorAvatar: source.subActorAvatar,
      workstationUser: source.workstationUser,
      statusEmoji: source.statusEmoji,
      linkTitle: source.linkTitle,
      linkUrl: source.linkUrl,
      hasPin: source.hasPin,
      eventAt: source.eventAt,
      replyToNoteId: replyToNoteId ?? null,
      weather: source.weather,
      worldMoment: source.worldMoment,
      geo: source.geo,
      sharedWithGroup: source.sharedWithGroup,
      media: source.media.map((m) => ({
        mediaAssetId: m.mediaAssetId,
        url: m.url,
        thumbnailUrl: m.thumbnailUrl,
        filename: m.filename,
        mimeType: m.mimeType,
        sizeBytes: m.sizeBytes,
        kind: m.kind,
        durationSeconds: m.durationSeconds,
        width: m.width,
        height: m.height,
        caption: m.caption,
      })),
      todoItems: source.todoItems.map((t) => ({
        title: t.title,
        completed: t.completed,
        priority: t.priority,
      })),
    };
  }

  private async copyNoteToTarget(
    sourceBoard: BoardView,
    sourceNote: BoardNoteView,
    targetBoard: BoardView,
    targetSimpleBoardId: string | null,
    linkParent: boolean,
    targetX: number | undefined,
    targetY: number | undefined,
    identity: RequestIdentity,
  ): Promise<TransferNoteResult> {
    const sameBoard = sourceBoard.id === targetBoard.id;
    const input = this.buildCopiedNoteInput(
      sourceNote,
      targetBoard,
      targetX,
      targetY,
      sameBoard && linkParent ? sourceNote.id : undefined,
    );
    const created = await this.createNote(targetBoard.slug, input, identity);
    let parentLinkCreated = false;
    if (linkParent) {
      try {
        await this.createCrossLink(
          {
            sourceNoteId: created.id,
            targetNoteId: sourceNote.id,
            relationType: 'COPIED_FROM',
            relationLabel: `Родитель · ${sourceBoard.title}`,
          },
          identity,
        );
        parentLinkCreated = true;
      } catch {
        parentLinkCreated = false;
      }
    }
    if (targetSimpleBoardId) {
      await this.pinNoteOnTargetSimpleBoard(targetBoard, targetSimpleBoardId, created.id, created.x, created.y);
    }
    const hydrated = await this.getNote(created.id, identity);
    return {
      mode: 'copy',
      note: hydrated,
      sourceNoteId: sourceNote.id,
      sourceBoardId: sourceBoard.id,
      sourceBoardSlug: sourceBoard.slug,
      targetBoardId: targetBoard.id,
      targetBoardSlug: targetBoard.slug,
      targetSimpleBoardId,
      removedFromSource: false,
      parentLinkCreated,
    };
  }

  private async moveNoteBetweenBoards(
    sourceBoard: BoardView,
    sourceNote: BoardNoteView,
    targetBoard: BoardView,
    sourceSimpleBoardId: string | null,
    targetSimpleBoardId: string | null,
    targetX: number | undefined,
    targetY: number | undefined,
    _identity: RequestIdentity,
  ): Promise<TransferNoteResult> {
    await Promise.all([
      this.seasons.enabled && sourceBoard.seasonsEnabled ? this.seasons.deleteNote(sourceNote).catch(() => null) : Promise.resolve(null),
      sourceBoard.timelinesEnabled ? this.timelines.deleteNote(sourceBoard, sourceNote).catch(() => null) : Promise.resolve(null),
    ]);
    await this.removeNoteFromSourceBoardLayouts(sourceBoard, sourceNote.id, sourceSimpleBoardId);
    const pos = clampNotePosition({
      x: targetX ?? Math.round(targetBoard.width / 2),
      y: targetY ?? Math.round(targetBoard.height / 2),
      boardWidth: targetBoard.width,
      boardHeight: targetBoard.height,
      noteWidth: sourceNote.width || 280,
    });
    const nextZ = (await this.repo.maxZIndex(targetBoard.id)) + 1;
    const movedRow = await this.repo.moveNoteToBoard(sourceNote.id, targetBoard.id, pos.x, pos.y, nextZ);
    if (!movedRow) throw new NotFoundException('Заметка не найдена');
    if (targetSimpleBoardId) {
      await this.pinNoteOnTargetSimpleBoard(targetBoard, targetSimpleBoardId, sourceNote.id, pos.x, pos.y);
    }
    const linkMap = await this.repo.listCrossLinksForNotes([movedRow.id]);
    const view = await this.pushToIntegrations(
      targetBoard,
      mapNoteRow(movedRow, (linkMap.get(movedRow.id) ?? []).map(mapCrossLinkRow)),
    );
    return {
      mode: 'move',
      note: view,
      sourceNoteId: sourceNote.id,
      sourceBoardId: sourceBoard.id,
      sourceBoardSlug: sourceBoard.slug,
      targetBoardId: targetBoard.id,
      targetBoardSlug: targetBoard.slug,
      targetSimpleBoardId,
      removedFromSource: true,
      parentLinkCreated: false,
    };
  }

  private async applySameBoardMove(
    board: BoardView,
    note: BoardNoteView,
    sourceSimpleBoardId: string | null,
    targetSimpleBoardId: string | null,
    targetX?: number,
    targetY?: number,
  ): Promise<void> {
    const tabs = normalizeSimpleBoards(board.simpleBoards, board.width, board.height);
    const targetTab = tabs.find((t) => t.id === targetSimpleBoardId) ?? tabs[0];
    if (!targetTab) return;
    const pos = clampNotePosition({
      x: targetX ?? note.x,
      y: targetY ?? note.y,
      boardWidth: board.width,
      boardHeight: board.height,
      noteWidth: note.width || 280,
    });
    const nextTabs = tabs.map((tab) => {
      if (sourceSimpleBoardId && tab.id === sourceSimpleBoardId && tab.id !== targetTab.id) {
        const nextPlacements = { ...tab.placements };
        delete nextPlacements[note.id];
        return {
          ...tab,
          pinnedNoteIds: tab.pinnedNoteIds.filter((nid) => nid !== note.id),
          placements: nextPlacements,
        };
      }
      if (tab.id === targetTab.id) {
        return {
          ...tab,
          pinnedNoteIds: tab.pinnedNoteIds.includes(note.id) ? tab.pinnedNoteIds : [...tab.pinnedNoteIds, note.id],
          placements: { ...tab.placements, [note.id]: { x: pos.x, y: pos.y } },
        };
      }
      return tab;
    });
    await this.repo.updateBoard(board.id, {
      simple_boards: normalizeSimpleBoards(nextTabs, board.width, board.height),
    });
  }

  private async removeNoteFromSourceBoardLayouts(
    board: BoardView,
    noteId: string,
    _sourceSimpleBoardId: string | null,
  ): Promise<void> {
    const desktop = normalizeDesktopConfig(board.desktopConfig, board.width, board.height);
    const nextDesktop = {
      ...desktop,
      pinnedNoteIds: desktop.pinnedNoteIds.filter((nid) => nid !== noteId),
    };
    const nextTabs = normalizeSimpleBoards(board.simpleBoards, board.width, board.height).map((tab) => {
      const nextPlacements = { ...tab.placements };
      delete nextPlacements[noteId];
      return {
        ...tab,
        pinnedNoteIds: tab.pinnedNoteIds.filter((nid) => nid !== noteId),
        placements: nextPlacements,
      };
    });
    await this.repo.updateBoard(board.id, {
      desktop_config: nextDesktop,
      simple_boards: nextTabs,
    });
  }

  private async pinNoteOnTargetSimpleBoard(
    targetBoard: BoardView,
    simpleBoardId: string,
    noteId: string,
    x: number,
    y: number,
  ): Promise<void> {
    const tabs = normalizeSimpleBoards(targetBoard.simpleBoards, targetBoard.width, targetBoard.height);
    const nextTabs = tabs.map((tab) =>
      tab.id === simpleBoardId
        ? {
            ...tab,
            pinnedNoteIds: tab.pinnedNoteIds.includes(noteId) ? tab.pinnedNoteIds : [...tab.pinnedNoteIds, noteId],
            placements: { ...tab.placements, [noteId]: { x, y } },
          }
        : tab,
    );
    await this.repo.updateBoard(targetBoard.id, {
      simple_boards: normalizeSimpleBoards(nextTabs, targetBoard.width, targetBoard.height),
    });
  }

  async postAgentSummary(
    dto: {
      boardId: string;
      title?: string;
      text: string;
      actorId?: string;
      tags?: string[];
      anchorBoardId?: string;
      anchorLabel?: string;
    },
    identity: RequestIdentity,
  ): Promise<{ note: BoardNoteView; anchorNote: BoardNoteView | null }> {
    const note = await this.createNote(
      dto.boardId,
      {
        title: dto.title?.trim() || 'Сводка агента',
        content: dto.text,
        style: 'IDEA',
        semanticType: 'action',
        moodEmoji: '🤖',
        actorId: dto.actorId || 'actor-antigravity-agent',
        tags: dto.tags ?? ['agent-summary'],
      },
      identity,
    );

    let anchorNote: BoardNoteView | null = null;
    if (dto.anchorBoardId?.trim()) {
      anchorNote = await this.createNote(
        dto.anchorBoardId.trim(),
        {
          title: dto.anchorLabel?.trim() || dto.title?.trim() || 'Сводка агента',
          content: `${dto.title?.trim() ? `**${dto.title.trim()}** — ` : ''}${dto.text.slice(0, 220)}`,
          style: 'MESSAGE',
          semanticType: 'action',
          moodEmoji: '🔗',
          actorId: dto.actorId || 'actor-antigravity-agent',
          tags: dto.tags ?? ['agent-summary'],
        },
        identity,
      );
      await this.createCrossLink(
        {
          sourceNoteId: anchorNote.id,
          targetNoteId: note.id,
          relationType: 'AGENT_SUMMARY',
          relationLabel: dto.anchorLabel?.trim() || note.title || 'Сводка',
        },
        identity,
      );
    }

    return { note, anchorNote };
  }

  async toggleTodo(
    id: string,
    todoId: string,
    completed: boolean | undefined,
    identity: RequestIdentity,
  ): Promise<BoardNoteView> {
    const context = await this.access.requireNote(id, identity, 'post');
    const current = mapNoteRow(context.note);
    const items = current.todoItems.map((item) => ({ ...item }));
    const target = items.find((item) => item.id === todoId);
    if (!target) throw new NotFoundException(`Пункт '${todoId}' не найден в заметке`);
    target.completed = completed ?? !target.completed;
    target.completedAt = target.completed ? new Date().toISOString() : null;

    const row = await this.repo.updateNote(id, { todo_items: items });
    if (!row) throw new NotFoundException('Заметка не найдена');
    return this.pushToIntegrations(context.view, mapNoteRow(row));
  }

  async deleteNote(
    id: string,
    identity: RequestIdentity,
    options: { permanent?: boolean } = {},
  ): Promise<{ deleted: boolean; hidden?: boolean; seasonsDeleted: boolean; timelinesDeleted: boolean }> {
    const context = await this.access.requireNote(id, identity, 'post');
    const note = mapNoteRow(context.note);
    // A mirrored TimeLine entry cannot be deleted locally: hide it instead, so the next
    // sync does not resurrect it and local pins are not lost.
    if (note.source) {
      await this.repo.updateNote(id, { hidden_at: new Date().toISOString() });
      return { deleted: false, hidden: true, seasonsDeleted: false, timelinesDeleted: false };
    }
    if (options.permanent) {
      const deleted = await this.repo.deleteNote(id);
      if (!deleted) throw new NotFoundException('Заметка не найдена');
    } else {
      const softDeleted = await this.repo.softDeleteNote(id);
      if (!softDeleted) throw new NotFoundException('Заметка не найдена');
    }
    const [seasonsResult, timelinesResult] = await Promise.all([
      this.seasons.enabled && context.view.seasonsEnabled ? this.seasons.deleteNote(note) : Promise.resolve({ deleted: false }),
      context.view.timelinesEnabled ? this.timelines.deleteNote(context.view, note) : Promise.resolve({ deleted: false }),
    ]);
    return {
      deleted: true,
      seasonsDeleted: seasonsResult.deleted,
      timelinesDeleted: timelinesResult.deleted,
    };
  }

  /** Restore a soft-deleted native note (or unhide a mirrored TimeLine entry). */
  async restoreNote(id: string, identity: RequestIdentity): Promise<BoardNoteView> {
    const context = await this.access.requireNote(id, identity, 'post', { includeDeleted: true });
    if (context.note.source_note_id) {
      if (context.note.hidden_at) {
        return this.setHidden(id, false, identity);
      }
      const linkMap = await this.repo.listCrossLinksForNotes([context.note.id]);
      return mapNoteRow(context.note, (linkMap.get(context.note.id) ?? []).map(mapCrossLinkRow));
    }
    const row = context.note.deleted_at
      ? await this.repo.restoreNote(id)
      : context.note;
    if (!row) throw new NotFoundException('Заметка не найдена');
    const linkMap = await this.repo.listCrossLinksForNotes([row.id]);
    const view = mapNoteRow(row, (linkMap.get(row.id) ?? []).map(mapCrossLinkRow));
    return context.note.deleted_at ? this.pushToIntegrations(context.view, view) : view;
  }

  /** Hide or restore a mirrored TimeLine entry without touching the source. */
  async setHidden(id: string, hidden: boolean, identity: RequestIdentity): Promise<BoardNoteView> {
    const context = await this.access.requireNote(id, identity, 'post');
    if (!context.note.source_note_id) {
      throw new BadRequestException('Скрывать можно только записи из TimeLines');
    }
    const row = await this.repo.updateNote(id, {
      hidden_at: hidden ? new Date().toISOString() : null,
    });
    if (!row) throw new NotFoundException('Заметка не найдена');
    return mapNoteRow(row);
  }

  /**
   * Routes a note to the configured ecosystem feed.
   * - TimeLines pass-through mode: TimeLines owns the Seasons projection, so Boards
   *   does not create a duplicate Seasons note.
   * - Seasons-only: direct `ingestNote`.
   */
  private async pushToIntegrations(board: BoardView, note: BoardNoteView): Promise<BoardNoteView> {
    // Mirrored TimeLine entries are read-only replicas: never push them back.
    if (note.source) return note;
    if (board.timelinesEnabled) {
      const timeline = await this.timelines.syncNote(board, note);
      if (timeline.synced && timeline.noteId) {
        await this.repo.recordTimelinesSync(note.id, timeline.noteId);
        return { ...note, timelinesNoteId: timeline.noteId, timelinesSyncedAt: new Date().toISOString() };
      }
      // Best-effort fallback so a TimeLines outage does not lose the Seasons projection.
      if (!this.seasons.enabled || !board.seasonsEnabled) return note;
    } else if (!this.seasons.enabled || !board.seasonsEnabled) {
      return note;
    }

    const result = await this.seasons.syncNote(board, note);
    if (!result.synced || !result.noteId) return note;
    await this.repo.recordSeasonsSync(note.id, result.noteId);
    return { ...note, seasonsNoteId: result.noteId, seasonsSyncedAt: new Date().toISOString() };
  }

  private inferStyle(media: BoardNoteMedia[], todoItems: BoardTodoItem[]): NoteStyle {
    if (todoItems.length > 0) return 'TODO';
    const kinds = new Set(media.map((item) => item.kind));
    if (kinds.has('VIDEO')) return 'VIDEO';
    if (kinds.has('AUDIO')) return 'AUDIO';
    if (kinds.has('IMAGE')) return 'PHOTO';
    return 'MESSAGE';
  }

  private buildMedia(input: NonNullable<CreateNoteInput['media']>): BoardNoteMedia[] {
    return input
      .filter((item) => item && String(item.url || '').trim())
      .slice(0, 12)
      .map((item) => {
        const mimeType = item.mimeType?.trim() || null;
        const kind = (item.kind ?? mediaKindFromMime(mimeType)) as NoteMediaKind;
        return {
          id: item.id?.trim() || `media-${randomUUID().slice(0, 8)}`,
          mediaAssetId: item.mediaAssetId?.trim() || null,
          url: String(item.url).trim(),
          thumbnailUrl: item.thumbnailUrl?.trim() || null,
          filename: item.filename?.trim() || null,
          mimeType,
          sizeBytes: Number.isFinite(Number(item.sizeBytes)) ? Number(item.sizeBytes) : null,
          kind,
          durationSeconds: Number.isFinite(Number(item.durationSeconds)) ? Number(item.durationSeconds) : null,
          width: Number.isFinite(Number(item.width)) ? Number(item.width) : null,
          height: Number.isFinite(Number(item.height)) ? Number(item.height) : null,
          caption: item.caption?.trim() || null,
        };
      });
  }

  private buildTodoItems(
    input: NonNullable<CreateNoteInput['todoItems']>,
    existing: BoardTodoItem[] = [],
  ): BoardTodoItem[] {
    const now = new Date().toISOString();
    const byId = new Map(existing.map((item) => [item.id, item]));
    return input
      .map((item, index) => {
        const title = String(item.title || '').trim();
        if (!title) return null;
        const previous = (item.id ? byId.get(item.id) : existing[index]) ?? undefined;
        const completed = item.completed ?? previous?.completed ?? false;
        return {
          id: item.id?.trim() || previous?.id || `todo-${randomUUID().slice(0, 8)}`,
          title: title.slice(0, 240),
          completed,
          priority: normalizeTodoPriority(item.priority ?? previous?.priority),
          createdAt: previous?.createdAt ?? now,
          completedAt: completed ? (previous?.completedAt ?? now) : null,
        } satisfies BoardTodoItem;
      })
      .filter((item): item is BoardTodoItem => item !== null)
      .slice(0, 100);
  }

  private async resolveActor(
    dto: CreateNoteInput,
    board: BoardView,
    identity: RequestIdentity,
  ): Promise<ActorAttribution> {
    const explicitId = dto.actorId?.trim();
    if (explicitId) {
      const snapshot = await this.actors.resolveActorSnapshot(explicitId);
      if (snapshot) return snapshot;
    }
    if (!explicitId && dto.actorName?.trim()) {
      return {
        actorId: null,
        actorName: dto.actorName.trim(),
        actorAvatar: dto.actorAvatar ?? null,
        actorAccent: dto.actorAccent ?? null,
        actorTitle: dto.actorTitle ?? null,
      };
    }
    const fallbackId = explicitId || board.defaultActorId || 'actor-alexey';
    const snapshot = await this.actors.resolveActorSnapshot(fallbackId);
    return (
      snapshot ?? {
        actorId: fallbackId,
        actorName: dto.actorName?.trim() || identity.profileName,
        actorAvatar: null,
        actorAccent: null,
        actorTitle: null,
      }
    );
  }

  /** Recomputes derived stats — used by tests and the board summary endpoint. */
  computeSummary(notes: BoardNoteView[]): {
    total: number;
    pinned: number;
    withMedia: number;
    todo: { total: number; completed: number; percent: number };
  } {
    const todoItems = notes.flatMap((note) => note.todoItems);
    return {
      total: notes.length,
      pinned: notes.filter((note) => note.isPinned).length,
      withMedia: notes.filter((note) => note.media.length > 0).length,
      todo: computeTodoProgress(todoItems),
    };
  }
}
