import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { BoardNoteView, BoardView, NoteStyle } from '@lemon/boards-sdk';
import { resolveIdentity } from '../common/request-context';
import { BoardsService } from '../boards/boards.service';
import { NotesService } from '../boards/notes.service';

function toCompatBoard(board: BoardView) {
  return {
    id: board.id,
    slug: board.slug,
    title: board.title,
    description: board.description,
    hashtags: board.hashtags,
    icon: board.boardMode === 'HORIZONTAL_TIMELINE' ? 'cloud' : board.boardMode === 'VERTICAL_TIMELINE' ? 'timeline' : 'dashboard',
    colorTheme: board.style.preset,
    vibeId: board.vibeId,
    boardKind: board.semanticKind === 'BOARD' ? 'PROJECT' : board.semanticKind,
    boardMode: board.boardMode === 'HORIZONTAL_TIMELINE' ? 'TIMELINE' : 'DIARY',
    unifiedBoardMode: board.boardMode,
    privacy: board.privacy,
    allowAgents: board.allowAgents,
    ownerProfileId: board.ownerProfileId,
    defaultActorId: board.defaultActorId,
    isArchived: board.isArchived,
    flowId: board.flowId,
    seasonsStreamSlug: board.seasonsStreamSlug,
    seasonsFeedSlug: board.seasonsFeedSlug,
    isDefault: board.isDefault,
    notesCount: board.notesCount,
    members: board.members,
    createdAt: board.createdAt,
    updatedAt: board.updatedAt,
  };
}

