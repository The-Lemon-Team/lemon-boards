import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { resolveIdentity } from '../common/request-context';
import { CreateBoardFolderDto, UpdateBoardFolderDto } from './boards.dto';
import { BoardsService } from './boards.service';

@ApiTags('board-folders')
@Controller('board-folders')
export class BoardFoldersController {
  constructor(private readonly boards: BoardsService) {}

  @Get()
  @ApiOperation({ summary: 'List board folders with visible board counts' })
  list(@Req() req: Request) {
    return this.boards.listFolders(resolveIdentity(req));
  }

  @Post()
  @ApiOperation({ summary: 'Create a board folder for organizing boards by topic' })
  create(@Body() dto: CreateBoardFolderDto, @Req() req: Request) {
    return this.boards.createFolder(dto, resolveIdentity(req));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update folder name, icon, color or sort order' })
  update(@Param('id') id: string, @Body() dto: UpdateBoardFolderDto, @Req() req: Request) {
    return this.boards.updateFolder(id, dto, resolveIdentity(req));
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a board folder (boards inside become uncategorized)' })
  remove(@Param('id') id: string, @Req() req: Request) {
    return this.boards.deleteFolder(id, resolveIdentity(req));
  }
}
