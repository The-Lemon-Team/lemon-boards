import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { BoardNoteSort, NoteLikeCadence } from '@lemon/boards-sdk';
import { resolveIdentity } from '../common/request-context';
import { NotesCommentsService } from './notes-comments.service';
import { NotesLikesService } from './notes-likes.service';
import { NotesService } from './notes.service';
import {
  CreateNoteCommentDto,
  CreateNoteLikeDto,
  FavoriteNoteDto,
  HiddenNoteDto,
  MoveNoteDto,
  PinNoteDto,
  ToggleCommentReactionDto,
  ToggleTodoDto,
  TransferNoteDto,
  UpdateNoteCommentDto,
  UpdateNoteDto,
} from './boards.dto';

const TOP_SORTS = new Set<BoardNoteSort>(['likes', 'likes_recent', 'liked_days', 'persistent']);
const LIKE_CADENCES = new Set<NoteLikeCadence>(['once', 'daily', 'weekly', 'persistent', 'recurring']);

@ApiTags('notes')
@Controller('notes')
export class NotesController {
  constructor(
    private readonly notes: NotesService,
    private readonly likes: NotesLikesService,
    private readonly comments: NotesCommentsService,
  ) {}

  @Get('top-liked')
  @ApiOperation({ summary: 'Get most liked notes across all boards visible to the caller' })
  topLiked(
    @Query('minLikes') minLikes: string | undefined,
    @Query('cadence') cadence: string | undefined,
    @Query('actorId') actorId: string | undefined,
    @Query('fromDate') fromDate: string | undefined,
    @Query('toDate') toDate: string | undefined,
    @Query('reactionEmoji') reactionEmoji: string | undefined,
    @Query('search') search: string | undefined,
    @Query('sort') sort: string | undefined,
    @Query('limit') limit: string | undefined,
    @Req() req: Request,
  ) {
    const parsedMin = minLikes ? Number(minLikes) : undefined;
    const parsedLimit = limit ? Number(limit) : undefined;
    return this.likes.listGlobalTopLiked(
      {
        minLikes: Number.isFinite(parsedMin) && Number(parsedMin) > 0 ? parsedMin : 1,
        likeCadence: LIKE_CADENCES.has(cadence as NoteLikeCadence) ? (cadence as NoteLikeCadence) : undefined,
        likedByActorId: actorId?.trim() || undefined,
        likedFromDate: fromDate?.trim() || undefined,
        likedToDate: toDate?.trim() || undefined,
        reactionEmoji: reactionEmoji?.trim() || undefined,
        search: search?.trim() || undefined,
        sort: TOP_SORTS.has(sort as BoardNoteSort) ? (sort as BoardNoteSort) : 'likes',
        limit: Number.isFinite(parsedLimit) && Number(parsedLimit) > 0 ? parsedLimit : 50,
      },
      resolveIdentity(req),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single note' })
  get(@Param('id') id: string, @Req() req: Request) {
    return this.notes.getNote(id, resolveIdentity(req));
  }

  @Get(':id/likes')
  @ApiOperation({ summary: 'Get full like history and actor/day cadence breakdown for a note' })
  getLikes(@Param('id') id: string, @Req() req: Request) {
    return this.likes.getNoteLikes(id, resolveIdentity(req));
  }

  @Post(':id/likes')
  @ApiOperation({ summary: 'Add a character-attributed like event with optional comment (noteText)' })
  addLike(@Param('id') id: string, @Body() dto: CreateNoteLikeDto, @Req() req: Request) {
    return this.likes.addLike(id, dto, resolveIdentity(req));
  }

  @Delete(':id/likes/:likeId')
  @ApiOperation({ summary: 'Delete/revoke a specific like event from Like History and recompute stats' })
  removeLike(@Param('id') id: string, @Param('likeId') likeId: string, @Req() req: Request) {
    return this.likes.removeLike(id, likeId, resolveIdentity(req));
  }

  @Get(':id/comments')
  @ApiOperation({ summary: 'List native comments and emotion summary for a note' })
  getComments(@Param('id') id: string, @Req() req: Request) {
    return this.comments.listComments(id, resolveIdentity(req));
  }

  @Post(':id/comments')
  @ApiOperation({ summary: 'Add a native comment with optional emotion emoji and 1-level reply support' })
  addComment(@Param('id') id: string, @Body() dto: CreateNoteCommentDto, @Req() req: Request) {
    return this.comments.addComment(id, dto, resolveIdentity(req));
  }

  @Patch(':id/comments/:commentId')
  @ApiOperation({ summary: 'Edit a comment text, emotion emoji, or author character' })
  updateComment(
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @Body() dto: UpdateNoteCommentDto,
    @Req() req: Request,
  ) {
    return this.comments.updateComment(id, commentId, dto, resolveIdentity(req));
  }

  @Delete(':id/comments/:commentId')
  @ApiOperation({ summary: 'Soft-delete a comment (and its direct replies)' })
  deleteComment(
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @Req() req: Request,
  ) {
    return this.comments.deleteComment(id, commentId, resolveIdentity(req));
  }

  @Get(':id/comments/:commentId/reactions')
  @ApiOperation({ summary: 'List all emoji reactions and actor breakdown for a comment' })
  listCommentReactions(
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @Req() req: Request,
  ) {
    return this.comments.listReactions(id, commentId, resolveIdentity(req));
  }

  @Post(':id/comments/:commentId/reactions')
  @ApiOperation({ summary: 'Add or toggle an emoji reaction on a comment from any character' })
  reactToComment(
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @Body() dto: ToggleCommentReactionDto,
    @Req() req: Request,
  ) {
    return this.comments.toggleReaction(id, commentId, dto, resolveIdentity(req));
  }

  @Delete(':id/comments/:commentId/reactions/:reactionId')
  @ApiOperation({ summary: 'Remove a single emoji reaction event from a comment' })
  removeCommentReaction(
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @Param('reactionId') reactionId: string,
    @Req() req: Request,
  ) {
    return this.comments.removeReaction(id, commentId, reactionId, resolveIdentity(req));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Patch content, style, tags, media, todo list, link, actor or pin state' })
  update(@Param('id') id: string, @Body() dto: UpdateNoteDto, @Req() req: Request) {
    return this.notes.updateNote(id, dto, resolveIdentity(req));
  }

  @Patch(':id/position')
  @ApiOperation({ summary: 'Lightweight drag & drop endpoint: clamps and optionally brings to front' })
  move(@Param('id') id: string, @Body() dto: MoveNoteDto, @Req() req: Request) {
    return this.notes.moveNote(id, dto, resolveIdentity(req));
  }

  @Patch(':id/pin')
  @ApiOperation({ summary: 'Pin/unpin a note (first-class flag, not the decorative pin stem)' })
  pin(@Param('id') id: string, @Body() dto: PinNoteDto, @Req() req: Request) {
    return this.notes.setPinned(id, dto.pinned, resolveIdentity(req));
  }

  @Patch(':id/favorite')
  @ApiOperation({ summary: 'Mark/unmark a note as favorite' })
  favorite(@Param('id') id: string, @Body() dto: FavoriteNoteDto, @Req() req: Request) {
    return this.notes.setFavorite(id, dto.favorite, resolveIdentity(req));
  }

  @Patch(':id/todo/:todoId')
  @ApiOperation({ summary: 'Toggle a todo item and recompute note progress' })
  toggleTodo(
    @Param('id') id: string,
    @Param('todoId') todoId: string,
    @Body() dto: ToggleTodoDto,
    @Req() req: Request,
  ) {
    return this.notes.toggleTodo(id, todoId, dto.completed, resolveIdentity(req));
  }

  @Patch(':id/hidden')
  @ApiOperation({ summary: 'Hide or restore a mirrored TimeLine entry without touching the source' })
  setHidden(@Param('id') id: string, @Body() dto: HiddenNoteDto, @Req() req: Request) {
    return this.notes.setHidden(id, dto.hidden ?? true, resolveIdentity(req));
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft-delete a note (supports ?permanent=true) and remove its Seasons/TimeLines projection' })
  remove(@Param('id') id: string, @Query('permanent') permanent: string | undefined, @Req() req: Request) {
    return this.notes.deleteNote(id, resolveIdentity(req), {
      permanent: permanent === 'true' || permanent === '1',
    });
  }

  @Post(':id/restore')
  @ApiOperation({ summary: 'Restore a soft-deleted note (undo delete)' })
  restore(@Param('id') id: string, @Req() req: Request) {
    return this.notes.restoreNote(id, resolveIdentity(req));
  }

  @Post(':id/transfer')
  @ApiOperation({ summary: 'Move or copy a note to another board or Simple Board with optional parent cross-link' })
  transfer(@Param('id') id: string, @Body() dto: TransferNoteDto, @Req() req: Request) {
    return this.notes.transferNote(id, dto, resolveIdentity(req));
  }
}
