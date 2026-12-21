import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { ForbiddenException } from '@nestjs/common';
import { RequestIdentity } from '@lemon/boards-sdk';
import { ActorsService } from '../src/actors/actors.service';
import { BoardAccessService } from '../src/boards/board-access.service';
import { BoardsRepository } from '../src/boards/boards.repository';
import { BoardsService } from '../src/boards/boards.service';
import { NotesService } from '../src/boards/notes.service';
import { DatabaseService } from '../src/database/database.service';
import { SeasonsIntegrationService } from '../src/integrations/seasons-integration.service';
import { TimelinesImportService } from '../src/integrations/timelines-import.service';
import { TimelinesIntegrationService } from '../src/integrations/timelines-integration.service';
import { BoardsMcpExecutor } from '../src/mcp/boards-mcp.executor';
import { QuestsPredictorBridgeService } from '../src/quests/quests-predictor-bridge.service';
import { QuestsRepository } from '../src/quests/quests.repository';
import { QuestsService } from '../src/quests/quests.service';
import { QuestsTasksBridgeService } from '../src/quests/quests-tasks-bridge.service';

const OWNER: RequestIdentity = {
  profileId: 'test-quests-owner',
  profileName: 'Quest Owner',
  profileType: 'HUMAN',
  workstationUser: 'ПК-1',
  isMcp: false,
  isTokenAuth: false,
  isAdmin: false,
};

const MCP_AGENT: RequestIdentity = {
  profileId: 'a7e49c10-9100-4b22-a811-9000a6e17099',
  profileName: 'Quest Agent',
  profileType: 'AGENT',
  workstationUser: null,
  isMcp: true,
  isTokenAuth: true,
  isAdmin: false,
};

const SLUG = `test-quests-${Date.now()}`;
const BLOCKED_SLUG = `test-quests-noagents-${Date.now()}`;

let db: DatabaseService;
let repo: BoardsRepository;
let access: BoardAccessService;
let notes: NotesService;
let boards: BoardsService;
let quests: QuestsService;
let mcp: BoardsMcpExecutor;
let seasons: SeasonsIntegrationService;
const createdBoardIds: string[] = [];

before(async () => {
  process.env.DATABASE_URL =
    process.env.BOARDS_TEST_DATABASE_URL ||
    process.env.DATABASE_URL ||
    'postgresql://lemon:lemon_dev_password@192.168.1.100:5446/lemon_boards_db';
  // Force offline bridges so resilience is tested deterministically
  process.env.LEMON_SEASONS_URL = 'http://127.0.0.1:9';
  process.env.LEMON_TIMELINES_URL = 'http://127.0.0.1:9';
  process.env.LEMON_TASKS_API_URL = 'http://127.0.0.1:9/api';
  process.env.LEMON_PREDICTOR_API_URL = 'http://127.0.0.1:9/api';

  db = new DatabaseService();
  await db.onModuleInit();
  assert.equal(db.isAvailable, true, 'PostgreSQL must be reachable for quests tests');

  repo = new BoardsRepository(db);
  access = new BoardAccessService(db, repo);
  const actors = new ActorsService();
  seasons = new SeasonsIntegrationService();
  const timelines = new TimelinesIntegrationService();
  const timelinesImport = new TimelinesImportService(repo, timelines);
  notes = new NotesService(db, repo, access, actors, seasons, timelines);
  boards = new BoardsService(db, repo, access, seasons, timelines, timelinesImport, notes);

  const questsRepo = new QuestsRepository(db);
  const tasksBridge = new QuestsTasksBridgeService();
  const predictorBridge = new QuestsPredictorBridgeService();
  quests = new QuestsService(questsRepo, access, notes, tasksBridge, predictorBridge);
  mcp = new BoardsMcpExecutor(boards, notes, actors, undefined, undefined, quests);
});

after(async () => {
  if (db?.isAvailable && createdBoardIds.length > 0) {
    await db.query('DELETE FROM boards WHERE id = ANY($1)', [createdBoardIds]);
  }
  seasons?.onModuleDestroy();
  await db?.onModuleDestroy();
});

