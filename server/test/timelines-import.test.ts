import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import * as http from 'node:http';
import { AddressInfo } from 'node:net';
import { RequestIdentity } from '@lemon/boards-sdk';
import { DatabaseService } from '../src/database/database.service';
import { BoardsRepository } from '../src/boards/boards.repository';
import { BoardAccessService } from '../src/boards/board-access.service';
import { ActorsService } from '../src/actors/actors.service';
import { SeasonsIntegrationService } from '../src/integrations/seasons-integration.service';
import { TimelinesIntegrationService } from '../src/integrations/timelines-integration.service';
import { TimelinesImportService } from '../src/integrations/timelines-import.service';
import { NotesService } from '../src/boards/notes.service';
import { BoardsService } from '../src/boards/boards.service';

const OWNER: RequestIdentity = {
  profileId: 'test-timeline-owner',
  profileName: 'Timeline Owner',
  profileType: 'HUMAN',
  workstationUser: 'ПК-1',
  isMcp: false,
  isTokenAuth: false,
  isAdmin: false,
};

const TIMELINE_SLUG = 'coding-sessions';
const SOURCE_BOARD = {
  id: 'board-coding-sessions',
  slug: TIMELINE_SLUG,
  title: 'Сессии кодинга',
  description: 'Находки и замечания по сессиям',
  privacy: 'PRIVATE',
  allowAgents: true,
  notesCount: 0,
};

function moscowToday(): string {
  return new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function buildNote(id: string, time: string, text: string, title: string) {
  return {
    id,
    boardId: SOURCE_BOARD.id,
    dateKey: moscowToday(),
    time,
    timeMinutes: Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)),
    type: 'action',
    visibility: 'PRIVATE',
    actorId: 'actor-antigravity-agent',
    actorName: 'Antigravity Agent',
    actorAvatar: 'antigravity-agent',
    actorAccent: 'violet',
    actorTitle: 'AI-архитектор',
    authorProfileId: null,
    authorProfileName: 'Игрок-Агент',
    title,
    text,
    moodEmoji: '⚡',
    tags: ['coding-session', 'postgresql'],
    mediaAttachments: [],
    isPinned: false,
    crossRefs: [],
    createdAt: `${moscowToday()}T${time}:00Z`,
  };
}

const state = {
  notes: [
    buildNote('note-tl-1', '10:00', 'Развернули PostgreSQL и ltree', 'Сессия #1: база'),
    buildNote('note-tl-2', '11:15', 'Собрали мост в Lemon Seasons', 'Сессия #1: мост'),
  ],
};

let server: http.Server;
let db: DatabaseService;
let repo: BoardsRepository;
let notes: NotesService;
let boards: BoardsService;
let boardSlug = 'tl-coding-sessions';
const createdBoardIds: string[] = [];

before(async () => {
  process.env.DATABASE_URL =
    process.env.BOARDS_TEST_DATABASE_URL ||
    process.env.DATABASE_URL ||
    'postgresql://lemon:lemon_dev_password@127.0.0.1:5446/lemon_boards_db';

  server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const boardMatch = url.pathname.match(/^\/api\/timelines\/boards\/([^/]+)(\/notes)?$/);
    if (!boardMatch) {
      res.writeHead(404).end();
      return;
    }

    if (boardMatch[2]) {
      const limit = Number(url.searchParams.get('limit') || 200);
      const offset = Number(url.searchParams.get('offset') || 0);
      const fromDate = url.searchParams.get('fromDate');
      const visible = state.notes
        .filter((note) => !fromDate || note.dateKey >= fromDate)
        .slice(offset, offset + limit);
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(visible));
      return;
    }

    res
      .writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ ...SOURCE_BOARD, notesCount: state.notes.length }));
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;

  process.env.LEMON_TIMELINES_URL = `http://127.0.0.1:${port}`;
  process.env.LEMON_TIMELINES_WEB_URL = 'http://127.0.0.1:4210';
  process.env.LEMON_SEASONS_URL = 'http://127.0.0.1:9';

  db = new DatabaseService();
  await db.onModuleInit();
  assert.equal(db.isAvailable, true, 'PostgreSQL must be reachable for lemon-boards tests');

  repo = new BoardsRepository(db);
  const access = new BoardAccessService(db, repo);
  const actors = new ActorsService();
  const seasons = new SeasonsIntegrationService();
  const timelines = new TimelinesIntegrationService();
  const timelinesImport = new TimelinesImportService(repo, timelines);
  notes = new NotesService(db, repo, access, actors, seasons, timelines);
  boards = new BoardsService(db, repo, access, seasons, timelines, timelinesImport, notes);
});

after(async () => {
  if (db?.isAvailable) {
    await db.query('DELETE FROM boards WHERE id = ANY($1)', [createdBoardIds]);
  }
  await new Promise<void>((resolve) => server?.close(() => resolve()));
  await db?.onModuleDestroy();
});

