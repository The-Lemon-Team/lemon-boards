import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { RequestIdentity } from '@lemon/boards-sdk';
import { DatabaseService } from '../src/database/database.service';
import { BoardsRepository } from '../src/boards/boards.repository';
import { BoardAccessService } from '../src/boards/board-access.service';
import { ActorsService } from '../src/actors/actors.service';
import { SeasonsIntegrationService } from '../src/integrations/seasons-integration.service';
import { TimelinesIntegrationService } from '../src/integrations/timelines-integration.service';
import { TimelinesImportService } from '../src/integrations/timelines-import.service';
import { NotesService } from '../src/boards/notes.service';
import { NotesLikesService } from '../src/boards/notes-likes.service';
import { BoardsService } from '../src/boards/boards.service';
import { BoardsMcpExecutor } from '../src/mcp/boards-mcp.executor';

const OWNER: RequestIdentity = {
  profileId: 'likes-test-owner',
  profileName: 'Likes Owner',
  profileType: 'HUMAN',
  workstationUser: 'ПК-1',
  isMcp: false,
  isTokenAuth: false,
  isAdmin: false,
};

const STRANGER: RequestIdentity = {
  ...OWNER,
  profileId: 'likes-test-stranger',
  profileName: 'Likes Stranger',
};

const MCP_AGENT: RequestIdentity = {
  profileId: 'a7e49c10-9100-4b22-a811-9000a6e17001',
  profileName: 'Antigravity Agent',
  profileType: 'AGENT',
  workstationUser: null,
  isMcp: true,
  isTokenAuth: true,
  isAdmin: false,
};

const PUBLIC_SLUG = 'test-likes-public';
const SECOND_SLUG = 'test-likes-second';
const PRIVATE_SLUG = 'test-likes-private';
const AGENT_BLOCKED_SLUG = 'test-likes-no-agents';

let db: DatabaseService;
let repo: BoardsRepository;
let access: BoardAccessService;
let notes: NotesService;
let likes: NotesLikesService;
let boards: BoardsService;
let mcp: BoardsMcpExecutor;
let seasons: SeasonsIntegrationService;
const createdBoardIds: string[] = [];

before(async () => {
  process.env.DATABASE_URL =
    process.env.BOARDS_TEST_DATABASE_URL ||
    process.env.DATABASE_URL ||
    'postgresql://lemon:lemon_dev_password@127.0.0.1:5446/lemon_boards_db';
  process.env.LEMON_SEASONS_URL = 'http://127.0.0.1:9';
  process.env.LEMON_TIMELINES_URL = 'http://127.0.0.1:9';

  db = new DatabaseService();
  await db.onModuleInit();
  assert.equal(db.isAvailable, true);

  await db.query('DELETE FROM boards WHERE slug = ANY($1)', [
    [PUBLIC_SLUG, SECOND_SLUG, PRIVATE_SLUG, AGENT_BLOCKED_SLUG],
  ]);

  repo = new BoardsRepository(db);
  access = new BoardAccessService(db, repo);
  const actors = new ActorsService();
  seasons = new SeasonsIntegrationService();
  const timelines = new TimelinesIntegrationService();
  const timelinesImport = new TimelinesImportService(repo, timelines);
  notes = new NotesService(db, repo, access, actors, seasons, timelines);
  likes = new NotesLikesService(repo, access, actors, seasons);
  boards = new BoardsService(db, repo, access, seasons, timelines, timelinesImport, notes);
  mcp = new BoardsMcpExecutor(boards, notes, actors, likes);
});

after(async () => {
  if (db?.isAvailable && createdBoardIds.length > 0) {
    await db.query('DELETE FROM boards WHERE id = ANY($1)', [createdBoardIds]);
  }
  seasons?.onModuleDestroy();
  await db?.onModuleDestroy();
});