test('quests: starter preset idempotency, day bundle, routines, Predictor 1..11, habits, internal lookup, publish-note, and MCP guardrails', async () => {
  const board = await boards.createBoard(
    {
      title: 'Daily Quests Test',
      slug: SLUG,
      boardMode: 'QUESTS',
      privacy: 'PUBLIC',
      allowAgents: true,
    },
    OWNER,
  );
  createdBoardIds.push(board.id);
  assert.equal(board.boardMode, 'QUESTS');

  // 1. Starter preset is idempotent and falls back to 11 canonical Predictor topics when offline
  const firstSeed = await quests.applyStarterPreset(SLUG, OWNER, '2026-12-20');
  assert.equal(firstSeed.createdCount, 9); // 6 routines + 1 checklist + 2 habits
  assert.equal(firstSeed.bundle.routines.length, 6);
  assert.equal(firstSeed.bundle.checklists.length, 1);
  assert.equal(firstSeed.bundle.checklists[0].steps.length, 11);
  assert.equal(firstSeed.bundle.habits.length, 2);

  const secondSeed = await quests.applyStarterPreset(SLUG, OWNER, '2026-12-20');
  assert.equal(secondSeed.createdCount, 0);

  // 2. Routine toggle & habit streak/trend calculation
  const brush = firstSeed.bundle.routines.find((r) => r.template.title === 'Почистить зубы')!;
  const afterToggle = await quests.toggleDailyRun(SLUG, brush.templateId, { dateKey: '2026-12-20' }, OWNER);
  assert.equal(afterToggle.summary.routineCompleted, 1);

  const coding = firstSeed.bundle.habits.find((h) => h.template.title === 'Программирование')!;
  for (const dk of ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']) {
    await quests.toggleDailyRun(SLUG, coding.templateId, { dateKey: dk, status: 'DONE' }, OWNER);
  }
  const dayAfterHabits = await quests.getDayBundle(SLUG, OWNER, '2026-12-18');
  const codingAfter = dayAfterHabits.habits.find((h) => h.templateId === coding.templateId)!;
  assert.equal(codingAfter.habitStats?.weekCompletedCount, 5);
  assert.equal(codingAfter.habitStats?.weekGoalMet, true);
  assert.equal(codingAfter.habitStats?.currentWeeklyStreak, 1);
  assert.equal(codingAfter.habitStats?.trend, 'UP');

  // 3. Checklist step lifecycle: MANUAL -> DELEGATED -> NEEDS_REVIEW -> DONE (via MCP & internal pill)
  const predictorRun = firstSeed.bundle.checklists[0];
  const sweStep = predictorRun.steps.find((s) => s.stepId === 'topic_autonomous_swe')!;

  const delegated = await quests.updateStepRun(
    SLUG,
    predictorRun.id,
    sweStep.stepId,
    { status: 'DELEGATED', executionMode: 'DELEGATED' },
    OWNER,
  );
  assert.equal(
    delegated.checklists[0].steps.find((s) => s.stepId === sweStep.stepId)?.status,
    'DELEGATED',
  );

  // Agent submits step for review through MCP
  await mcp.executeTool(
    'quests_update_step',
    {
      slug: SLUG,
      runId: predictorRun.id,
      stepId: sweStep.stepId,
      status: 'NEEDS_REVIEW',
      artifactNote: 'Собраны 3 новых сигнала SWE-rebench',
    },
    MCP_AGENT,
  );
  const afterAgent = await quests.getDayBundle(SLUG, OWNER, '2026-12-20');
  assert.equal(afterAgent.summary.checklistNeedsReview, 1);

  // 4. Internal entity lookup for <lemon-internal-quest-pill> + 1-click quick confirm
  const lookup = await quests.resolveInternalByEntity(
    'predictor',
    'topic_autonomous_swe',
    '2026-12-20',
    OWNER,
  );
  const match = lookup.matches.find((m) => m.boardSlug === SLUG);
  assert.ok(match);
  assert.equal(match.status, 'NEEDS_REVIEW');
  assert.equal(match.progress.total, 11);

  const confirmed = await quests.quickConfirmInternalStep(match.runId, match.stepId!, OWNER);
  assert.equal(confirmed.status, 'DONE');
  assert.equal(confirmed.progress.completed, 1);

  // 5. Optional summary projection to board_notes (idempotent upsert — no duplicates on 2nd click)
  const published = await quests.publishRunToBoardNote(SLUG, predictorRun.id, OWNER);
  assert.ok(published.noteId);
  const publishedAgain = await quests.publishRunToBoardNote(SLUG, predictorRun.id, OWNER);
  assert.equal(publishedAgain.noteId, published.noteId);
  const boardNotes = await notes.listNotes(SLUG, {}, OWNER);
  assert.equal(boardNotes.filter((n) => n.id === published.noteId).length, 1);
  assert.equal(boardNotes.length, 1);

  // 6. Offline resilience of lemon-tasks bridge sync
  const syncRes = await quests.syncBoardTasks(SLUG, OWNER, '2026-12-20');
  assert.equal(syncRes.reachable, false);

  // 7. Future metric ingest (Mi Band steps SUGGEST binding on «Погулять»)
  const metricRes = await quests.ingestMetric(
    SLUG,
    { dateKey: '2026-12-20', source: 'miband', metricKey: 'steps', value: 7420, unit: 'шагов' },
    OWNER,
  );
  assert.equal(metricRes.matchedTemplateIds.length, 1);
  const dayWithMetric = await quests.getDayBundle(SLUG, OWNER, '2026-12-20');
  const walk = dayWithMetric.routines.find((r) => r.template.title === 'Погулять')!;
  assert.ok(walk.metricHint?.includes('7420'));

  // 8. MCP allowAgents=false guardrail
  const blockedBoard = await boards.createBoard(
    {
      title: 'Private No Agents Quests',
      slug: BLOCKED_SLUG,
      boardMode: 'QUESTS',
      privacy: 'PRIVATE',
      allowAgents: false,
    },
    OWNER,
  );
  createdBoardIds.push(blockedBoard.id);

  await assert.rejects(
    () => mcp.executeTool('quests_get_day', { slug: BLOCKED_SLUG }, MCP_AGENT),
    (err: unknown) => err instanceof ForbiddenException,
  );
});