test('timeline board: created from a link, inherits privacy and backfills history', async () => {
  const created = await boards.createBoardFromTimelines(
    { link: 'http://127.0.0.1:4210/timelines/coding-sessions' },
    OWNER,
  );
  createdBoardIds.push(created.board.id);
  boardSlug = created.board.slug;

  assert.equal(created.board.boardKind, 'TIMELINE');
  assert.equal(created.board.timelinesBoardSlug, TIMELINE_SLUG);
  assert.equal(created.board.timelinesLink, 'http://127.0.0.1:4210/timelines/coding-sessions');
  assert.equal(created.board.privacy, 'PRIVATE');
  assert.equal(created.board.integrationMode, 'TIMELINES');
  assert.equal(created.board.seasonsEnabled, false);
  assert.ok(created.board.timelinesSyncedAt, 'board should record the sync timestamp');
  assert.ok(created.board.timelinesBackfilledAt, 'history backfill should be marked');

  assert.equal(created.report.synced, true);
  assert.equal(created.report.backfill, true);
  assert.equal(created.report.imported, 2);
  assert.equal(created.report.updated, 0);

  const list = await notes.listNotes(created.board.slug, {}, OWNER);
  assert.equal(list.length, 2);
  const first = list.find((note) => note.source?.noteId === 'note-tl-1');
  assert.ok(first);
  assert.equal(first.origin, 'TIMELINES');
  assert.equal(first.isEditable, false);
  assert.equal(first.source?.system, 'timelines');
  assert.equal(first.source?.title, 'Сессия #1: база');
  assert.equal(first.source?.type, 'action');
  assert.equal(first.content, 'Развернули PostgreSQL и ltree');
  assert.equal(first.style, 'STICKY');
  assert.equal(first.statusEmoji, '⚡');
  assert.deepEqual(first.tags, ['coding-session', 'postgresql']);
  assert.ok(first.occurredAt, 'occurred_at mirrors dateKey + time');

  const detail = await notes.getNote(first.id, OWNER);
  assert.equal(detail.source?.noteId, 'note-tl-1');
});

test('timeline board: resync is idempotent, remote edits are pulled, no duplicates', async () => {
  const board = await boards.getBoard(boardSlug, OWNER);

  const again = await boards.syncTimelines(board.slug, OWNER);
  assert.equal(again.report.synced, true);
  assert.equal(again.report.backfill, false);
  assert.equal(again.report.imported, 0);
  assert.equal(again.report.updated, 0);
  assert.equal(again.report.skipped, 2);

  state.notes[0].text = 'Развернули PostgreSQL, ltree и Core Combinator';
  const changed = await boards.syncTimelines(board.slug, OWNER);
  assert.equal(changed.report.updated, 1);

  // Escape hatch: a full rescan re-reads history and stays idempotent.
  const full = await boards.syncTimelines(board.slug, OWNER, { full: true });
  assert.equal(full.report.backfill, true);
  assert.equal(full.report.imported, 0);
  assert.equal(full.report.skipped, 2);

  const list = await notes.listNotes(board.slug, {}, OWNER);
  assert.equal(list.length, 2);
  assert.equal(
    list.find((note) => note.source?.noteId === 'note-tl-1')?.content,
    'Развернули PostgreSQL, ltree и Core Combinator',
  );
});

test('timeline board: read-only guards and hide/restore instead of delete', async () => {
  const board = await boards.getBoard(boardSlug, OWNER);
  const list = await notes.listNotes(board.slug, {}, OWNER);

  await assert.rejects(
    () => notes.createNote(board.slug, { x: 400, y: 400, content: 'нельзя' }, OWNER),
    /только для чтения/,
  );
  await assert.rejects(
    () => notes.updateNote(list[0].id, { content: 'правка' }, OWNER),
    /только для чтения/,
  );

  const hidden = await notes.deleteNote(list[0].id, OWNER);
  assert.equal(hidden.hidden, true);
  assert.equal(hidden.deleted, false);

  const withoutHidden = await notes.listNotes(board.slug, {}, OWNER);
  assert.equal(withoutHidden.length, 1);
  const withHidden = await notes.listNotes(board.slug, { includeHidden: true }, OWNER);
  assert.equal(withHidden.length, 2);

  const restored = await notes.setHidden(list[0].id, false, OWNER);
  assert.equal(restored.hiddenAt, null);
  assert.equal((await notes.listNotes(board.slug, {}, OWNER)).length, 2);

  // Pinning stays local and is allowed for a mirrored entry.
  const pinned = await notes.setPinned(list[0].id, true, OWNER);
  assert.equal(pinned.isPinned, true);
  assert.equal(pinned.isEditable, false);
});

test('timeline board: private source cannot be synced into a public board', async () => {
  const board = await boards.getBoard(boardSlug, OWNER);
  await boards.updateBoard(board.slug, { privacy: 'PUBLIC' }, OWNER);
  await assert.rejects(() => boards.syncTimelines(board.slug, OWNER), /Приватный TimeLine/);
  await boards.updateBoard(board.slug, { privacy: 'PRIVATE' }, OWNER);
});

test('timeline board: invalid link and a second board get a unique slug', async () => {
  await assert.rejects(
    () => boards.createBoardFromTimelines({ link: 'https://example.com/not-a-timeline' }, OWNER),
    /разобрать ссылку/,
  );

  const second = await boards.createBoardFromTimelines({ link: 'coding-sessions' }, OWNER);
  createdBoardIds.push(second.board.id);
  assert.match(second.board.slug, /^tl-coding-sessions-\d+$/);
  assert.notEqual(second.board.slug, boardSlug);
  assert.equal(second.report.imported, 2);
  assert.equal(second.report.skipped, 0);
});
