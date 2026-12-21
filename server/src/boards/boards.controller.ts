import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  BoardNoteFilters,
  BoardNoteSort,
  CreateBoardInput,
  NoteLikeCadence,
  NoteStyle,
  RequestIdentity,
  UpdateBoardInput,
  WorkstationUser,
} from '@lemon/boards-sdk';
import { resolveIdentity } from '../common/request-context';
import { BoardsService } from './boards.service';
import { NotesLikesService } from './notes-likes.service';
import { NotesService } from './notes.service';
import {
  AgentSummaryDto,
  AssignBoardFolderDto,
  BoardMemberDto,
  CreateBoardAttachmentDto,
  CreateBoardDto,
  CreateBoardFromTimelinesDto,
  CreateCrossLinkDto,
  CreateNoteDto,
  FavoriteBoardDto,
  UpdateBoardAttachmentDto,
  UpdateBoardDto,
} from './boards.dto';

@ApiTags('boards')
@Controller('boards')
export class BoardsController {
  constructor(
    private readonly boards: BoardsService,
    private readonly notes: NotesService,
    private readonly likes: NotesLikesService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List boards visible to the current profile (membership + privacy aware)' })
  list(
    @Req() req: Request,
    @Query('includeArchived') includeArchived?: string,
    @Query('favorite') favorite?: string,
    @Query('folderId') folderId?: string,
  ) {
    return this.boards.listBoards(resolveIdentity(req), {
      includeArchived: includeArchived === 'true' || includeArchived === '1',
      favoriteOnly: favorite === 'true' || favorite === '1',
      folderId: folderId !== undefined ? folderId : undefined,
    });
  }

  @Post()
  @ApiOperation({ summary: 'Create a board with style, privacy and the AI-agent access flag' })
  create(@Body() dto: CreateBoardDto, @Req() req: Request) {
    return this.boards.createBoard(dto as unknown as CreateBoardInput, resolveIdentity(req));
  }

  @Post('from-timelines')
  @ApiOperation({ summary: 'Create a read-only TIMELINE board from a paste link and backfill its history' })
  createFromTimelines(@Body() dto: CreateBoardFromTimelinesDto, @Req() req: Request) {
    return this.boards.createBoardFromTimelines(dto, resolveIdentity(req));
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Get a board with members and counters' })
  get(@Param('slug') slug: string, @Req() req: Request) {
    return this.boards.getBoard(slug, resolveIdentity(req));
  }

  @Patch(':slug')
  @ApiOperation({ summary: 'Update board title, size, style, privacy, allowAgents or Seasons binding' })
  update(@Param('slug') slug: string, @Body() dto: UpdateBoardDto, @Req() req: Request) {
    return this.boards.updateBoard(slug, dto as unknown as UpdateBoardInput, resolveIdentity(req));
  }

  @Patch(':slug/favorite')
  @ApiOperation({ summary: 'Mark/unmark a board as favorite for the current profile' })
  favorite(@Param('slug') slug: string, @Body() dto: FavoriteBoardDto, @Req() req: Request) {
    return this.boards.setFavorite(slug, dto.favorite, resolveIdentity(req));
  }

  @Patch(':slug/folder')
  @ApiOperation({ summary: 'Assign or remove board folders (supports folderIds array or folderId)' })
  setFolder(@Param('slug') slug: string, @Body() dto: AssignBoardFolderDto, @Req() req: Request) {
    if (dto.folderIds !== undefined) {
      return this.boards.setFolder(slug, dto.folderIds, resolveIdentity(req));
    }
    return this.boards.setFolder(slug, dto.folderId ?? null, resolveIdentity(req));
  }

  @Delete(':slug')
  @ApiOperation({ summary: 'Archive a board (soft delete)' })
  archive(@Param('slug') slug: string, @Req() req: Request) {
    return this.boards.updateBoard(slug, { isArchived: true }, resolveIdentity(req));
  }

  @Post(':slug/members')
  @ApiOperation({ summary: 'Add or update a board member (private contour)' })
  addMember(@Param('slug') slug: string, @Body() dto: BoardMemberDto, @Req() req: Request) {
    return this.boards.addMember(slug, dto, resolveIdentity(req));
  }

  @Delete(':slug/members/:profileId')
  @ApiOperation({ summary: 'Remove a board member' })
  removeMember(@Param('slug') slug: string, @Param('profileId') profileId: string, @Req() req: Request) {
    return this.boards.removeMember(slug, profileId, resolveIdentity(req));
  }

  @Post(':slug/attachments')
  @ApiOperation({ summary: 'Pin an uploaded file, study material, image, audio or document directly to a board' })
  addAttachment(
    @Param('slug') slug: string,
    @Body() dto: CreateBoardAttachmentDto,
    @Req() req: Request,
  ) {
    return this.boards.addAttachment(slug, dto, resolveIdentity(req));
  }

  @Patch(':slug/attachments/:attachmentId')
  @ApiOperation({ summary: 'Update metadata or pinned state of a board file attachment' })
  updateAttachment(
    @Param('slug') slug: string,
    @Param('attachmentId') attachmentId: string,
    @Body() dto: UpdateBoardAttachmentDto,
    @Req() req: Request,
  ) {
    return this.boards.updateAttachment(slug, attachmentId, dto, resolveIdentity(req));
  }

  @Delete(':slug/attachments/:attachmentId')
  @ApiOperation({ summary: 'Remove a pinned file attachment from a board' })
  removeAttachment(
    @Param('slug') slug: string,
    @Param('attachmentId') attachmentId: string,
    @Req() req: Request,
  ) {
    return this.boards.removeAttachment(slug, attachmentId, resolveIdentity(req));
  }

  @Get(':slug/notes')
  @ApiOperation({ summary: 'List notes with filters and optional pagination (limit/offset/sort)' })
  async listNotes(
    @Param('slug') slug: string,
    @Query('tag') tag: string | undefined,
    @Query('actorId') actorId: string | undefined,
    @Query('style') style: string | undefined,
    @Query('pinned') pinned: string | undefined,
    @Query('favorite') favorite: string | undefined,
    @Query('dateKey') dateKey: string | undefined,
    @Query('fromDate') fromDate: string | undefined,
    @Query('toDate') toDate: string | undefined,
    @Query('search') search: string | undefined,
    @Query('workstationUser') workstationUser: string | undefined,
    @Query('includeHidden') includeHidden: string | undefined,
    @Query('simpleBoardId') simpleBoardId: string | undefined,
    @Query('minLikes') minLikes: string | undefined,
    @Query('likeCadence') likeCadence: string | undefined,
    @Query('likedByActorId') likedByActorId: string | undefined,
    @Query('likedFromDate') likedFromDate: string | undefined,
    @Query('likedToDate') likedToDate: string | undefined,
    @Query('reactionEmoji') reactionEmoji: string | undefined,
    @Query('limit') limit: string | undefined,
    @Query('offset') offset: string | undefined,
    @Query('sort') sort: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const parsedLimit = limit ? Number(limit) : undefined;
    const parsedOffset = offset ? Number(offset) : undefined;
    const parsedMinLikes = minLikes ? Number(minLikes) : undefined;
    const validSorts = new Set<BoardNoteSort>([
      'canvas',
      'recent',
      'chronological',
      'likes',
      'likes_recent',
      'liked_days',
      'persistent',
    ]);
    const validCadences = new Set<NoteLikeCadence>(['once', 'daily', 'weekly', 'persistent', 'recurring']);
    const resolvedSort = validSorts.has(sort as BoardNoteSort) ? (sort as BoardNoteSort) : undefined;
    const filters: BoardNoteFilters = {
      tag,
      actorId,
      style: style as NoteStyle | undefined,
      pinnedOnly: pinned === 'true' || pinned === '1',
      favoriteOnly: favorite === 'true' || favorite === '1',
      dateKey,
      fromDate,
      toDate,
      search,
      workstationUser: workstationUser as WorkstationUser | undefined,
      simpleBoardId: simpleBoardId?.trim() || undefined,
      minLikes: Number.isFinite(parsedMinLikes) && Number(parsedMinLikes) > 0 ? parsedMinLikes : undefined,
      likeCadence: validCadences.has(likeCadence as NoteLikeCadence) ? (likeCadence as NoteLikeCadence) : undefined,
      likedByActorId: likedByActorId?.trim() || undefined,
      likedFromDate: likedFromDate?.trim() || undefined,
      likedToDate: likedToDate?.trim() || undefined,
      reactionEmoji: reactionEmoji?.trim() || undefined,
      includeHidden: includeHidden === 'true' || includeHidden === '1',
      limit: Number.isFinite(parsedLimit) && Number(parsedLimit) > 0 ? parsedLimit : undefined,
      offset: Number.isFinite(parsedOffset) && Number(parsedOffset) >= 0 ? parsedOffset : undefined,
      sort: resolvedSort,
    };
    const rawIfNoneMatch = req.headers['if-none-match'];
    const ifNoneMatch = Array.isArray(rawIfNoneMatch) ? rawIfNoneMatch[0] : rawIfNoneMatch;
    const page = await this.notes.listNotesPageWithEtag(slug, filters, resolveIdentity(req), ifNoneMatch);
    res.setHeader('X-Total-Count', String(page.total));
    res.setHeader('X-Has-More', page.hasMore ? 'true' : 'false');
    if (page.etag) {
      res.setHeader('ETag', page.etag);
      res.setHeader('Cache-Control', 'no-cache');
    }
    if (page.notModified) {
      res.status(304);
      return;
    }
    return page.notes;
  }

  @Post('cross-links')
  @ApiOperation({ summary: 'Create a cross-link between two notes across boards' })
  createCrossLink(@Body() dto: CreateCrossLinkDto, @Req() req: Request) {
    return this.notes.createCrossLink(dto, resolveIdentity(req));
  }

  @Delete('cross-links/:id')
  @ApiOperation({ summary: 'Delete a cross-link' })
  deleteCrossLink(@Param('id') id: string, @Req() req: Request) {
    return this.notes.deleteCrossLink(id, resolveIdentity(req));
  }

  @Post('agent/summary')
  @ApiOperation({ summary: 'Post an AI agent summary note with optional cross-linked anchor' })
  postAgentSummary(@Body() dto: AgentSummaryDto, @Req() req: Request) {
    return this.notes.postAgentSummary(dto, resolveIdentity(req));
  }

  @Post(':slug/notes')
  @ApiOperation({ summary: 'Create a note at an (x, y) anchor; clamps into board bounds and syncs to Lemon Seasons' })
  createNote(@Param('slug') slug: string, @Body() dto: CreateNoteDto, @Req() req: Request) {
    return this.notes.createNote(slug, dto, resolveIdentity(req));
  }

  @Get(':slug/summary')
  @ApiOperation({ summary: 'Board summary: pinned, media and todo progress totals' })
  async summary(@Param('slug') slug: string, @Req() req: Request) {
    const identity: RequestIdentity = resolveIdentity(req);
    const notes = await this.notes.listNotes(slug, {}, identity);
    return this.notes.computeSummary(notes);
  }

  @Get(':slug/likes/analytics')
  @ApiOperation({ summary: 'Likes cadence analytics, top notes, and actor/day breakdown for a board or Simple Board' })
  likesAnalytics(
    @Param('slug') slug: string,
    @Query('simpleBoardId') simpleBoardId: string | undefined,
    @Query('actorId') actorId: string | undefined,
    @Query('fromDate') fromDate: string | undefined,
    @Query('toDate') toDate: string | undefined,
    @Query('cadence') cadence: string | undefined,
    @Query('reactionEmoji') reactionEmoji: string | undefined,
    @Query('sort') sort: string | undefined,
    @Query('limit') limit: string | undefined,
    @Req() req: Request,
  ) {
    const parsedLimit = limit ? Number(limit) : undefined;
    return this.likes.getBoardLikesAnalytics(
      slug,
      {
        simpleBoardId: simpleBoardId?.trim() || undefined,
        actorId: actorId?.trim() || undefined,
        fromDate: fromDate?.trim() || undefined,
        toDate: toDate?.trim() || undefined,
        cadence: cadence as NoteLikeCadence | undefined,
        reactionEmoji: reactionEmoji?.trim() || undefined,
        sort: sort as BoardNoteSort | undefined,
        limit: Number.isFinite(parsedLimit) && Number(parsedLimit) > 0 ? parsedLimit : 50,
      },
      resolveIdentity(req),
    );
  }

  @Get(':slug/seasons')
  @ApiOperation({ summary: 'Lemon Seasons binding status for the board feed' })
  seasonsStatus(@Param('slug') slug: string, @Req() req: Request) {
    return this.boards.getSeasonsStatus(slug, resolveIdentity(req));
  }

  @Post(':slug/seasons/sync')
  @ApiOperation({ summary: 'Push every board note into the bound Lemon Seasons feed' })
  syncSeasons(@Param('slug') slug: string, @Req() req: Request) {
    return this.boards.syncBoardToSeasons(slug, resolveIdentity(req));
  }

  @Post(':slug/timelines/sync')
  @ApiOperation({ summary: 'Pull the linked TimeLine into a TIMELINE board (backfill on first run)' })
  syncTimelines(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Query('full') full?: string,
  ) {
    return this.boards.syncTimelines(slug, resolveIdentity(req), {
      full: full === 'true' || full === '1',
    });
  }

  @Get(':slug/integrations')
  @ApiOperation({ summary: 'Board integration panel: Seasons feed and TimeLines board status/links' })
  integrations(@Param('slug') slug: string, @Req() req: Request) {
    return this.boards.getIntegrations(slug, resolveIdentity(req));
  }
}
