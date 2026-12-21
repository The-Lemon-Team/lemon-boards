import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { resolveIdentity } from '../common/request-context';
import {
  CreateQuestTemplateDto,
  CreateTaskFromQuestDto,
  IngestQuestMetricDto,
  LinkQuestToTaskDto,
  ToggleQuestRunDto,
  UpdateQuestStepRunDto,
  UpdateQuestTemplateDto,
} from './quests.dto';
import { QuestsTasksBridgeService } from './quests-tasks-bridge.service';
import { QuestsService } from './quests.service';

@ApiTags('quests')
@Controller()
export class QuestsController {
  constructor(
    private readonly quests: QuestsService,
    private readonly tasksBridge: QuestsTasksBridgeService,
  ) {}

  /* ────────────────────── Internal overlay & bridge ────────────────────── */

  @Get('quests/internal/by-entity')
  @ApiOperation({ summary: 'Internal lookup for <lemon-internal-quest-pill> by external entity ref' })
  resolveInternalByEntity(
    @Query('system') system: string,
    @Query('entityId') entityId: string,
    @Query('date') date: string | undefined,
    @Req() req: Request,
  ) {
    return this.quests.resolveInternalByEntity(system || '', entityId || '', date, resolveIdentity(req));
  }

  @Post('quests/internal/runs/:runId/steps/:stepId/confirm')
  @ApiOperation({ summary: 'Quick-confirm a quest checklist step from the internal overlay pill' })
  quickConfirmInternalStep(
    @Param('runId') runId: string,
    @Param('stepId') stepId: string,
    @Req() req: Request,
  ) {
    return this.quests.quickConfirmInternalStep(runId, stepId, resolveIdentity(req));
  }

  @Get('quests/tasks-bridge/boards')
  @ApiOperation({ summary: 'List lemon-tasks boards via best-effort bridge' })
  listTasksBoards() {
    return this.tasksBridge.listBoards();
  }

  @Get('quests/tasks-bridge/search')
  @ApiOperation({ summary: 'Search lemon-tasks tasks & todo items via best-effort bridge' })
  searchTasks(@Query('search') search?: string, @Query('boardId') boardId?: string) {
    return this.tasksBridge.searchTasks(search, boardId);
  }

  /* ─────────────────────────── Board quests API ────────────────────────── */

  @Get('boards/:slug/quests/day')
  @ApiOperation({ summary: 'Get all quests for a board on a given date (YYYY-MM-DD)' })
  getDay(
    @Param('slug') slug: string,
    @Query('date') date: string | undefined,
    @Query('checkTasks') checkTasks: string | undefined,
    @Req() req: Request,
  ) {
    return this.quests.getDayBundle(slug, resolveIdentity(req), date, {
      checkTasksHealth: checkTasks === 'true' || checkTasks === '1',
    });
  }

  @Get('boards/:slug/quests/templates')
  @ApiOperation({ summary: 'List active quest templates for a board' })
  listTemplates(@Param('slug') slug: string, @Req() req: Request) {
    return this.quests.listTemplates(slug, resolveIdentity(req));
  }

  @Post('boards/:slug/quests/templates')
  @ApiOperation({ summary: 'Create a quest template (ROUTINE, CHECKLIST, HABIT_TREND)' })
  createTemplate(
    @Param('slug') slug: string,
    @Body() dto: CreateQuestTemplateDto,
    @Req() req: Request,
  ) {
    return this.quests.createTemplate(slug, dto, resolveIdentity(req));
  }

  @Patch('boards/:slug/quests/templates/:id')
  @ApiOperation({ summary: 'Update a quest template' })
  updateTemplate(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() dto: UpdateQuestTemplateDto,
    @Req() req: Request,
  ) {
    return this.quests.updateTemplate(slug, id, dto, resolveIdentity(req));
  }

  @Delete('boards/:slug/quests/templates/:id')
  @ApiOperation({ summary: 'Delete a quest template' })
  deleteTemplate(@Param('slug') slug: string, @Param('id') id: string, @Req() req: Request) {
    return this.quests.deleteTemplate(slug, id, resolveIdentity(req));
  }

  @Post('boards/:slug/quests/preset/starter')
  @ApiOperation({ summary: 'Idempotently seed daily routines, Predictor 1..11 checklist, and coding/reading habits' })
  applyStarterPreset(
    @Param('slug') slug: string,
    @Query('date') date: string | undefined,
    @Req() req: Request,
  ) {
    return this.quests.applyStarterPreset(slug, resolveIdentity(req), date);
  }

  @Patch('boards/:slug/quests/runs/:templateId/toggle')
  @ApiOperation({ summary: 'Toggle or set status on a daily routine or habit run' })
  toggleDailyRun(
    @Param('slug') slug: string,
    @Param('templateId') templateId: string,
    @Body() dto: ToggleQuestRunDto,
    @Req() req: Request,
  ) {
    return this.quests.toggleDailyRun(slug, templateId, dto, resolveIdentity(req));
  }

  @Patch('boards/:slug/quests/runs/:runId/steps/:stepId')
  @ApiOperation({ summary: 'Update status/executionMode/artifactNote on a checklist step run' })
  updateStepRun(
    @Param('slug') slug: string,
    @Param('runId') runId: string,
    @Param('stepId') stepId: string,
    @Body() dto: UpdateQuestStepRunDto,
    @Req() req: Request,
  ) {
    return this.quests.updateStepRun(slug, runId, stepId, dto, resolveIdentity(req));
  }

  @Post('boards/:slug/quests/tasks/link')
  @ApiOperation({ summary: 'Soft-link a quest or checklist step to a lemon-tasks task or todoItem' })
  linkToTask(@Param('slug') slug: string, @Body() dto: LinkQuestToTaskDto, @Req() req: Request) {
    return this.quests.linkToTask(slug, dto, resolveIdentity(req));
  }

  @Post('boards/:slug/quests/tasks/create')
  @ApiOperation({ summary: 'Create a task or todoItem in lemon-tasks and soft-link it to the quest' })
  createAndLinkTask(
    @Param('slug') slug: string,
    @Body() dto: CreateTaskFromQuestDto,
    @Req() req: Request,
  ) {
    return this.quests.createAndLinkTask(slug, dto, resolveIdentity(req));
  }

  @Post('boards/:slug/quests/tasks/sync')
  @ApiOperation({ summary: 'Pull cached statuses for linked lemon-tasks items (best-effort)' })
  syncBoardTasks(
    @Param('slug') slug: string,
    @Query('date') date: string | undefined,
    @Req() req: Request,
  ) {
    return this.quests.syncBoardTasks(slug, resolveIdentity(req), date);
  }

  @Post('boards/:slug/quests/runs/:runId/publish-note')
  @ApiOperation({ summary: 'Optionally publish a quest daily summary card into board_notes' })
  publishRunToBoardNote(
    @Param('slug') slug: string,
    @Param('runId') runId: string,
    @Req() req: Request,
  ) {
    return this.quests.publishRunToBoardNote(slug, runId, resolveIdentity(req));
  }

  @Post('boards/:slug/quests/metrics/ingest')
  @ApiOperation({ summary: 'Ingest an external metric reading (future Mi Band / Predictor telemetry)' })
  ingestMetric(
    @Param('slug') slug: string,
    @Body() dto: IngestQuestMetricDto,
    @Req() req: Request,
  ) {
    return this.quests.ingestMetric(slug, dto, resolveIdentity(req));
  }
}
