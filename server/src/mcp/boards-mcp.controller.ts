import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { resolveIdentity } from '../common/request-context';
import { BOARDS_MCP_TOOLS, BoardsMcpExecutor } from './boards-mcp.executor';

@ApiTags('mcp')
@Controller('mcp')
export class BoardsMcpController {
  constructor(private readonly executor: BoardsMcpExecutor) {}

  @Get('tools')
  @ApiOperation({ summary: 'List Lemon Boards MCP tool contracts' })
  listTools() {
    return { tools: BOARDS_MCP_TOOLS };
  }

  @Post()
  @ApiOperation({ summary: 'JSON-RPC 2.0 MCP endpoint for Lemon Boards' })
  handleRpc(
    @Body() body: { id?: unknown; method: string; params?: Record<string, unknown> },
    @Req() req: Request,
  ) {
    return this.executor.handleJsonRpc(body, resolveIdentity(req, { isMcp: true }));
  }
}