function toCompatNote(note: BoardNoteView, boardSlug?: string) {
  return {
    id: note.id,
    boardId: note.boardId,
    boardSlug: boardSlug ?? null,
    dateKey: note.dateKey,
    time: note.time,
    timeMinutes: note.timeMinutes,
    type: note.semanticType,
    visibility: 'PRIVATE',
    actorId: note.actorId,
    actorName: note.actorName,
    actorAvatar: note.actorAvatar,
    actorAccent: note.actorAccent,
    actorTitle: note.actorTitle,
    subActorId: note.subActorId,
    subActorName: note.subActorName,
    subActorAvatar: note.subActorAvatar,
    authorProfileId: note.authorProfileId,
    authorProfileName: note.authorProfileName,
    title: note.title,
    text: note.content,
    moodEmoji: note.moodEmoji || note.statusEmoji,
    tags: note.tags,
    mediaAttachments: note.media,
    isPinned: note.isPinned,
    isPinnedToCloud: note.isPinned,
    isPinnedToHero: note.isPinnedToHero,
    isFavorite: note.isFavorite,
    replyToNoteId: note.replyToNoteId,
    replyToAuthorName: note.replyToAuthorName,
    replyToTextSnippet: note.replyToTextSnippet,
    seasonsNoteId: note.seasonsNoteId,
    seasonsSynced: Boolean(note.seasonsNoteId),
    sharedWithGroup: note.sharedWithGroup,
    weather: note.weather,
    worldMoment: note.worldMoment,
    crossRefs: note.crossRefs,
    externalRef: note.externalRef,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

function mapSemanticTypeToStyle(type?: string): NoteStyle {
  if (type === 'action') return 'STICKY';
  if (type === 'proposal') return 'IDEA';
  return 'MESSAGE';
}

/**
 * Compatibility facade serving `/api/timelines/*` directly out of unified `lemon-boards`
 * storage so ecosystem consumers (`lemon-tasks`, `lemon-space`, `lemon-core`, MCP) continue
 * operating seamlessly without a separate TimeLines database.
 */
@ApiTags('timelines-compat')
@Controller('timelines')
export class TimelinesCompatController {
  constructor(
    private readonly boards: BoardsService,
    private readonly notes: NotesService,
  ) {}

  @Get('boards')
  @ApiOperation({ summary: 'TimeLines compatibility: list boards' })
  async getBoards(@Req() req: Request, @Query('includeArchived') includeArchived?: string) {
    const list = await this.boards.listBoards(resolveIdentity(req), includeArchived === 'true');
    return list.map(toCompatBoard);
  }

  @Post('boards')
  @ApiOperation({ summary: 'TimeLines compatibility: create board' })
  async createBoard(@Body() body: Record<string, any>, @Req() req: Request) {
    const created = await this.boards.createBoard(
      {
        title: String(body.title || ''),
        slug: body.slug ? String(body.slug) : undefined,
        description: body.description ? String(body.description) : undefined,
        boardMode: body.boardMode === 'DIARY' ? 'VERTICAL_TIMELINE' : body.boardMode === 'SIMPLE' ? 'SIMPLE' : 'HORIZONTAL_TIMELINE',
        semanticKind: body.boardKind,
        hashtags: Array.isArray(body.hashtags) ? body.hashtags : undefined,
        vibeId: body.vibeId ? String(body.vibeId) : undefined,
        privacy: body.privacy,
        allowAgents: body.allowAgents,
        defaultActorId: body.defaultActorId,
        seasonsStreamSlug: body.seasonsStreamSlug,
        seasonsFeedSlug: body.seasonsFeedSlug,
        seasonsEnabled: false,
      },
      resolveIdentity(req),
    );
    return toCompatBoard(created);
  }

  @Get('boards/:boardIdOrSlug')
  @ApiOperation({ summary: 'TimeLines compatibility: get board' })
  async getBoard(@Param('boardIdOrSlug') boardIdOrSlug: string, @Req() req: Request) {
    const board = await this.boards.getBoard(boardIdOrSlug, resolveIdentity(req));
    return toCompatBoard(board);
  }

  @Patch('boards/:boardIdOrSlug')
  @ApiOperation({ summary: 'TimeLines compatibility: update board' })
  async updateBoard(
    @Param('boardIdOrSlug') boardIdOrSlug: string,
    @Body() body: Record<string, any>,
    @Req() req: Request,
  ) {
    const updated = await this.boards.updateBoard(
      boardIdOrSlug,
      {
        title: body.title,
        description: body.description,
        hashtags: body.hashtags,
        vibeId: body.vibeId,
        privacy: body.privacy,
        allowAgents: body.allowAgents,
        defaultActorId: body.defaultActorId,
        isArchived: body.isArchived,
        boardMode: body.boardMode === 'DIARY' ? 'VERTICAL_TIMELINE' : body.boardMode === 'TIMELINE' ? 'HORIZONTAL_TIMELINE' : body.boardMode,
      },
      resolveIdentity(req),
    );
    return toCompatBoard(updated);
  }

  @Delete('boards/:boardIdOrSlug')
  @ApiOperation({ summary: 'TimeLines compatibility: archive board' })
  async deleteBoard(@Param('boardIdOrSlug') boardIdOrSlug: string, @Req() req: Request) {
    const updated = await this.boards.updateBoard(boardIdOrSlug, { isArchived: true }, resolveIdentity(req));
    return toCompatBoard(updated);
  }

  @Get('boards/:boardIdOrSlug/notes')
  @ApiOperation({ summary: 'TimeLines compatibility: list board notes' })
  async getBoardNotes(
    @Param('boardIdOrSlug') boardIdOrSlug: string,
    @Query('dateKey') dateKey: string | undefined,
    @Query('fromDate') fromDate: string | undefined,
    @Query('toDate') toDate: string | undefined,
    @Query('actorId') actorId: string | undefined,
    @Query('search') search: string | undefined,
    @Query('tag') tag: string | undefined,
    @Query('limit') limit: string | undefined,
    @Query('offset') offset: string | undefined,
    @Query('order') order: 'latest' | 'chronological' | undefined,
    @Req() req: Request,
  ) {
    const identity = resolveIdentity(req);
    const board = await this.boards.getBoard(boardIdOrSlug, identity);
    let list = await this.notes.listNotes(
      boardIdOrSlug,
      { dateKey, fromDate, toDate, actorId, search, tag },
      identity,
    );
    list = [...list].sort((a, b) => {
      const cmp = a.dateKey.localeCompare(b.dateKey) || a.timeMinutes - b.timeMinutes || a.createdAt.localeCompare(b.createdAt);
      return order === 'chronological' ? cmp : -cmp;
    });
    const start = Math.max(0, Number(offset || 0));
    const max = Math.min(200, Math.max(1, Number(limit || 200)));
    return list.slice(start, start + max).map((note) => toCompatNote(note, board.slug));
  }

  @Get('notes/:noteId')
  @ApiOperation({ summary: 'TimeLines compatibility: get single note' })
  async getNote(@Param('noteId') noteId: string, @Req() req: Request) {
    const note = await this.notes.getNote(noteId, resolveIdentity(req));
    return toCompatNote(note);
  }

  @Post('notes')
  @ApiOperation({ summary: 'TimeLines compatibility: create note' })
  async createNote(@Body() body: Record<string, any>, @Req() req: Request) {
    const targetBoard = String(body.boardId || 'board-lemon-space');
    const created = await this.notes.createNote(
      targetBoard,
      {
        title: body.title ?? null,
        content: String(body.text ?? body.content ?? ''),
        style: mapSemanticTypeToStyle(body.type),
        semanticType: body.type,
        moodEmoji: body.moodEmoji ?? null,
        dateKey: body.dateKey ?? null,
        time: body.time ?? null,
        actorId: body.actorId ?? null,
        subActorId: body.subActorId ?? null,
        tags: Array.isArray(body.tags) ? body.tags : undefined,
        media: Array.isArray(body.mediaAttachments) ? body.mediaAttachments : undefined,
        replyToNoteId: body.replyToNoteId ?? null,
        weather: body.weather ?? null,
        worldMoment: body.worldMoment ?? null,
        isPinned: Boolean(body.isPinned),
        externalRef: body.externalRef ?? null,
      },
      resolveIdentity(req),
    );
    return toCompatNote(created);
  }

  @Patch('notes/:noteId')
  @ApiOperation({ summary: 'TimeLines compatibility: update note' })
  async updateNote(@Param('noteId') noteId: string, @Body() body: Record<string, any>, @Req() req: Request) {
    const updated = await this.notes.updateNote(
      noteId,
      {
        title: body.title,
        content: body.text ?? body.content,
        semanticType: body.type,
        moodEmoji: body.moodEmoji,
        tags: body.tags,
        weather: body.weather,
        worldMoment: body.worldMoment,
      },
      resolveIdentity(req),
    );
    return toCompatNote(updated);
  }

  @Patch('notes/:noteId/pin')
  @ApiOperation({ summary: 'TimeLines compatibility: pin/unpin note' })
  async pinNote(@Param('noteId') noteId: string, @Body() body: { isPinned?: boolean }, @Req() req: Request) {
    const updated = await this.notes.setPinned(noteId, body?.isPinned, resolveIdentity(req));
    return toCompatNote(updated);
  }

  @Delete('notes/:noteId')
  @ApiOperation({ summary: 'TimeLines compatibility: delete note' })
  deleteNote(@Param('noteId') noteId: string, @Req() req: Request) {
    return this.notes.deleteNote(noteId, resolveIdentity(req));
  }

  @Post('notes/:noteId/restore')
  @ApiOperation({ summary: 'TimeLines compatibility: restore soft-deleted note' })
  async restoreNote(@Param('noteId') noteId: string, @Req() req: Request) {
    const restored = await this.notes.restoreNote(noteId, resolveIdentity(req));
    return toCompatNote(restored);
  }

  @Post('cross-links')
  @ApiOperation({ summary: 'TimeLines compatibility: create cross-link' })
  createCrossLink(
    @Body() body: { sourceNoteId: string; targetNoteId: string; relationType?: string; relationLabel?: string },
    @Req() req: Request,
  ) {
    return this.notes.createCrossLink(body, resolveIdentity(req));
  }

  @Post('agent/summary')
  @ApiOperation({ summary: 'TimeLines compatibility: post agent summary' })
  async postAgentSummary(@Body() body: Record<string, any>, @Req() req: Request) {
    const res = await this.notes.postAgentSummary(
      {
        boardId: String(body.boardId),
        title: body.title,
        text: String(body.text || ''),
        actorId: body.actorId,
        tags: Array.isArray(body.tags) ? body.tags : undefined,
        anchorBoardId: body.anchorBoardId,
        anchorLabel: body.anchorLabel,
      },
      resolveIdentity(req),
    );
    return {
      note: toCompatNote(res.note),
      anchorNote: res.anchorNote ? toCompatNote(res.anchorNote) : null,
    };
  }
}
