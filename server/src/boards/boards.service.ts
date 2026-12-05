import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  BoardMemberView,
  BoardStyleConfig,
  BoardView,
  CreateBoardInput,
  RequestIdentity,
  UpdateBoardInput,
  clampBoardSize,
  normalizeBoardSlug,
  normalizeBoardStyle,
  normalizePrivacy,
  normalizeTowerElement,
  seasonsFeedSlugForBoard,
  withSlugSuffix,
} from '@lemon/boards-sdk';
import { BoardMemberRow, mapBoardRow, mapMemberRow } from '../common/rows';
import { DatabaseService } from '../database/database.service';
import { SeasonsIntegrationService } from '../integrations/seasons-integration.service';
import { BoardAccessService } from './board-access.service';
import { BoardMemberDto } from './boards.dto';
import { BoardsRepository } from './boards.repository';
import { NotesService } from './notes.service';

@Injectable()
export class BoardsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repo: BoardsRepository,
    private readonly access: BoardAccessService,
    private readonly seasons: SeasonsIntegrationService,
    private readonly notes: NotesService,
  ) {}

  async listBoards(identity: RequestIdentity, includeArchived = false): Promise<BoardView[]> {
    this.db.ensureAvailable();
    const rows = await this.repo.listBoards();
    const members = await this.repo.loadMembers();
    const byBoard = new Map<string, BoardMemberRow[]>();
    for (const member of members) {
      const list = byBoard.get(member.board_id) ?? [];
      list.push(member);
      byBoard.set(member.board_id, list);
    }
    return rows
      .filter((row) => includeArchived || !row.is_archived)
      .filter((row) => this.access.canView(row, byBoard.get(row.id) ?? [], identity))
      .map((row) => mapBoardRow(row, byBoard.get(row.id) ?? []));
  }

  async getBoard(slug: string, identity: RequestIdentity): Promise<BoardView> {
    const context = await this.access.requireBoard(slug, identity, 'view');
    return context.view;
  }

  async createBoard(dto: CreateBoardInput, identity: RequestIdentity): Promise<BoardView> {
    this.db.ensureAvailable();
    const title = dto.title?.trim();
    if (!title) throw new BadRequestException('Название доски обязательно');

    const baseSlug = dto.slug ? normalizeBoardSlug(dto.slug) : normalizeBoardSlug(title);
    let slug = baseSlug;
    for (let index = 2; await this.repo.slugExists(slug); index += 1) {
      slug = withSlugSuffix(baseSlug, index);
    }

    const size = clampBoardSize(dto.width, dto.height);
    const style = normalizeBoardStyle((dto.style ?? null) as Partial<BoardStyleConfig> | null);
    const privacy = normalizePrivacy(dto.privacy);
    const now = new Date().toISOString();
    const boardId = `board-${randomUUID()}`;

    await this.repo.createBoard({
      id: boardId,
      slug,
      title,
      description: dto.description?.trim() || null,
      width: size.width,
      height: size.height,
      style,
      privacy,
      allow_agents: dto.allowAgents ?? true,
      owner_profile_id: identity.profileId,
      owner_profile_name: identity.profileName,
      default_actor_id: dto.defaultActorId?.trim() || null,
      tower_element: normalizeTowerElement(dto.towerElement ?? null),
      seasons_stream_slug: dto.seasonsStreamSlug?.trim() || 'lemon-boards',
      seasons_feed_slug: dto.seasonsFeedSlug?.trim() || seasonsFeedSlugForBoard(slug),
      is_archived: false,
      is_default: dto.isDefault ?? false,
      created_at: now,
      updated_at: now,
    });

    await this.repo.upsertMember({
      boardId,
      profileId: identity.profileId,
      profileName: identity.profileName,
      profileType: identity.profileType,
      role: 'OWNER',
      canPost: true,
      canPin: true,
      addedByProfileId: identity.profileId,
    });

    const row = await this.repo.findBoardById(boardId);
    if (!row) throw new NotFoundException('Созданная доска не найдена');
    const members = await this.repo.loadMembers(boardId);
    const view = mapBoardRow(row, members);
    void this.seasons.ensureBoardFeed(view).catch(() => undefined);
    return view;
  }

  async updateBoard(slug: string, dto: UpdateBoardInput, identity: RequestIdentity): Promise<BoardView> {
    const context = await this.access.requireBoard(slug, identity, 'manage');
    const fields: Record<string, unknown> = {};

    if (dto.title !== undefined) fields.title = dto.title.trim();
    if (dto.description !== undefined) fields.description = dto.description?.trim() || null;
    if (dto.width !== undefined || dto.height !== undefined) {
      const size = clampBoardSize(dto.width ?? context.view.width, dto.height ?? context.view.height);
      fields.width = size.width;
      fields.height = size.height;
    }
    if (dto.style) {
      const requested = dto.style as Partial<BoardStyleConfig>;
      // A new preset brings its own gradient / dark flag; partial tweaks merge with the current style.
      fields.style = normalizeBoardStyle(
        requested.preset ? requested : { ...context.view.style, ...requested },
      );
    }
    if (dto.privacy !== undefined) fields.privacy = normalizePrivacy(dto.privacy);
    if (dto.allowAgents !== undefined) fields.allow_agents = Boolean(dto.allowAgents);
    if (dto.defaultActorId !== undefined) fields.default_actor_id = dto.defaultActorId?.trim() || null;
    if (dto.towerElement !== undefined) fields.tower_element = normalizeTowerElement(dto.towerElement);
    if (dto.seasonsStreamSlug !== undefined) fields.seasons_stream_slug = dto.seasonsStreamSlug.trim() || 'lemon-boards';
    if (dto.seasonsFeedSlug !== undefined) fields.seasons_feed_slug = dto.seasonsFeedSlug.trim();
    if (dto.isArchived !== undefined) fields.is_archived = Boolean(dto.isArchived);
    if (dto.isDefault !== undefined) fields.is_default = Boolean(dto.isDefault);

    const updated = await this.repo.updateBoard(context.row.id, fields);
    if (!updated) throw new NotFoundException('Доска не найдена');
    const members = await this.repo.loadMembers(context.row.id);
    const view = mapBoardRow(updated, members);
    void this.seasons.ensureBoardFeed(view).catch(() => undefined);
    return view;
  }

  async addMember(slug: string, dto: BoardMemberDto, identity: RequestIdentity): Promise<BoardMemberView> {
    const context = await this.access.requireBoard(slug, identity, 'manage');
    const profileId = dto.profileId.trim();
    if (!profileId) throw new BadRequestException('profileId обязателен');
    if (profileId === context.row.owner_profile_id) {
      throw new BadRequestException('Владелец уже имеет полный доступ к доске');
    }
    const member = await this.repo.upsertMember({
      boardId: context.row.id,
      profileId,
      profileName: dto.profileName?.trim() || null,
      profileType: dto.profileType ?? 'HUMAN',
      role: dto.role ?? 'MEMBER',
      canPost: dto.canPost ?? true,
      canPin: dto.canPin ?? true,
      addedByProfileId: identity.profileId,
    });
    return mapMemberRow(member);
  }

  async removeMember(slug: string, profileId: string, identity: RequestIdentity): Promise<{ removed: boolean }> {
    const context = await this.access.requireBoard(slug, identity, 'manage');
    if (profileId === context.row.owner_profile_id) {
      throw new BadRequestException('Владельца нельзя удалить из участников доски');
    }
    return { removed: await this.repo.removeMember(context.row.id, profileId) };
  }

  async getSeasonsStatus(slug: string, identity: RequestIdentity) {
    const context = await this.access.requireBoard(slug, identity, 'view');
    const status = await this.seasons.getStatus(context.view.seasonsFeedSlug);
    return {
      ...status,
      boardSlug: context.view.slug,
      streamSlug: context.view.seasonsStreamSlug,
      feedSlug: context.view.seasonsFeedSlug,
    };
  }

  async syncBoardToSeasons(slug: string, identity: RequestIdentity) {
    const context = await this.access.requireBoard(slug, identity, 'manage');
    const notes = await this.notes.listNotes(slug, {}, identity);
    let synced = 0;
    let failed = 0;
    for (const note of notes) {
      const result = await this.seasons.syncNote(context.view, note);
      if (result.synced && result.noteId) {
        synced += 1;
        await this.repo.recordSeasonsSync(note.id, result.noteId);
      } else {
        failed += 1;
      }
    }
    return { synced, failed, feedSlug: context.view.seasonsFeedSlug };
  }
}
