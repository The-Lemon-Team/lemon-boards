import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { RequestIdentity } from '@lemon/boards-sdk';
import { DatabaseService } from '../src/database/database.service';
import { BoardsRepository } from '../src/boards/boards.repository';
import { BoardAccessService } from '../src/boards/board-access.service';
import { ActorsService } from '../src/actors/actors.service';
import { SeasonsIntegrationService } from '../src/integrations/seasons-integration.service';
import { TimelinesIntegrationService } from '../src/integrations/timelines-integration.service';
import { TimelinesImportService } from '../src/integrations/timelines-import.service';
import { MediaIntegrationService } from '../src/integrations/media-integration.service';
import { SeedMediaService } from '../src/seed-media/seed-media.service';
import { BoardsSeedService } from '../src/boards/boards.seed.service';
import { NotesService } from '../src/boards/notes.service';
import { BoardsService } from '../src/boards/boards.service';
import { BoardsMcpExecutor } from '../src/mcp/boards-mcp.executor';

const OWNER: RequestIdentity = {
  profileId: 'test-owner-profile',
  profileName: 'Test Owner',
  profileType: 'HUMAN',
  workstationUser: 'ПК-1',
  isMcp: false,
  isTokenAuth: false,
  isAdmin: false,
};

const STRANGER: RequestIdentity = {
  ...OWNER,
  profileId: 'test-stranger-profile',
  profileName: 'Test Stranger',
  workstationUser: 'ПК-2',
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

const PUBLIC_SLUG = 'test-public-flow';
const PRIVATE_SLUG = 'test-private-flow';
const AGENT_BLOCKED_SLUG = 'test-agent-blocked';

let db: DatabaseService;
let repo: BoardsRepository;
let access: BoardAccessService;
let notes: NotesService;
let boards: BoardsService;
let mcp: BoardsMcpExecutor;
let seasons: SeasonsIntegrationService;
let media: MediaIntegrationService;
const createdBoardIds: string[] = [];

before(async () => {
  process.env.DATABASE_URL =
    process.env.BOARDS_TEST_DATABASE_URL ||
    process.env.DATABASE_URL ||
    'postgresql://lemon:lemon_dev_password@127.0.0.1:5446/lemon_boards_db';
  // Seasons and TimeLines must be offline during unit tests: integrations are best-effort.
  process.env.LEMON_SEASONS_URL = 'http://127.0.0.1:9';
  process.env.LEMON_TIMELINES_URL = 'http://127.0.0.1:9';

  db = new DatabaseService();
  await db.onModuleInit();
  assert.equal(db.isAvailable, true, 'PostgreSQL must be reachable for lemon-boards tests');

  await db.query('DELETE FROM boards WHERE slug = ANY($1)', [[PUBLIC_SLUG, PRIVATE_SLUG, AGENT_BLOCKED_SLUG]]);

  repo = new BoardsRepository(db);
  access = new BoardAccessService(db, repo);
  const actors = new ActorsService();
  seasons = new SeasonsIntegrationService();
  const timelines = new TimelinesIntegrationService();
  const timelinesImport = new TimelinesImportService(repo, timelines);
  media = new MediaIntegrationService();
  const seedMedia = new SeedMediaService(media);
  notes = new NotesService(db, repo, access, actors, seasons, timelines);
  boards = new BoardsService(db, repo, access, seasons, timelines, timelinesImport, notes);
  mcp = new BoardsMcpExecutor(boards, notes, actors);
  void seedMedia;
});

after(async () => {
  if (db?.isAvailable) {
    await db.query('DELETE FROM boards WHERE id = ANY($1)', [createdBoardIds]);
  }
  seasons?.onModuleDestroy();
  media?.onModuleDestroy();
  await db?.onModuleDestroy();
});

test('boards: create, style, members and bounded note geometry', async () => {
  const publicBoard = await boards.createBoard(
    {
      title: 'Test Public Flow',
      slug: PUBLIC_SLUG,
      description: 'Integration board',
      width: 1400,
      height: 900,
      privacy: 'PUBLIC',
      allowAgents: true,
      defaultActorId: 'actor-alisa',
      style: { preset: 'mint-garden' },
    },
    OWNER,
  );
  createdBoardIds.push(publicBoard.id);

  assert.equal(publicBoard.slug, PUBLIC_SLUG);
  assert.equal(publicBoard.style.preset, 'mint-garden');
  assert.equal(publicBoard.width, 1400);
  assert.equal(publicBoard.members.length, 1);
  assert.equal(publicBoard.members[0].role, 'OWNER');
  assert.equal(publicBoard.members[0].profileId, OWNER.profileId);

  const message = await notes.createNote(
    PUBLIC_SLUG,
    {
      x: 5000,
      y: -500,
      content: '**LT-1** integration note with `code` and a [link](https://example.com)',
      tags: ['#Идеи', 'идеи', 'Тест'],
      actorId: 'actor-alisa',
      workstationUser: 'ПК-2',
      isPinned: true,
      linkTitle: 'Example',
      linkUrl: 'https://example.com',
    },
    OWNER,
    { skipSeasonsSync: true },
  );

  const width = message.width;
  assert.ok(message.x <= 1400 - Math.max(28, width / 2), `x must be clamped, got ${message.x}`);
  assert.ok(message.y >= 108, `y must keep room for the card, got ${message.y}`);
  assert.equal(message.tags.length, 2, 'case-insensitive duplicate tags must collapse');
  assert.equal(message.isPinned, true);
  assert.equal(message.actorId, 'actor-alisa');
  assert.equal(message.actorName, 'Алиса');
  assert.equal(message.workstationUser, 'ПК-2');
  assert.equal(message.authorProfileId, OWNER.profileId);

  const todo = await notes.createNote(
    PUBLIC_SLUG,
    {
      x: 300,
      y: 700,
      style: 'TODO',
      content: 'Release checklist',
      tags: ['релиз'],
      actorId: 'actor-easy',
      todoItems: [
        { title: 'Draft API', completed: true },
        { title: 'Build board', completed: false },
        { title: 'Verify player', completed: false },
      ],
      media: [
        {
          url: '/api/media/local/demo.png',
          kind: 'IMAGE',
          mimeType: 'image/png',
          filename: 'demo.png',
          caption: 'Demo',
        },
      ],
    },
    OWNER,
    { skipSeasonsSync: true },
  );

  assert.equal(todo.style, 'TODO');
  assert.equal(todo.todoStats.total, 3);
  assert.equal(todo.todoStats.completed, 1);
  assert.equal(todo.todoStats.percent, 33);
  assert.equal(todo.media.length, 1);
  assert.equal(todo.media[0].kind, 'IMAGE');

  const clampedMove = await notes.moveNote(todo.id, { x: 9999, y: 9999, bringToFront: true }, OWNER);
  assert.ok(clampedMove.x <= 1400 - 110);
  assert.ok(clampedMove.y <= 900 - 50);
  assert.ok(clampedMove.zIndex > message.zIndex);

  const toggled = await notes.toggleTodo(todo.id, todo.todoItems[1].id, undefined, OWNER);
  assert.equal(toggled.todoStats.completed, 2);
  assert.equal(toggled.todoStats.percent, 67);

  const unpinned = await notes.setPinned(message.id, false, OWNER);
  assert.equal(unpinned.isPinned, false);
  const pinnedAgain = await notes.setPinned(message.id, true, OWNER);
  assert.equal(pinnedAgain.isPinned, true);

  const pinnedOnly = await notes.listNotes(PUBLIC_SLUG, { pinnedOnly: true }, OWNER);
  assert.equal(pinnedOnly.length, 1);
  const byTag = await notes.listNotes(PUBLIC_SLUG, { tag: 'релиз' }, OWNER);
  assert.equal(byTag.length, 1);
  const bySearch = await notes.listNotes(PUBLIC_SLUG, { search: 'release' }, OWNER);
  assert.equal(bySearch.length, 1);
  const byActor = await notes.listNotes(PUBLIC_SLUG, { actorId: 'actor-alisa' }, OWNER);
  assert.equal(byActor.length, 1);

  const summary = notes.computeSummary(await notes.listNotes(PUBLIC_SLUG, {}, OWNER));
  assert.equal(summary.total, 2);
  assert.equal(summary.pinned, 1);
  assert.equal(summary.withMedia, 1);
  assert.equal(summary.todo.total, 3);

  const updatedNote = await notes.updateNote(
    todo.id,
    {
      content: 'Release checklist v2',
      tags: ['релиз', 'v2'],
      isPinned: true,
      todoItems: [
        { id: todo.todoItems[0].id, title: 'Draft API', completed: true },
        { id: todo.todoItems[1].id, title: 'Build board', completed: true },
        { title: 'Ship board', completed: false },
      ],
    },
    OWNER,
  );
  assert.equal(updatedNote.content, 'Release checklist v2');
  assert.deepEqual(updatedNote.tags, ['релиз', 'v2']);
  assert.equal(updatedNote.isPinned, true);
  assert.equal(updatedNote.todoStats.total, 3);
  assert.equal(updatedNote.todoStats.completed, 2);

  const updatedBoard = await boards.updateBoard(
    PUBLIC_SLUG,
    { title: 'Test Public Flow v2', style: { preset: 'sunset-peach' } },
    OWNER,
  );
  assert.equal(updatedBoard.title, 'Test Public Flow v2');
  assert.equal(updatedBoard.style.preset, 'sunset-peach');
  assert.equal(updatedBoard.allowAgents, true);
});

test('idea and calendar notes keep their type, emoji and event date', async () => {
  const idea = await notes.createNote(
    PUBLIC_SLUG,
    { x: 500, y: 600, style: 'IDEA', content: 'Новая идея', tags: ['идея'] },
    OWNER,
    { skipSeasonsSync: true },
  );
  assert.equal(idea.style, 'IDEA');
  assert.equal(idea.statusEmoji, '💡');
  assert.equal(idea.eventAt, null);

  const eventAt = '2027-01-15T15:30:00.000Z';
  const calendar = await notes.createNote(
    PUBLIC_SLUG,
    {
      x: 700,
      y: 650,
      style: 'CALENDAR',
      content: 'Новое событие',
      tags: ['календарь'],
      eventAt,
    },
    OWNER,
    { skipSeasonsSync: true },
  );
  assert.equal(calendar.style, 'CALENDAR');
  assert.equal(calendar.statusEmoji, '📅');
  assert.equal(calendar.eventAt, eventAt);

  const movedEvent = await notes.updateNote(
    calendar.id,
    { eventAt: '2027-02-01T09:00:00.000Z' },
    OWNER,
  );
  assert.equal(movedEvent.eventAt, '2027-02-01T09:00:00.000Z');

  await notes.deleteNote(idea.id, OWNER);
  await notes.deleteNote(calendar.id, OWNER);

  // Soft-deleted notes disappear from reads/updates, then reappear cleanly on restore (undo).
  await assert.rejects(() => notes.getNote(idea.id, OWNER), /не найдена/i);
  await assert.rejects(() => notes.updateNote(idea.id, { content: 'ghost' }, OWNER), /не найдена/i);
  const restoredIdea = await notes.restoreNote(idea.id, OWNER);
  assert.equal(restoredIdea.id, idea.id);
  assert.equal(restoredIdea.content, 'Новая идея');
  assert.equal(restoredIdea.style, 'IDEA');
  // Idempotent restore
  const restoredAgain = await notes.restoreNote(idea.id, OWNER);
  assert.equal(restoredAgain.id, idea.id);

  // Permanent delete removes the row so restore rejects.
  await notes.deleteNote(idea.id, OWNER, { permanent: true });
  await assert.rejects(() => notes.restoreNote(idea.id, OWNER), /не найдена/i);
});

test('privacy: private boards and allowAgents=false are enforced for humans and agents', async () => {
  const privateBoard = await boards.createBoard(
    {
      title: 'Test Private Diary',
      slug: PRIVATE_SLUG,
      privacy: 'PRIVATE',
      allowAgents: true,
      width: 1200,
      height: 800,
    },
    OWNER,
  );
  createdBoardIds.push(privateBoard.id);

  const note = await notes.createNote(
    PRIVATE_SLUG,
    { x: 400, y: 400, content: 'Private thought', isPinned: true },
    OWNER,
    { skipSeasonsSync: true },
  );
  assert.equal(note.isPinned, true);

  await assert.rejects(() => access.requireBoard(PRIVATE_SLUG, STRANGER, 'view'), /прав/i);
  await assert.rejects(() => notes.listNotes(PRIVATE_SLUG, {}, STRANGER), /прав/i);
  await assert.rejects(() => notes.createNote(PRIVATE_SLUG, { x: 10, y: 10, content: 'x' }, STRANGER), /прав/i);

  const visibleToStranger = await boards.listBoards(STRANGER);
  assert.equal(visibleToStranger.some((board) => board.slug === PRIVATE_SLUG), false);

  const member = await boards.addMember(
    PRIVATE_SLUG,
    { profileId: STRANGER.profileId, profileName: STRANGER.profileName, role: 'MEMBER' },
    OWNER,
  );
  assert.equal(member.role, 'MEMBER');
  const strangerView = await boards.getBoard(PRIVATE_SLUG, STRANGER);
  assert.equal(strangerView.slug, PRIVATE_SLUG);
  const strangerNote = await notes.createNote(
    PRIVATE_SLUG,
    { x: 600, y: 500, content: 'Now I can post' },
    STRANGER,
    { skipSeasonsSync: true },
  );
  assert.equal(strangerNote.authorProfileId, STRANGER.profileId);

  const removed = await boards.removeMember(PRIVATE_SLUG, STRANGER.profileId, OWNER);
  assert.equal(removed.removed, true);
  await assert.rejects(() => access.requireBoard(PRIVATE_SLUG, STRANGER, 'view'), /прав/i);

  const blocked = await boards.createBoard(
    {
      title: 'Test Agent Blocked',
      slug: AGENT_BLOCKED_SLUG,
      privacy: 'PUBLIC',
      allowAgents: false,
      width: 1200,
      height: 800,
    },
    OWNER,
  );
  createdBoardIds.push(blocked.id);

  await assert.rejects(() => access.requireBoard(AGENT_BLOCKED_SLUG, MCP_AGENT, 'view'), /AI-агент/i);
  await assert.rejects(
    () => notes.createNote(AGENT_BLOCKED_SLUG, { x: 10, y: 10, content: 'agent' }, MCP_AGENT),
    /AI-агент/i,
  );
  const ownerView = await boards.getBoard(AGENT_BLOCKED_SLUG, OWNER);
  assert.equal(ownerView.allowAgents, false);

  await notes.deleteNote(note.id, OWNER);
  await assert.rejects(() => notes.restoreNote(note.id, STRANGER), /прав/i);
  const restoredPrivate = await notes.restoreNote(note.id, OWNER);
  assert.equal(restoredPrivate.id, note.id);
  assert.equal(restoredPrivate.isPinned, true);
});

test('mcp: tools/list and tool guardrails through the JSON-RPC executor', async () => {
  const tools = await mcp.handleJsonRpc({ id: 1, method: 'tools/list' }, MCP_AGENT);
  assert.equal(tools.result.tools.length >= 10, true);
  assert.ok(tools.result.tools.some((tool: { name: string }) => tool.name === 'boards_pin_note'));

  const list = await mcp.handleJsonRpc(
    {
      id: 2,
      method: 'tools/call',
      params: { name: 'boards_list_boards', arguments: {} },
    },
    MCP_AGENT,
  );
  assert.equal(list.error, undefined);
  const listed = list.result.structuredContent as Array<{ slug: string }>;
  assert.equal(listed.some((board) => board.slug === PUBLIC_SLUG), true);
  assert.equal(listed.some((board) => board.slug === PRIVATE_SLUG), false);

  const posted = await mcp.handleJsonRpc(
    {
      id: 3,
      method: 'tools/call',
      params: {
        name: 'boards_post_note',
        arguments: {
          slug: PUBLIC_SLUG,
          x: 640,
          y: 480,
          content: 'MCP agent note',
          workstationUser: 'ПК-3',
          isPinned: true,
        },
      },
    },
    MCP_AGENT,
  );
  assert.equal(posted.error, undefined);
  const created = posted.result.structuredContent as { id: string; isPinned: boolean; workstationUser: string };
  assert.equal(created.isPinned, true);
  assert.equal(created.workstationUser, 'ПК-3');

  const blocked = await mcp.handleJsonRpc(
    {
      id: 4,
      method: 'tools/call',
      params: { name: 'boards_list_notes', arguments: { slug: AGENT_BLOCKED_SLUG } },
    },
    MCP_AGENT,
  );
  assert.match(blocked.error.message, /AI-агент/i);

  const createdBoard = await mcp.handleJsonRpc(
    {
      id: 5,
      method: 'tools/call',
      params: {
        name: 'boards_create_board',
        arguments: { title: 'MCP should not block itself', allowAgents: false },
      },
    },
    MCP_AGENT,
  );
  assert.match(createdBoard.error.message, /allowAgents/i);

  const deleted = await mcp.handleJsonRpc(
    {
      id: 6,
      method: 'tools/call',
      params: { name: 'boards_delete_note', arguments: { noteId: created.id } },
    },
    MCP_AGENT,
  );
  assert.equal(deleted.result.structuredContent.deleted, true);

  const restoredMcp = await mcp.handleJsonRpc(
    {
      id: 7,
      method: 'tools/call',
      params: { name: 'boards_restore_note', arguments: { noteId: created.id } },
    },
    MCP_AGENT,
  );
  assert.equal(restoredMcp.error, undefined);
  assert.equal(restoredMcp.result.structuredContent.id, created.id);
  assert.equal(restoredMcp.result.structuredContent.content, 'MCP agent note');
});

test('board integrations: standalone, Seasons and offline TimeLines are best-effort', async () => {
  const slug = 'test-integrations-flow';
  await db.query('DELETE FROM boards WHERE slug = $1', [slug]);

  const standalone = await boards.createBoard(
    {
      title: 'Standalone board',
      slug,
      privacy: 'PUBLIC',
      seasonsEnabled: false,
      timelinesEnabled: false,
    },
    OWNER,
  );
  createdBoardIds.push(standalone.id);
  assert.equal(standalone.seasonsEnabled, false);
  assert.equal(standalone.timelinesEnabled, false);
  assert.equal(standalone.integrationMode, 'NONE');

  const timelinesOnly = await boards.updateBoard(slug, { timelinesEnabled: true }, OWNER);
  assert.equal(timelinesOnly.timelinesEnabled, true);
  assert.equal(timelinesOnly.integrationMode, 'TIMELINES');
  // The service is offline in tests: the flag persists, no link is fabricated.
  assert.equal(timelinesOnly.timelinesBoardSlug, null);

  const integrations = await boards.getIntegrations(slug, OWNER);
  assert.equal(integrations.mode, 'TIMELINES');
  assert.equal(integrations.seasons.enabled, false);
  assert.equal(integrations.timelines.connected, false);

  const timelinesSync = await boards.syncBoardToSeasons(slug, OWNER);
  assert.equal(timelinesSync.disabled, undefined);
  assert.equal(timelinesSync.mode, 'TIMELINES');

  const note = await notes.createNote(
    slug,
    { x: 400, y: 400, content: 'Offline integration still saves the note' },
    OWNER,
  );
  assert.ok(note.id);
  assert.equal(note.timelinesNoteId, null);

  const passThrough = await boards.updateBoard(slug, { seasonsEnabled: true }, OWNER);
  assert.equal(passThrough.integrationMode, 'TIMELINES_SEASONS');
});

test('board favorites: per-profile toggle, ordering, filtering and privacy/agent guardrails', async () => {
  const initialOwner = await boards.getBoard(PUBLIC_SLUG, OWNER);
  assert.equal(initialOwner.isFavorite, false);
  assert.equal(initialOwner.favoritedAt, null);

  // Mark public board as favorite for OWNER
  const favOwner = await boards.setFavorite(PUBLIC_SLUG, true, OWNER);
  assert.equal(favOwner.isFavorite, true);
  assert.ok(favOwner.favoritedAt);

  // Per-profile isolation: STRANGER does not see OWNER's favorite
  const strangerView = await boards.getBoard(PUBLIC_SLUG, STRANGER);
  assert.equal(strangerView.isFavorite, false);
  assert.equal(strangerView.favoritedAt, null);

  // favoriteOnly filter & ordering
  const ownerFavs = await boards.listBoards(OWNER, { favoriteOnly: true });
  assert.equal(ownerFavs.some((b) => b.slug === PUBLIC_SLUG), true);
  assert.equal(ownerFavs.every((b) => b.isFavorite), true);

  const strangerFavs = await boards.listBoards(STRANGER, { favoriteOnly: true });
  assert.equal(strangerFavs.some((b) => b.slug === PUBLIC_SLUG), false);

  const ownerAll = await boards.listBoards(OWNER);
  assert.equal(ownerAll[0].slug, PUBLIC_SLUG, 'favorited board should sort first');

  // Toggle without explicit boolean un-favorites
  const unfavOwner = await boards.setFavorite(PUBLIC_SLUG, undefined, OWNER);
  assert.equal(unfavOwner.isFavorite, false);
  assert.equal(unfavOwner.favoritedAt, null);

  // Privacy & allowAgents guardrails
  await assert.rejects(() => boards.setFavorite(PRIVATE_SLUG, true, STRANGER), /прав/i);
  await assert.rejects(() => boards.setFavorite(AGENT_BLOCKED_SLUG, true, MCP_AGENT), /AI-агент/i);

  // Create with isFavorite: true & updateBoard with isFavorite
  const createdFavSlug = 'test-created-favorite-board';
  await db.query('DELETE FROM boards WHERE slug = $1', [createdFavSlug]);
  const createdFav = await boards.createBoard(
    { title: 'Created Favorite', slug: createdFavSlug, privacy: 'PUBLIC', isFavorite: true },
    OWNER,
  );
  createdBoardIds.push(createdFav.id);
  assert.equal(createdFav.isFavorite, true);
  assert.ok(createdFav.favoritedAt);

  const updatedUnfav = await boards.updateBoard(createdFavSlug, { isFavorite: false }, OWNER);
  assert.equal(updatedUnfav.isFavorite, false);

  // MCP boards_favorite_board + boards_list_boards(favoriteOnly: true)
  const mcpFav = await mcp.handleJsonRpc(
    {
      id: 20,
      method: 'tools/call',
      params: { name: 'boards_favorite_board', arguments: { slug: PUBLIC_SLUG, favorite: true } },
    },
    MCP_AGENT,
  );
  assert.equal(mcpFav.error, undefined);
  assert.equal((mcpFav.result.structuredContent as { isFavorite: boolean }).isFavorite, true);

  const mcpFavList = await mcp.handleJsonRpc(
    {
      id: 21,
      method: 'tools/call',
      params: { name: 'boards_list_boards', arguments: { favoriteOnly: true } },
    },
    MCP_AGENT,
  );
  assert.equal(mcpFavList.error, undefined);
  const mcpListed = mcpFavList.result.structuredContent as Array<{ slug: string; isFavorite: boolean }>;
  assert.equal(mcpListed.some((b) => b.slug === PUBLIC_SLUG && b.isFavorite), true);
  assert.equal(mcpListed.some((b) => b.slug === createdFavSlug), false);
});

test('seed media: restores demo svg and wav on startup even when boards already exist', async () => {
  const prevMediaDir = process.env.LEMON_BOARDS_MEDIA_DIR;
  const tmpMediaDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lemon-boards-seed-media-'));
  process.env.LEMON_BOARDS_MEDIA_DIR = tmpMediaDir;
  const isolatedMedia = new MediaIntegrationService();
  try {
    const isolatedSeedMedia = new SeedMediaService(isolatedMedia);
    const seedService = new BoardsSeedService(db, repo, boards, notes, isolatedSeedMedia);
    assert.ok((await repo.countBoards()) > 0, 'test requires at least one existing board');

    await seedService.onModuleInit();

    const svgStat = await fs.stat(path.join(tmpMediaDir, 'lemon-boards-demo.svg'));
    const wavStat = await fs.stat(path.join(tmpMediaDir, 'lemon-boards-ambient.wav'));
    assert.ok(svgStat.isFile() && svgStat.size > 0);
    assert.ok(wavStat.isFile() && wavStat.size > 0);
  } finally {
    isolatedMedia.onModuleDestroy();
    if (prevMediaDir === undefined) delete process.env.LEMON_BOARDS_MEDIA_DIR;
    else process.env.LEMON_BOARDS_MEDIA_DIR = prevMediaDir;
    await fs.rm(tmpMediaDir, { recursive: true, force: true });
  }
});

test('board folders: CRUD, board assignment, filtering and safe deletion', async () => {
  const folder = await boards.createFolder(
    { name: 'Тестовая тема', icon: '🚀', color: '#2481cc' },
    OWNER,
  );
  assert.ok(folder.id.startsWith('folder-'));
  assert.equal(folder.icon, '🚀');
  assert.equal(folder.color, '#2481cc');

  const assigned = await boards.setFolder(PUBLIC_SLUG, folder.id, OWNER);
  assert.equal(assigned.folderId, folder.id);
  assert.equal(assigned.folderName, 'Тестовая тема');

  const inFolder = await boards.listBoards(OWNER, { folderId: folder.id });
  assert.equal(inFolder.some((b) => b.slug === PUBLIC_SLUG), true);

  const foldersList = await boards.listFolders(OWNER);
  const found = foldersList.find((f) => f.id === folder.id);
  assert.ok(found && found.boardsCount >= 1);

  const renamed = await boards.updateFolder(folder.id, { name: 'Обновлённая тема', icon: '🎨' }, OWNER);
  assert.equal(renamed.name, 'Обновлённая тема');
  assert.equal(renamed.icon, '🎨');

  const del = await boards.deleteFolder(folder.id, OWNER);
  assert.equal(del.deleted, true);

  const afterDelete = await boards.getBoard(PUBLIC_SLUG, OWNER);
  assert.equal(afterDelete.folderId, null);
  assert.equal(afterDelete.folderName, null);
});

test('note transfer: copy with parent cross-link, move across boards, and TRASH widget', async () => {
  const target = await boards.createBoard(
    {
      title: 'Transfer Target Board',
      slug: `test-transfer-${Date.now().toString(36)}`,
      privacy: 'PUBLIC',
      width: 1200,
      height: 800,
      desktopConfig: {
        hideNotes: true,
        pinnedNoteIds: [],
        widgets: [
          {
            id: 'widget-trash-test',
            kind: 'TRASH',
            title: 'Корзина',
            x: 1000,
            y: 700,
            width: 260,
          },
        ],
      },
    },
    OWNER,
  );
  createdBoardIds.push(target.id);
  assert.equal(target.desktopConfig.widgets[0]?.kind, 'TRASH');

  const sourceNote = await notes.createNote(
    PUBLIC_SLUG,
    { x: 400, y: 360, content: 'Source idea to transfer', tags: ['transfer'] },
    OWNER,
    { skipSeasonsSync: true },
  );

  const copied = await notes.transferNote(
    sourceNote.id,
    { mode: 'copy', targetBoardSlug: target.slug, linkParent: true },
    OWNER,
  );
  assert.equal(copied.mode, 'copy');
  assert.equal(copied.removedFromSource, false);
  assert.equal(copied.parentLinkCreated, true);
  assert.equal(copied.targetBoardId, target.id);
  assert.notEqual(copied.note.id, sourceNote.id);
  assert.equal(copied.note.crossRefs.some((ref) => ref.targetNoteId === sourceNote.id), true);

  const moved = await notes.transferNote(
    sourceNote.id,
    { mode: 'move', targetBoardSlug: target.slug, x: 500, y: 420 },
    OWNER,
  );
  assert.equal(moved.mode, 'move');
  assert.equal(moved.removedFromSource, true);
  assert.equal(moved.note.boardId, target.id);
  const srcNotes = await notes.listNotes(PUBLIC_SLUG, {}, OWNER);
  assert.equal(srcNotes.some((n) => n.id === sourceNote.id), false);
});

test('board attachments: pin any file (study docs, audio, image), update, remove & guardrails', async () => {
  const addedDoc = await boards.addAttachment(
    PUBLIC_SLUG,
    {
      url: '/api/media/local/guide.pdf',
      filename: 'guide.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 245760,
      kind: 'DOCUMENT',
      title: 'Учебное пособие',
      category: 'Учёба',
      pinned: true,
    },
    OWNER,
  );
  assert.equal(addedDoc.attachments.length >= 1, true);
  const doc = addedDoc.attachments.find((a) => a.filename === 'guide.pdf');
  assert.ok(doc);
  assert.equal(doc.title, 'Учебное пособие');
  assert.equal(doc.kind, 'DOCUMENT');
  assert.equal(doc.pinned, true);

  const addedAudio = await boards.addAttachment(
    PUBLIC_SLUG,
    {
      url: '/api/media/local/lecture.mp3',
      filename: 'lecture.mp3',
      mimeType: 'audio/mpeg',
      sizeBytes: 512000,
    },
    OWNER,
  );
  const audio = addedAudio.attachments.find((a) => a.filename === 'lecture.mp3');
  assert.ok(audio);
  assert.equal(audio.kind, 'AUDIO');

  const updated = await boards.updateAttachment(
    PUBLIC_SLUG,
    doc.id,
    { title: 'Гайд (ред. 2)', pinned: false },
    OWNER,
  );
  const patched = updated.attachments.find((a) => a.id === doc.id);
  assert.equal(patched?.title, 'Гайд (ред. 2)');
  assert.equal(patched?.pinned, false);

  await assert.rejects(
    () => boards.addAttachment(PRIVATE_SLUG, { url: '/x.txt', filename: 'x.txt' }, STRANGER),
    /прав/i,
  );
  await assert.rejects(
    () => boards.addAttachment(AGENT_BLOCKED_SLUG, { url: '/x.txt', filename: 'x.txt' }, MCP_AGENT),
    /AI-агент/i,
  );

  const afterRemove = await boards.removeAttachment(PUBLIC_SLUG, doc.id, OWNER);
  assert.equal(afterRemove.attachments.some((a) => a.id === doc.id), false);
});
