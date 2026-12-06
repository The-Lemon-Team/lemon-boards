import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { resolveIdentity } from '../common/request-context';
import { NotesService } from './notes.service';
import { MoveNoteDto, PinNoteDto, FavoriteNoteDto, ToggleTodoDto, UpdateNoteDto, HiddenNoteDto } from './boards.dto';

@ApiTags('notes')
@Controller('notes')
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get a single note' })
  get(@Param('id') id: string, @Req() req: Request) {
    return this.notes.getNote(id, resolveIdentity(req));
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
}
