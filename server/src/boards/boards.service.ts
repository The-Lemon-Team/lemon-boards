import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  BoardAttachmentItem,
  BoardFolderView,
  BoardListFilters,
  BoardMemberView,
  BoardStyleConfig,
  BoardView,
  CreateBoardAttachmentInput,
  CreateBoardFolderInput,
  CreateBoardFromTimelinesInput,
  CreateBoardInput,
  RequestIdentity,
  TimelinesSyncReport,
  UpdateBoardAttachmentInput,
  UpdateBoardFolderInput,
  UpdateBoardInput,
  clampBoardSize,
  mediaKindFromMime,
  normalizeBoardAttachments,
  normalizeBoardMode,
  normalizeBoardSemanticKind,
  normalizeBoardSlug,
  normalizeBoardStyle,
  normalizeDesktopConfig,
  normalizeFilterPresets,
  normalizeFolderColor,
  normalizeFolderIcon,
  normalizeFolderSlug,
  normalizePrivacy,
  normalizeSatellites,
  normalizeSimpleBoards,
  normalizeTags,
  normalizeTimelineAppearance,
  normalizeTowerElement,
  parseTimelinesBoardRef,
  seasonsFeedSlugForBoard,
  withSlugSuffix,
} from '@lemon/boards-sdk';
import { BoardMemberRow, mapBoardRow, mapFolderRow, mapMemberRow } from '../common/rows';
import { DatabaseService } from '../database/database.service';
import { SeasonsIntegrationService } from '../integrations/seasons-integration.service';
import { TimelinesImportService } from '../integrations/timelines-import.service';
import { TimelinesIntegrationService } from '../integrations/timelines-integration.service';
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
    private readonly timelines: TimelinesIntegrationService,
    private readonly timelinesImport: TimelinesImportService,
    private readonly notes: NotesService,
  ) {}

  async listBoards(
    identity: RequestIdentity,
    includeArchivedOrFilters: boolean | BoardListFilters = false,
  ): Promise<BoardView[]> {
    this.db.ensureAvailable();
    const opts: BoardListFilters =
      typeof includeArchivedOrFilters === 'boolean'
        ? { includeArchived: includeArchivedOrFilters }
        : includeArchivedOrFilters;
    const rows = await this.repo.listBoards(identity.profileId);
    const members = await this.repo.loadMembers();
    const byBoard = new Map<string, BoardMemberRow[]>();
    for (const member of members) {
      const list = byBoard.get(member.board_id) ?? [];
      list.push(member);
      byBoard.set(member.board_id, list);
    }
    return rows
      .filter((row) => opts.includeArchived || !row.is_archived)
      .filter((row) => !opts.favoriteOnly || Boolean(row.is_favorite))
      .filter((row) => {
        if (opts.folderId === undefined) return true;
        const ids = Array.isArray(row.folder_ids) && row.folder_ids.length
          ? row.folder_ids
          : row.folder_id
            ? [row.folder_id]
            : [];
        if (opts.folderId === null || opts.folderId === 'none' || opts.folderId === '__none__') {
          return ids.length === 0;
        }
        return ids.includes(opts.folderId);
      })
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

    const folderIds =
      dto.folderIds !== undefined
        ? await this.resolveFolderIds(dto.folderIds)
        : dto.folderId !== undefined
          ? await this.resolveFolderIds(dto.folderId ? [dto.folderId] : [])
          : [];
    const folderId = folderIds[0] ?? null;

    await this.repo.createBoard({
      id: boardId,
      slug,
      title,
      description: dto.description?.trim() || null,
      folder_id: folderId,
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
      seasons_enabled: dto.seasonsEnabled === true,
      board_kind: 'CANVAS',
      board_mode: normalizeBoardMode(dto.boardMode),
      semantic_kind: normalizeBoardSemanticKind(dto.semanticKind),
      hashtags: normalizeTags(dto.hashtags ?? []),
      vibe_id: dto.vibeId?.trim() || 'CHRONO_DAYFLOW',
      timeline_appearance: normalizeTimelineAppearance(dto.timelineAppearance),
      filter_presets: normalizeFilterPresets(dto.filterPresets),
      desktop_config: normalizeDesktopConfig(dto.desktopConfig, size.width, size.height),
      simple_boards: normalizeSimpleBoards(dto.simpleBoards, size.width, size.height),
      satellites:
        dto.satellites !== undefined ? normalizeSatellites(dto.satellites, size.width, size.height) : null,
      attachments: normalizeBoardAttachments(dto.attachments),
      flow_id: dto.flowId?.trim() || null,
      timelines_enabled: Boolean(dto.timelinesEnabled),
      timelines_board_id: dto.timelinesBoardId?.trim() || null,
      timelines_board_slug: dto.timelinesBoardSlug?.trim() || null,
      timelines_board_url: dto.timelinesBoardUrl?.trim() || null,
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

    if (folderIds.length > 0) {
      await this.repo.setBoardFolders(boardId, folderIds);
    }

    if (dto.isFavorite) {
      await this.repo.setBoardFavorite(boardId, identity.profileId, true);
    }

    const row = await this.repo.findBoardById(boardId, identity.profileId);
    if (!row) throw new NotFoundException('Созданная доска не найдена');
    const members = await this.repo.loadMembers(boardId);
    const view = await this.ensureTimelinesLink(mapBoardRow(row, members), identity.profileId);
    if (this.seasons.enabled && view.seasonsEnabled) void this.seasons.ensureBoardFeed(view).catch(() => undefined);
    return view;
  }

  /**
   * Creates a read-only diary board from a pasted TimeLine link and backfills its history.
   * The board inherits privacy and the agent flag from the source, so a private TimeLine can
   * never leak into a public board.
   */
  async createBoardFromTimelines(
    dto: CreateBoardFromTimelinesInput,
    identity: RequestIdentity,
  ): Promise<{ board: BoardView; report: TimelinesSyncReport }> {
    this.db.ensureAvailable();
    const ref = parseTimelinesBoardRef(dto.link);
    if (!ref) throw new BadRequestException('Не удалось разобрать ссылку на TimeLine');

    const resolved = await this.timelines.resolveSourceBoard(ref, identity);
    if (!resolved.board) {
      throw new BadRequestException(resolved.error || 'TimeLine недоступен');
    }
    const source = resolved.board;

    const title = dto.title?.trim() || source.title;
    const baseSlug = normalizeBoardSlug(`tl-${source.slug}`);
    let slug = baseSlug;
    for (let index = 2; await this.repo.slugExists(slug); index += 1) {
      slug = withSlugSuffix(baseSlug, index);
    }

    const now = new Date().toISOString();
    const boardId = `board-${randomUUID()}`;
    await this.repo.createBoard({
      id: boardId,
      slug,
      title,
      description: source.description || `Дневник TimeLine «${source.title}»`,
      width: 1440,
      height: 900,
      style: normalizeBoardStyle({ preset: 'pastel-day' }),
      privacy: source.privacy,
      allow_agents: source.allowAgents,
      owner_profile_id: identity.profileId,
      owner_profile_name: identity.profileName,
      seasons_stream_slug: 'lemon-boards',
      seasons_feed_slug: seasonsFeedSlugForBoard(slug),
      seasons_enabled: false,
      board_kind: 'TIMELINE',
      board_mode: 'VERTICAL_TIMELINE',
      semantic_kind: 'DIARY',
      timelines_enabled: false,
      timelines_board_id: source.id,
      timelines_board_slug: source.slug,
      timelines_board_url: source.url || null,
      timelines_link: dto.link.trim(),
      is_archived: false,
      is_default: false,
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

    const row = await this.repo.findBoardById(boardId, identity.profileId);
    if (!row) throw new NotFoundException('Созданная доска не найдена');
    const members = await this.repo.loadMembers(boardId);
    const board = mapBoardRow(row, members);
    const report = await this.timelinesImport.sync(board, identity);
    const refreshed = await this.repo.findBoardById(boardId, identity.profileId);
    return {
      board: refreshed ? mapBoardRow(refreshed, await this.repo.loadMembers(boardId)) : board,
      report,
    };
  }

  /** Pull the linked TimeLine into a `TIMELINE` board. Best-effort: errors land in the report. */
  async syncTimelines(
    slug: string,
    identity: RequestIdentity,
    options: { full?: boolean } = {},
  ): Promise<{ board: BoardView; report: TimelinesSyncReport }> {
    const context = await this.access.requireBoard(slug, identity, 'manage');
    if (context.view.boardKind !== 'TIMELINE' || !context.view.timelinesBoardSlug) {
      throw new BadRequestException('Доска не привязана к TimeLine');
    }

    const resolved = await this.timelines.resolveSourceBoard(context.view.timelinesBoardSlug, identity);
    if (!resolved.board) {
      const error = resolved.error || 'TimeLine недоступен';
      const report: TimelinesSyncReport = {
        boardSlug: context.view.slug,
        sourceBoardSlug: context.view.timelinesBoardSlug,
        imported: 0,
        updated: 0,
        skipped: 0,
        synced: false,
        backfill: false,
        error,
      };
      await this.repo.updateBoard(context.view.id, { timelines_sync_error: error }, identity.profileId);
      const row = await this.repo.findBoardById(context.view.id, identity.profileId);
      const members = await this.repo.loadMembers(context.view.id);
      return { board: row ? mapBoardRow(row, members) : context.view, report };
    }
    if (context.view.privacy === 'PUBLIC' && resolved.board.privacy === 'PRIVATE') {
      throw new ForbiddenException('Приватный TimeLine нельзя синхронизировать в публичную доску');
    }

    const report = await this.timelinesImport.sync(
      options.full ? { ...context.view, timelinesBackfilledAt: null } : context.view,
      identity,
    );
    const row = await this.repo.findBoardById(context.view.id, identity.profileId);
    const members = await this.repo.loadMembers(context.view.id);
    return { board: row ? mapBoardRow(row, members) : context.view, report };
  }

  async updateBoard(slug: string, dto: UpdateBoardInput, identity: RequestIdentity): Promise<BoardView> {
    const context = await this.access.requireBoard(slug, identity, 'manage');
    const fields: Record<string, unknown> = {};

    if (dto.title !== undefined) fields.title = dto.title.trim();
    if (dto.description !== undefined) fields.description = dto.description?.trim() || null;
    if (dto.folderIds !== undefined) {
      const resolved = await this.resolveFolderIds(dto.folderIds);
      await this.repo.setBoardFolders(context.row.id, resolved);
      fields.folder_id = resolved[0] ?? null;
    } else if (dto.folderId !== undefined) {
      const resolved = await this.resolveFolderIds(dto.folderId ? [dto.folderId] : []);
      await this.repo.setBoardFolders(context.row.id, resolved);
      fields.folder_id = resolved[0] ?? null;
    }
    if (dto.boardMode !== undefined) fields.board_mode = normalizeBoardMode(dto.boardMode);
    if (dto.semanticKind !== undefined) fields.semantic_kind = normalizeBoardSemanticKind(dto.semanticKind);
    if (dto.hashtags !== undefined) fields.hashtags = normalizeTags(dto.hashtags);
    if (dto.vibeId !== undefined) fields.vibe_id = dto.vibeId?.trim() || 'CHRONO_DAYFLOW';
    if (dto.timelineAppearance !== undefined) {
      fields.timeline_appearance = normalizeTimelineAppearance({
        ...context.view.timelineAppearance,
        ...dto.timelineAppearance,
      });
    }
    if (dto.filterPresets !== undefined) {
      fields.filter_presets = normalizeFilterPresets(dto.filterPresets);
    }
    if (dto.desktopConfig !== undefined) {
      const targetWidth = Number(fields.width ?? context.view.width);
      const targetHeight = Number(fields.height ?? context.view.height);
      fields.desktop_config = normalizeDesktopConfig(
        { ...context.view.desktopConfig, ...dto.desktopConfig },
        targetWidth,
        targetHeight,
      );
    }
    if (dto.simpleBoards !== undefined) {
      const targetWidth = Number(fields.width ?? context.view.width);
      const targetHeight = Number(fields.height ?? context.view.height);
      fields.simple_boards = normalizeSimpleBoards(dto.simpleBoards, targetWidth, targetHeight);
    }
    if (dto.satellites !== undefined) {
      const targetWidth = Number(fields.width ?? context.view.width);
      const targetHeight = Number(fields.height ?? context.view.height);
      fields.satellites = normalizeSatellites(dto.satellites, targetWidth, targetHeight);
    }
    if (dto.attachments !== undefined) {
      fields.attachments = normalizeBoardAttachments(dto.attachments);
    }
    if (dto.flowId !== undefined) fields.flow_id = dto.flowId?.trim() || null;
    if (dto.width !== undefined || dto.height !== undefined) {
      const size = clampBoardSize(dto.width ?? context.view.width, dto.height ?? context.view.height);
      fields.width = size.width;
      fields.height = size.height;
    }
    if (dto.style) {
      const requested = dto.style as Partial<BoardStyleConfig>;
      // A new preset brings its own gradient / dark flag; partial tweaks merge with the current style.
      const mergedStyle: Partial<BoardStyleConfig> = requested.preset
        ? {
            posterUrl: context.view.style.posterUrl ?? null,
            icon: context.view.style.icon ?? null,
            logoUrl: context.view.style.logoUrl ?? null,
            ...requested,
          }
        : { ...context.view.style, ...requested };
      fields.style = normalizeBoardStyle(mergedStyle);
    }
    if (dto.privacy !== undefined) fields.privacy = normalizePrivacy(dto.privacy);
    if (dto.allowAgents !== undefined) fields.allow_agents = Boolean(dto.allowAgents);
    if (dto.defaultActorId !== undefined) fields.default_actor_id = dto.defaultActorId?.trim() || null;
    if (dto.towerElement !== undefined) fields.tower_element = normalizeTowerElement(dto.towerElement);
    if (dto.seasonsStreamSlug !== undefined) fields.seasons_stream_slug = dto.seasonsStreamSlug.trim() || 'lemon-boards';
    if (dto.seasonsFeedSlug !== undefined) fields.seasons_feed_slug = dto.seasonsFeedSlug.trim();
    if (dto.seasonsEnabled !== undefined) fields.seasons_enabled = Boolean(dto.seasonsEnabled);
    if (dto.timelinesEnabled !== undefined) fields.timelines_enabled = Boolean(dto.timelinesEnabled);
    if (dto.timelinesBoardId !== undefined) fields.timelines_board_id = dto.timelinesBoardId?.trim() || null;
    if (dto.timelinesBoardSlug !== undefined) fields.timelines_board_slug = dto.timelinesBoardSlug?.trim() || null;
    if (dto.timelinesBoardUrl !== undefined) fields.timelines_board_url = dto.timelinesBoardUrl?.trim() || null;
    if (dto.isArchived !== undefined) fields.is_archived = Boolean(dto.isArchived);
    if (dto.isDefault !== undefined) fields.is_default = Boolean(dto.isDefault);
    if (dto.isFavorite !== undefined) {
      await this.repo.setBoardFavorite(context.row.id, identity.profileId, Boolean(dto.isFavorite));
    }

    const updated = await this.repo.updateBoard(context.row.id, fields, identity.profileId);
    if (!updated) throw new NotFoundException('Доска не найдена');
    const members = await this.repo.loadMembers(context.row.id);
    const view = await this.ensureTimelinesLink(mapBoardRow(updated, members), identity.profileId);
    if (this.seasons.enabled && view.seasonsEnabled) void this.seasons.ensureBoardFeed(view).catch(() => undefined);
    return view;
  }

  async setFavorite(slug: string, favorite: boolean | undefined, identity: RequestIdentity): Promise<BoardView> {
    const context = await this.access.requireBoard(slug, identity, 'view');
    if (!identity.profileId) throw new ForbiddenException('Требуется профиль для добавления в избранное');
    const next = favorite ?? !context.view.isFavorite;
    await this.repo.setBoardFavorite(context.row.id, identity.profileId, next);
    const row = await this.repo.findBoardById(context.row.id, identity.profileId);
    if (!row) throw new NotFoundException('Доска не найдена');
    return mapBoardRow(row, context.members);
  }

  async setFolder(
    slug: string,
    folderIdOrIds: string | string[] | null | undefined,
    identity: RequestIdentity,
  ): Promise<BoardView> {
    const context = await this.access.requireBoard(slug, identity, 'post');
    const rawList = Array.isArray(folderIdOrIds)
      ? folderIdOrIds
      : folderIdOrIds
        ? [folderIdOrIds]
        : [];
    const resolved = await this.resolveFolderIds(rawList);
    await this.repo.setBoardFolders(context.row.id, resolved);
    const updated = await this.repo.findBoardById(context.row.id, identity.profileId);
    if (!updated) throw new NotFoundException('Доска не найдена');
    return mapBoardRow(updated, context.members);
  }

  /* ─────────────────────────── Board folders ─────────────────────────── */

  async listFolders(identity: RequestIdentity): Promise<BoardFolderView[]> {
    this.db.ensureAvailable();
    const [folders, visibleBoards] = await Promise.all([
      this.repo.listFolders(),
      this.listBoards(identity, { includeArchived: false }),
    ]);
    const visibleCounts = new Map<string, number>();
    for (const board of visibleBoards) {
      const ids = board.folderIds?.length ? board.folderIds : board.folderId ? [board.folderId] : [];
      for (const fid of ids) {
        visibleCounts.set(fid, (visibleCounts.get(fid) ?? 0) + 1);
      }
    }
    return folders.map((row) => ({
      ...mapFolderRow(row),
      boardsCount: visibleCounts.get(row.id) ?? 0,
    }));
  }

  async createFolder(dto: CreateBoardFolderInput, identity: RequestIdentity): Promise<BoardFolderView> {
    this.db.ensureAvailable();
    const name = dto.name?.trim();
    if (!name) throw new BadRequestException('Название папки обязательно');

    const baseSlug = dto.slug ? normalizeFolderSlug(dto.slug) : normalizeFolderSlug(name);
    let slug = baseSlug;
    for (let index = 2; await this.repo.folderSlugExists(slug); index += 1) {
      slug = withSlugSuffix(baseSlug, index);
    }

    const existing = await this.repo.listFolders();
    const sortOrder =
      typeof dto.sortOrder === 'number' && Number.isFinite(dto.sortOrder)
        ? Math.round(dto.sortOrder)
        : existing.length;

    const row = await this.repo.createFolder({
      id: `folder-${randomUUID()}`,
      slug,
      name: name.slice(0, 80),
      icon: normalizeFolderIcon(dto.icon),
      color: normalizeFolderColor(dto.color),
      sortOrder,
      ownerProfileId: identity.profileId ?? null,
    });
    return mapFolderRow(row);
  }

  async updateFolder(id: string, dto: UpdateBoardFolderInput, _identity: RequestIdentity): Promise<BoardFolderView> {
    this.db.ensureAvailable();
    const existing = (await this.repo.findFolderById(id)) ?? (await this.repo.findFolderBySlug(id));
    if (!existing) throw new NotFoundException(`Папка '${id}' не найдена`);

    const fields: { name?: string; icon?: string; color?: string; sort_order?: number } = {};
    if (dto.name !== undefined) {
      const clean = dto.name.trim();
      if (!clean) throw new BadRequestException('Название папки не может быть пустым');
      fields.name = clean.slice(0, 80);
    }
    if (dto.icon !== undefined) fields.icon = normalizeFolderIcon(dto.icon);
    if (dto.color !== undefined) fields.color = normalizeFolderColor(dto.color);
    if (dto.sortOrder !== undefined && Number.isFinite(dto.sortOrder)) {
      fields.sort_order = Math.round(dto.sortOrder);
    }

    const updated = await this.repo.updateFolder(existing.id, fields);
    if (!updated) throw new NotFoundException(`Папка '${id}' не найдена`);
    return mapFolderRow(updated);
  }

  async deleteFolder(id: string, _identity: RequestIdentity): Promise<{ deleted: boolean }> {
    this.db.ensureAvailable();
    const existing = (await this.repo.findFolderById(id)) ?? (await this.repo.findFolderBySlug(id));
    if (!existing) throw new NotFoundException(`Папка '${id}' не найдена`);
    return { deleted: await this.repo.deleteFolder(existing.id) };
  }

  private async resolveFolderId(raw: string | null | undefined): Promise<string | null> {
    const clean = typeof raw === 'string' ? raw.trim() : '';
    if (!clean || clean === 'none' || clean === '__none__') return null;
    const found = (await this.repo.findFolderById(clean)) ?? (await this.repo.findFolderBySlug(clean));
    if (!found) throw new BadRequestException(`Папка '${clean}' не найдена`);
    return found.id;
  }

  private async resolveFolderIds(rawList: string[]): Promise<string[]> {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const raw of rawList) {
      const id = await this.resolveFolderId(raw);
      if (id && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  }

  /** Creates/links a TimeLine board on demand and persists the refs on the board row. */
  private async ensureTimelinesLink(view: BoardView, profileId?: string | null): Promise<BoardView> {
    if (view.boardKind !== 'CANVAS' || !view.timelinesEnabled || view.timelinesBoardSlug) return view;
    const link = await this.timelines.ensureBoard(view);
    if (!link) return view;
    const updated = await this.repo.updateBoard(
      view.id,
      {
        timelines_board_id: link.boardId,
        timelines_board_slug: link.boardSlug,
        timelines_board_url: link.url || null,
      },
      profileId,
    );
    if (!updated) return view;
    const members = await this.repo.loadMembers(view.id);
    return mapBoardRow(updated, members);
  }

  async getIntegrations(slug: string, identity: RequestIdentity) {
    const context = await this.access.requireBoard(slug, identity, 'view');
    const [seasonsStatus, timelinesStatus] = await Promise.all([
      this.seasons.enabled && context.view.seasonsEnabled
        ? this.seasons.getStatus(context.view.seasonsFeedSlug)
        : Promise.resolve({
            connected: false,
            enabled: false,
            disabled: !this.seasons.enabled,
            deprecated: !this.seasons.enabled,
            baseUrl: this.seasons.baseUrl,
            webUrl: this.seasons.webUrl,
            streamSlug: context.view.seasonsStreamSlug,
            feedSlug: context.view.seasonsFeedSlug,
            lastSyncedAt: null as string | null,
            error: this.seasons.enabled ? 'Seasons integration is disabled for this board' : 'Seasons integration is deprecated and disabled',
          }),
      this.timelines.getStatus(context.view),
    ]);
    return {
      mode: context.view.integrationMode,
      seasons: {
        ...seasonsStatus,
        enabled: this.seasons.enabled && context.view.seasonsEnabled,
        feedSlug: context.view.seasonsFeedSlug,
      },
      timelines: {
        ...timelinesStatus,
        enabled: context.view.timelinesEnabled || context.view.boardKind === 'TIMELINE',
      },
    };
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

  async addAttachment(
    slug: string,
    dto: CreateBoardAttachmentInput,
    identity: RequestIdentity,
  ): Promise<BoardView> {
    const context = await this.access.requireBoard(slug, identity, 'post');
    const url = dto.url?.trim();
    if (!url) throw new BadRequestException('URL файла обязателен');
    const current = normalizeBoardAttachments(context.view.attachments);
    if (current.length >= 100) {
      throw new BadRequestException('Можно закрепить не более 100 файлов на одной доске');
    }
    const kind = dto.kind ?? mediaKindFromMime(dto.mimeType);
    const created: BoardAttachmentItem = {
      id: dto.id?.trim() || `att-${randomUUID().slice(0, 10)}`,
      mediaAssetId: dto.mediaAssetId?.trim() || null,
      url,
      thumbnailUrl: dto.thumbnailUrl?.trim() || null,
      filename: dto.filename?.trim() || 'attachment',
      mimeType: dto.mimeType?.trim() || null,
      sizeBytes: typeof dto.sizeBytes === 'number' && Number.isFinite(dto.sizeBytes) ? Math.round(dto.sizeBytes) : null,
      kind,
      title: dto.title?.trim() || null,
      description: dto.description?.trim() || null,
      category: dto.category?.trim() || null,
      pinned: Boolean(dto.pinned),
      addedByProfileId: identity.profileId,
      addedByProfileName: identity.profileName,
      createdAt: new Date().toISOString(),
    };
    const next = normalizeBoardAttachments([created, ...current]);
    await this.repo.updateBoard(context.row.id, { attachments: next });
    return this.getBoard(slug, identity);
  }

  async updateAttachment(
    slug: string,
    attachmentId: string,
    dto: UpdateBoardAttachmentInput,
    identity: RequestIdentity,
  ): Promise<BoardView> {
    const context = await this.access.requireBoard(slug, identity, 'post');
    const current = normalizeBoardAttachments(context.view.attachments);
    const found = current.some((item) => item.id === attachmentId);
    if (!found) throw new NotFoundException(`Файл '${attachmentId}' не найден на доске`);
    const next = current.map((item) =>
      item.id !== attachmentId
        ? item
        : {
            ...item,
            title: dto.title !== undefined ? dto.title?.trim() || null : item.title,
            description: dto.description !== undefined ? dto.description?.trim() || null : item.description,
            category: dto.category !== undefined ? dto.category?.trim() || null : item.category,
            pinned: dto.pinned !== undefined ? Boolean(dto.pinned) : item.pinned,
          },
    );
    await this.repo.updateBoard(context.row.id, { attachments: normalizeBoardAttachments(next) });
    return this.getBoard(slug, identity);
  }

  async removeAttachment(
    slug: string,
    attachmentId: string,
    identity: RequestIdentity,
  ): Promise<BoardView> {
    const context = await this.access.requireBoard(slug, identity, 'post');
    const current = normalizeBoardAttachments(context.view.attachments);
    const next = current.filter((item) => item.id !== attachmentId);
    if (next.length === current.length) {
      throw new NotFoundException(`Файл '${attachmentId}' не найден на доске`);
    }
    await this.repo.updateBoard(context.row.id, { attachments: next });
    return this.getBoard(slug, identity);
  }

  async getSeasonsStatus(slug: string, identity: RequestIdentity) {
    const context = await this.access.requireBoard(slug, identity, 'view');
    const status = await this.seasons.getStatus(context.view.seasonsFeedSlug);
    return {
      ...status,
      enabled: this.seasons.enabled && context.view.seasonsEnabled,
      boardSlug: context.view.slug,
      streamSlug: context.view.seasonsStreamSlug,
      feedSlug: context.view.seasonsFeedSlug,
    };
  }

  async syncBoardToSeasons(slug: string, identity: RequestIdentity) {
    const context = await this.access.requireBoard(slug, identity, 'manage');
    if (!this.seasons.enabled && !context.view.timelinesEnabled) {
      return {
        synced: 0,
        skipped: context.view.notesCount,
        failed: 0,
        errors: [],
        feedSlug: context.view.seasonsFeedSlug,
        disabled: true,
        deprecated: true,
      };
    }
    if (!context.view.seasonsEnabled && !context.view.timelinesEnabled) {
      return { synced: 0, failed: 0, feedSlug: context.view.seasonsFeedSlug, disabled: true };
    }
    const notes = await this.notes.listNotes(slug, {}, identity);
    let synced = 0;
    let failed = 0;

    // In pass-through mode TimeLines owns the Seasons projection; avoid duplicate notes.
    if (context.view.timelinesEnabled) {
      for (const note of notes) {
        const result = await this.timelines.syncNote(context.view, note);
        if (result.synced && result.noteId) {
          synced += 1;
          await this.repo.recordTimelinesSync(note.id, result.noteId);
        } else {
          failed += 1;
        }
      }
      if (synced > 0 || failed === 0) {
        return { synced, failed, feedSlug: context.view.seasonsFeedSlug, mode: context.view.integrationMode };
      }
      if (!this.seasons.enabled || !context.view.seasonsEnabled) {
        return { synced, failed, feedSlug: context.view.seasonsFeedSlug, mode: context.view.integrationMode };
      }
    }

    if (!this.seasons.enabled || !context.view.seasonsEnabled) {
      return { synced, failed, feedSlug: context.view.seasonsFeedSlug, mode: context.view.integrationMode, disabled: true, deprecated: !this.seasons.enabled };
    }

    for (const note of notes) {
      const result = await this.seasons.syncNote(context.view, note);
      if (result.synced && result.noteId) {
        synced += 1;
        await this.repo.recordSeasonsSync(note.id, result.noteId);
      } else {
        failed += 1;
      }
    }
    return { synced, failed, feedSlug: context.view.seasonsFeedSlug, mode: context.view.integrationMode };
  }
}