test('likes: character attribution, optional noteText, cadence analytics, deletion from history, and Single Board tops', async () => {
  const b1 = await boards.createBoard(
    {
      title: 'Тестовая доска лайков',
      slug: PUBLIC_SLUG,
      privacy: 'PUBLIC',
      allowAgents: true,
      simpleBoards: [
        { id: 'sb-daily', title: 'Ежедневное', icon: '🔥', pinnedNoteIds: [], placements: {}, widgets: [] },
        { id: 'sb-top', title: 'Топ недели', icon: '🏆', pinnedNoteIds: [], placements: {}, widgets: [] },
      ],
    },
    OWNER,
  );
  createdBoardIds.push(b1.id);

  const b2 = await boards.createBoard(
    { title: 'Вторая доска', slug: SECOND_SLUG, privacy: 'PUBLIC', allowAgents: true },
    OWNER,
  );
  createdBoardIds.push(b2.id);

  const bPriv = await boards.createBoard(
    { title: 'Приватная с лайками', slug: PRIVATE_SLUG, privacy: 'PRIVATE', allowAgents: true },
    OWNER,
  );
  createdBoardIds.push(bPriv.id);

  const bNoAgents = await boards.createBoard(
    { title: 'Без агентов', slug: AGENT_BLOCKED_SLUG, privacy: 'PUBLIC', allowAgents: false },
    OWNER,
  );
  createdBoardIds.push(bNoAgents.id);

  const nDaily = await notes.createNote(PUBLIC_SLUG, { content: 'Ежедневная идея', style: 'IDEA' }, OWNER);
  const nWeekly = await notes.createNote(PUBLIC_SLUG, { content: 'Еженедельный ритуал', style: 'MESSAGE' }, OWNER);
  const nPersistent = await notes.createNote(PUBLIC_SLUG, { content: 'Долгоживущая концепция', style: 'CLUSTER' }, OWNER);
  const nSecondBoard = await notes.createNote(SECOND_SLUG, { content: 'Топ на второй доске', style: 'IDEA' }, OWNER);
  const nPrivate = await notes.createNote(PRIVATE_SLUG, { content: 'Секретный хит', style: 'MESSAGE' }, OWNER);
  const nNoAgents = await notes.createNote(AGENT_BLOCKED_SLUG, { content: 'Только для людей', style: 'MESSAGE' }, OWNER);

  // Pin nDaily and nPersistent onto 'sb-daily'; pin only nWeekly onto 'sb-top'
  await boards.updateBoard(
    PUBLIC_SLUG,
    {
      simpleBoards: [
        { id: 'sb-daily', title: 'Ежедневное', icon: '🔥', pinnedNoteIds: [nDaily.id, nPersistent.id], placements: {}, widgets: [] },
        { id: 'sb-top', title: 'Топ недели', icon: '🏆', pinnedNoteIds: [nWeekly.id], placements: {}, widgets: [] },
      ],
    },
    OWNER,
  );

  // Daily streak (4 days) with actor attribution and noteText
  await likes.addLike(nDaily.id, { actorId: 'actor-professor', dateKey: '2026-11-01', noteText: 'Сильная мысль', simpleBoardId: 'sb-daily' }, OWNER);
  await likes.addLike(nDaily.id, { actorId: 'actor-ginny', dateKey: '2026-11-02', noteText: 'Берём в работу' }, OWNER);
  await likes.addLike(nDaily.id, { actorId: 'actor-starleader', dateKey: '2026-11-03' }, OWNER);
  const extraDaily = await likes.addLike(nDaily.id, { actorId: 'actor-ginny', dateKey: '2026-11-04', noteText: 'Случайный клик' }, OWNER);
  assert.equal(extraDaily.note.likesCount, 4);
  assert.equal(extraDaily.note.likedDaysCount, 4);
  assert.equal(extraDaily.note.likeCadence, 'daily');

  // Remove accidental like from history and verify stats recompute cleanly
  const removed = await likes.removeLike(nDaily.id, extraDaily.like.id, OWNER);
  assert.equal(removed.deleted, true);
  assert.equal(removed.note.likesCount, 3);
  assert.equal(removed.note.likedDaysCount, 3);
  assert.equal(removed.note.likeCadence, 'daily');

  // Weekly cadence (7-day spacing)
  await likes.addLike(nWeekly.id, { actorId: 'actor-ginny', dateKey: '2026-11-01' }, OWNER);
  await likes.addLike(nWeekly.id, { actorId: 'actor-ginny', dateKey: '2026-11-08' }, OWNER);
  const weeklyRes = await likes.addLike(nWeekly.id, { actorId: 'actor-professor', dateKey: '2026-11-15' }, OWNER);
  assert.equal(weeklyRes.note.likeCadence, 'weekly');

  // Persistent cadence (14+ day span)
  await likes.addLike(nPersistent.id, { actorId: 'actor-starleader', dateKey: '2026-11-01' }, OWNER);
  const persistentRes = await likes.addLike(nPersistent.id, { actorId: 'actor-starleader', dateKey: '2026-11-20' }, OWNER);
  assert.equal(persistentRes.note.likeCadence, 'persistent');

  // Likes on second, private, and no-agents boards
  for (const day of ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04']) {
    await likes.addLike(nSecondBoard.id, { actorId: 'actor-professor', dateKey: day }, OWNER);
  }
  await likes.addLike(nPrivate.id, { actorId: 'actor-alexey', dateKey: '2026-11-01' }, OWNER);
  await likes.addLike(nNoAgents.id, { actorId: 'actor-alexey', dateKey: '2026-11-01' }, OWNER);

  // History breakdown (byActor & byDay)
  const history = await likes.getNoteLikes(nDaily.id, OWNER);
  assert.equal(history.likesCount, 3);
  assert.equal(history.byActor.length, 3);
  assert.equal(history.byDay.length, 3);
  assert.ok(history.items.some((i) => i.noteText === 'Сильная мысль'));

  // Board-level sort by likes
  const boardTop = await notes.listNotes(PUBLIC_SLUG, { sort: 'likes' }, OWNER);
  assert.equal(boardTop[0].likesCount, 3);

  // Single Board scoped sort by likes ('sb-daily' only has nDaily & nPersistent, not nWeekly)
  const sbDailyNotes = await notes.listNotes(PUBLIC_SLUG, { simpleBoardId: 'sb-daily', sort: 'likes' }, OWNER);
  assert.deepEqual(
    sbDailyNotes.map((n) => n.id),
    [nDaily.id, nPersistent.id],
  );
  const sbTopNotes = await notes.listNotes(PUBLIC_SLUG, { simpleBoardId: 'sb-top', sort: 'likes' }, OWNER);
  assert.deepEqual(
    sbTopNotes.map((n) => n.id),
    [nWeekly.id],
  );

  // Persistent sort puts nPersistent (20-day span) first
  const persistentSorted = await notes.listNotes(PUBLIC_SLUG, { sort: 'persistent', minLikes: 1 }, OWNER);
  assert.equal(persistentSorted[0].id, nPersistent.id);

  // Board analytics scoped to Single Board
  const sbAnalytics = await likes.getBoardLikesAnalytics(PUBLIC_SLUG, { simpleBoardId: 'sb-daily' }, OWNER);
  assert.equal(sbAnalytics.totalLikes, 5);
  assert.equal(sbAnalytics.uniqueNotesLiked, 2);
  assert.equal(sbAnalytics.byCadence.daily, 1);
  assert.equal(sbAnalytics.byCadence.persistent, 1);

  // Global top respects privacy & allowAgents guardrails
  const strangerGlobal = await likes.listGlobalTopLiked({ minLikes: 1 }, STRANGER);
  assert.ok(strangerGlobal.some((n) => n.id === nSecondBoard.id));
  assert.ok(!strangerGlobal.some((n) => n.id === nPrivate.id), 'PRIVATE board note must not leak globally');
  assert.ok(strangerGlobal.some((n) => n.id === nNoAgents.id), 'Human caller sees public no-agents board');

  const agentGlobal = await likes.listGlobalTopLiked({ minLikes: 1 }, MCP_AGENT);
  assert.ok(!agentGlobal.some((n) => n.id === nPrivate.id));
  assert.ok(!agentGlobal.some((n) => n.id === nNoAgents.id), 'MCP agent must not see allowAgents=false notes');

  // MCP tools flow
  const mcpLiked = (await mcp.executeTool(
    'boards_like_note',
    { noteId: nDaily.id, actorId: 'actor-alexey', noteText: 'MCP лайк', dateKey: '2026-11-05' },
    MCP_AGENT,
  )) as any;
  assert.equal(mcpLiked.note.likesCount, 4);

  const mcpTop = (await mcp.executeTool(
    'boards_top_liked_notes',
    { cadence: 'daily', limit: 10 },
    MCP_AGENT,
  )) as any[];
  assert.ok(mcpTop.some((n) => n.id === nDaily.id));

  // Telegram-style reactions: presets (🔥, 👎) + custom emoji (🤝), summary & filtering
  const fireRes = await likes.addLike(
    nWeekly.id,
    { actorId: 'actor-professor', reactionEmoji: '🔥', noteText: 'Горячая тема', dateKey: '2026-11-16' },
    OWNER,
  );
  assert.equal(fireRes.like.reactionEmoji, '🔥');
  await likes.addLike(
    nWeekly.id,
    { actorId: 'actor-starleader', reactionEmoji: '👎', noteText: 'Спорим', dateKey: '2026-11-17' },
    OWNER,
  );
  const customReact = await likes.addLike(
    nWeekly.id,
    { actorId: 'actor-ginny', reactionEmoji: '🤝', dateKey: '2026-11-18' },
    OWNER,
  );
  assert.equal(customReact.like.reactionEmoji, '🤝');
  assert.ok(customReact.note.reactionsSummary.some((r) => r.emoji === '❤️' && r.count === 3));
  assert.ok(customReact.note.reactionsSummary.some((r) => r.emoji === '🔥' && r.count === 1));
  assert.ok(customReact.note.reactionsSummary.some((r) => r.emoji === '👎' && r.count === 1));
  assert.ok(customReact.note.reactionsSummary.some((r) => r.emoji === '🤝' && r.count === 1));

  const weeklyHistory = await likes.getNoteLikes(nWeekly.id, OWNER);
  assert.ok(weeklyHistory.byReaction?.some((r) => r.emoji === '🔥' && r.count === 1));
  assert.ok(weeklyHistory.byReaction?.some((r) => r.emoji === '🤝' && r.count === 1));

  const fireFiltered = await notes.listNotes(PUBLIC_SLUG, { reactionEmoji: '🔥' }, OWNER);
  assert.deepEqual(
    fireFiltered.map((n) => n.id),
    [nWeekly.id],
  );

  const fireAnalytics = await likes.getBoardLikesAnalytics(PUBLIC_SLUG, { reactionEmoji: '🔥' }, OWNER);
  assert.equal(fireAnalytics.totalLikes, 1);
  assert.equal(fireAnalytics.topNotes[0].id, nWeekly.id);

  const mcpFire = (await mcp.executeTool(
    'boards_like_note',
    { noteId: nPersistent.id, actorId: 'actor-ginny', reactionEmoji: '🔥', dateKey: '2026-11-21' },
    MCP_AGENT,
  )) as any;
  assert.equal(mcpFire.like.reactionEmoji, '🔥');

  const mcpGlobalFire = (await mcp.executeTool(
    'boards_top_liked_notes',
    { reactionEmoji: '🔥', limit: 10 },
    MCP_AGENT,
  )) as any[];
  assert.ok(mcpGlobalFire.some((n) => n.id === nWeekly.id));
  assert.ok(mcpGlobalFire.some((n) => n.id === nPersistent.id));
  assert.ok(!mcpGlobalFire.some((n) => n.id === nDaily.id));
});
