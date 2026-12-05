import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import {
  BoardNoteFilters,
  CreateBoardInput,
  NoteStyle,
  RequestIdentity,
  UpdateBoardInput,
  WorkstationUser,
} from '@lemon/boards-sdk';
import { resolveIdentity } from '../common/request-context';
import { BoardsService } from './boards.service';
import { NotesService } from './notes.service';
import { BoardMemberDto, CreateBoardDto, CreateBoardFromTimelinesDto, CreateNoteDto, UpdateBoardDto } from './boards.dto';

@ApiTags('boards')
@Controller('boards')
export class BoardsController {
  constructor(
    private readonly boards: BoardsService,
    private readonly notes: NotesService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List boards visible to the current profile (membership + privacy aware)' })
  list(@Req() req: Request, @Query('includeArchived') includeArchived?: string) {
    return this.boards.listBoards(resolveIdentity(req), includeArchived === 'true' || includeArchived === '1');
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

  @Get(':slug/notes')
  @ApiOperation({ summary: 'List notes with tag/actor/style/pinned/search/workstation filters' })
  listNotes(
    @Param('slug') slug: string,
    @Query('tag') tag: string | undefined,
    @Query('actorId') actorId: string | undefined,
    @Query('style') style: string | undefined,
    @Query('pinned') pinned: string | undefined,
    @Query('search') search: string | undefined,
    @Query('workstationUser') workstationUser: string | undefined,
    @Query('includeHidden') includeHidden: string | undefined,
    @Req() req: Request,
  ) {
    const filters: BoardNoteFilters = {
      tag,
      actorId,
      style: style as NoteStyle | undefined,
      pinnedOnly: pinned === 'true' || pinned === '1',
      search,
      workstationUser: workstationUser as WorkstationUser | undefined,
      includeHidden: includeHidden === 'true' || includeHidden === '1',
    };
    return this.notes.listNotes(slug, filters, resolveIdentity(req));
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
