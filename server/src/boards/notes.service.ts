import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  AccentColor,
  BoardNoteFilters,
  BoardNoteMedia,
  BoardNoteView,
  BoardTodoItem,
  BoardView,
  CreateNoteInput,
  NoteMediaKind,
  NoteStyle,
  RequestIdentity,
  UpdateNoteInput,
  clamp,
  clampNotePosition,
  computeTodoProgress,
  mediaKindFromMime,
  normalizeAccentColor,
  normalizeNoteStyle,
  normalizeTags,
  normalizeTodoPriority,
  normalizeWorkstationUser,
} from '@lemon/boards-sdk';
import { mapNoteRow, normalizeMediaRows } from '../common/rows';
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
    private readonly db: DatabaseService,
    private readonly repo: BoardsRepository,
    private readonly access: BoardAccessService,
    private readonly actors: ActorsService,
    private readonly seasons: SeasonsIntegrationService,
    private readonly timelines: TimelinesIntegrationService,
  ) {}

  async listNotes(slug: string, filters: BoardNoteFilters, identity: RequestIdentity): Promise<BoardNoteView[]> {
    const context = await this.access.requireBoard(slug, identity, 'view');
    const rows = await this.repo.listNotes(context.row.id, filters);
    return rows.map(mapNoteRow);
  }

  async getNote(id: string, identity: RequestIdentity): Promise<BoardNoteView> {
    const context = await this.access.requireNote(id, identity, 'view');
    return mapNoteRow(context.note);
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
    const content = (dto.content ?? '').trim();
    const media = this.buildMedia(dto.media ?? []);
    const todoItems = this.buildTodoItems(dto.todoItems ?? []);
    if (!content && media.length === 0 && todoItems.length === 0) {
      throw new BadRequestException('Заметка должна содержать текст, медиа или задачи');
    }

    const style = normalizeNoteStyle(dto.style ?? this.inferStyle(media, todoItems));
    const defaultEmoji = style === 'IDEA' ? '💡' : style === 'CALENDAR' ? '📅' : null;
    const width = clamp(dto.width ?? 280, 220, 420);
    const position = clampNotePosition({
      x: dto.x,
      y: dto.y,
      boardWidth: context.view.width,
      boardHeight: context.view.height,
      noteWidth: width,
    });
    const actor = await this.resolveActor(dto, context.view, identity);
    const workstationUser = normalizeWorkstationUser(dto.workstationUser ?? identity.workstationUser);
    const isPinned = Boolean(dto.isPinned);
    const now = new Date().toISOString();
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
      actor_id: actor.actorId,
      actor_name: actor.actorName,
      actor_avatar: actor.actorAvatar,
      actor_accent: actor.actorAccent,
      actor_title: actor.actorTitle,
      workstation_user: workstationUser,
      author_profile_id: identity.profileId,
      author_profile_name: identity.profileName,
      content,
      status_emoji: dto.statusEmoji?.trim() || defaultEmoji,
      accent_color: normalizeAccentColor(dto.accentColor),
      has_pin: dto.hasPin ?? true,
      is_pinned: isPinned,
      pinned_at: isPinned ? now : null,
      tags: normalizeTags(dto.tags),
      link_title: dto.linkTitle?.trim() || null,
      link_url: dto.linkUrl?.trim() || null,
      media,
      todo_items: todoItems,
      event_at: dto.eventAt ? new Date(dto.eventAt).toISOString() : null,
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
    if (dto.content !== undefined) fields.content = dto.content.trim();
    if (dto.style !== undefined) fields.style = normalizeNoteStyle(dto.style);
    if (dto.accentColor !== undefined) fields.accent_color = normalizeAccentColor(dto.accentColor);
    if (dto.tags !== undefined) fields.tags = normalizeTags(dto.tags);
    if (dto.statusEmoji !== undefined) fields.status_emoji = dto.statusEmoji?.trim() || null;
    if (dto.linkTitle !== undefined) fields.link_title = dto.linkTitle?.trim() || null;
    if (dto.linkUrl !== undefined) fields.link_url = dto.linkUrl?.trim() || null;
    if (dto.hasPin !== undefined) fields.has_pin = dto.hasPin;
    if (dto.eventAt !== undefined) {
      fields.event_at = dto.eventAt ? new Date(dto.eventAt).toISOString() : null;
    }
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

    const row = await this.repo.updateNote(id, fields);
    if (!row) throw new NotFoundException('Заметка не найдена');
    return this.pushToIntegrations(context.view, mapNoteRow(row));
  }

  async moveNote(
    id: string,
    dto: { x: number; y: number; bringToFront?: boolean },
    identity: RequestIdentity,
  ): Promise<{ id: string; x: number; y: number; zIndex: number; updatedAt: string }> {
    const context = await this.access.requireNote(id, identity, 'post');
    const width = Number(context.note.width);
    const position = clampNotePosition({
      x: dto.x,
      y: dto.y,
      boardWidth: Number(context.row.width),
      boardHeight: Number(context.row.height),
      noteWidth: width,
    });
    const zIndex = dto.bringToFront
      ? (await this.repo.maxZIndex(context.row.id)) + 1
      : Number(context.note.z_index);
    const row = await this.repo.updateNote(id, { x: position.x, y: position.y, z_index: zIndex });
    if (!row) throw new NotFoundException('Заметка не найдена');
    return {
      id,
      x: Number(row.x),
      y: Number(row.y),
      zIndex: Number(row.z_index),
      updatedAt: new Date().toISOString(),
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
    return this.pushToIntegrations(context.view, mapNoteRow(row));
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
  ): Promise<{ deleted: boolean; hidden?: boolean; seasonsDeleted: boolean; timelinesDeleted: boolean }> {
    const context = await this.access.requireNote(id, identity, 'post');
    const note = mapNoteRow(context.note);
    // A mirrored TimeLine entry cannot be deleted locally: hide it instead, so the next
    // sync does not resurrect it and local pins are not lost.
    if (note.source) {
      await this.repo.updateNote(id, { hidden_at: new Date().toISOString() });
      return { deleted: false, hidden: true, seasonsDeleted: false, timelinesDeleted: false };
    }
    const deleted = await this.repo.deleteNote(id);
    if (!deleted) throw new NotFoundException('Заметка не найдена');
    const [seasonsResult, timelinesResult] = await Promise.all([
      context.view.seasonsEnabled ? this.seasons.deleteNote(note) : Promise.resolve({ deleted: false }),
      context.view.timelinesEnabled ? this.timelines.deleteNote(context.view, note) : Promise.resolve({ deleted: false }),
    ]);
    return {
      deleted: true,
      seasonsDeleted: seasonsResult.deleted,
      timelinesDeleted: timelinesResult.deleted,
    };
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
      if (!board.seasonsEnabled) return note;
    } else if (!board.seasonsEnabled) {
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
