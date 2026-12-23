import test from 'node:test';
import assert from 'node:assert/strict';
import type { BoardNoteFilters, CreateNoteInput, RequestIdentity, UpdateBoardInput, UpdateNoteInput } from '@lemon/boards-sdk';
import { BOARDS_MCP_TOOLS, BoardsMcpExecutor } from '../src/mcp/boards-mcp.executor';
import type { ActorsService } from '../src/actors/actors.service';
import type { BoardsService } from '../src/boards/boards.service';
import type { NotesService } from '../src/boards/notes.service';

const MCP_IDENTITY: RequestIdentity = {
  profileId: 'agent-test',
  profileName: 'Antigravity Agent',
  profileType: 'AGENT',
  workstationUser: 'ПК-1',
  isMcp: true,
  isTokenAuth: false,
  isAdmin: false,
};

function createExecutorHarness() {
  const calls: Array<{ method: string; args: unknown[] }> = [];

  const boards = {
    listBoards: async (...args: unknown[]) => {
      calls.push({ method: 'boards.listBoards', args });
      return [];
    },
    getBoard: async (...args: unknown[]) => {
      calls.push({ method: 'boards.getBoard', args });
      return { slug: args[0] };
    },
    createBoard: async (...args: unknown[]) => {
      calls.push({ method: 'boards.createBoard', args });
      return { created: args[0] };
    },
    updateBoard: async (...args: unknown[]) => {
      calls.push({ method: 'boards.updateBoard', args });
      return { updated: args[1] };
    },
  } as unknown as BoardsService;

  const notes = {
    listNotes: async (...args: unknown[]) => {
      calls.push({ method: 'notes.listNotes', args });
      return [];
    },
    getNote: async (...args: unknown[]) => {
      calls.push({ method: 'notes.getNote', args });
      return { id: args[0] };
    },
    createNote: async (...args: unknown[]) => {
      calls.push({ method: 'notes.createNote', args });
      return { id: 'note-1', ...(args[1] as object) };
    },
    updateNote: async (...args: unknown[]) => {
      calls.push({ method: 'notes.updateNote', args });
      return { id: args[0], ...(args[1] as object) };
    },
  } as unknown as NotesService;

  const actors = {
    listActors: async () => [],
  } as unknown as ActorsService;

  const executor = new BoardsMcpExecutor(boards, notes, actors);
  return { executor, calls };
}

test('MCP handleJsonRpc supports initialize v0.2.0, notifications/initialized and tools/list', async () => {
  const { executor } = createExecutorHarness();

  const init = await executor.handleJsonRpc({ id: 1, method: 'initialize' }, MCP_IDENTITY);
  assert.equal(init.result?.serverInfo?.version, '0.2.0');

  const notif = await executor.handleJsonRpc({ method: 'notifications/initialized' }, MCP_IDENTITY);
  assert.equal('error' in notif, false);
  assert.deepEqual(notif.result, {});

  const listed = await executor.handleJsonRpc({ id: 2, method: 'tools/list' }, MCP_IDENTITY);
  const names = (listed.result?.tools as typeof BOARDS_MCP_TOOLS).map((t) => t.name);
  assert.ok(names.includes('boards_get_note'));
  assert.ok(names.includes('boards_post_note'));
  assert.ok(names.includes('boards_patch_note'));
});

test('boards_post_note forwards moodEmoji, worldMoment, weather, externalRef and full metadata', async () => {
  const { executor, calls } = createExecutorHarness();

  await executor.executeTool(
    'boards_post_note',
    {
      slug: 'dna-daily-resonance',
      title: '🌅 Глобальные хэштеги и новости утра (13.12.2026 · 09:00)',
      content: 'Дайджест утра',
      style: 'MESSAGE',
      semanticType: 'thought',
      dateKey: '2026-12-13',
      time: '09:00',
      moodEmoji: '🌅',
      statusEmoji: '🌐',
      accentColor: 'sky',
      actorId: 'actor-ansy',
      tags: ['G20Miami', 'UFC335'],
      isPinned: true,
      isFavorite: true,
      hasPin: true,
      width: 320,
      externalRef: 'world-resonance-2026-12-13-0900',
      worldMoment: {
        id: 'world-resonance-2026-12-13-0900',
        icon: '🌅',
        title: 'Глобальные хэштеги · 13.12.2026 (утро, 09:00)',
        summary: '#G20Miami #UFC335',
        hashtags: ['G20Miami', 'UFC335'],
        capturedAt: '2026-12-13T09:00:00+03:00',
        bestMomentRankLabel: 'Утро · 13.12',
      },
      weather: {
        condition: 'SNOW',
        label: 'Снегопад',
        icon: '❄️',
        temperatureC: -4,
        locationName: 'Москва',
      },
    },
    MCP_IDENTITY,
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'notes.createNote');
  assert.equal(calls[0].args[0], 'dna-daily-resonance');
  const dto = calls[0].args[1] as CreateNoteInput;
  assert.equal(dto.moodEmoji, '🌅');
  assert.equal(dto.statusEmoji, '🌐');
  assert.equal(dto.dateKey, '2026-12-13');
  assert.equal(dto.time, '09:00');
  assert.equal(dto.externalRef, 'world-resonance-2026-12-13-0900');
  assert.equal(dto.width, 320);
  assert.equal(dto.worldMoment?.id, 'world-resonance-2026-12-13-0900');
  assert.deepEqual(dto.worldMoment?.hashtags, ['G20Miami', 'UFC335']);
  assert.equal(dto.weather?.temperatureC, -4);
  assert.equal(dto.weather?.locationName, 'Москва');
});

test('boards_post_note validates worldMoment and weather payloads', async () => {
  const { executor } = createExecutorHarness();

  await assert.rejects(
    () =>
      executor.executeTool(
        'boards_post_note',
        { slug: 'dna-daily-resonance', content: 'test', worldMoment: { id: 'only-id' } },
        MCP_IDENTITY,
      ),
    /worldMoment requires non-empty id and title/,
  );

  await assert.rejects(
    () =>
      executor.executeTool(
        'boards_post_note',
        { slug: 'dna-daily-resonance', content: 'test', weather: { condition: 'SNOW' } },
        MCP_IDENTITY,
      ),
    /weather requires condition, label, icon, locationName/,
  );
});

test('boards_patch_note supports full fields and explicit null clearing', async () => {
  const { executor, calls } = createExecutorHarness();

  await executor.executeTool(
    'boards_patch_note',
    {
      noteId: 'note-42',
      title: 'Новый заголовок',
      dateKey: '2026-12-13',
      time: '09:00',
      moodEmoji: '🌅',
      statusEmoji: null,
      accentColor: 'sky',
      isFavorite: true,
      worldMoment: {
        id: 'wm-1',
        title: 'Срез утра',
        hashtags: ['G20Miami'],
      },
      weather: null,
    },
    MCP_IDENTITY,
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'notes.updateNote');
  assert.equal(calls[0].args[0], 'note-42');
  const patch = calls[0].args[1] as UpdateNoteInput;
  assert.equal(patch.title, 'Новый заголовок');
  assert.equal(patch.dateKey, '2026-12-13');
  assert.equal(patch.time, '09:00');
  assert.equal(patch.moodEmoji, '🌅');
  assert.equal(patch.statusEmoji, null);
  assert.equal(patch.accentColor, 'sky');
  assert.equal(patch.isFavorite, true);
  assert.equal(patch.worldMoment?.id, 'wm-1');
  assert.equal(patch.weather, null);
});

test('boards_list_notes and boards_get_note forward date/pagination filters and noteId', async () => {
  const { executor, calls } = createExecutorHarness();

  await executor.executeTool(
    'boards_list_notes',
    {
      slug: 'dna-daily-resonance',
      dateKey: '2026-12-13',
      fromDate: '2026-12-01',
      toDate: '2026-12-13',
      favoriteOnly: true,
      limit: 20,
      offset: 5,
      sort: 'recent',
    },
    MCP_IDENTITY,
  );

  await executor.executeTool('boards_get_note', { noteId: 'note-99' }, MCP_IDENTITY);

  assert.equal(calls.length, 2);
  const filters = calls[0].args[1] as BoardNoteFilters;
  assert.equal(filters.dateKey, '2026-12-13');
  assert.equal(filters.fromDate, '2026-12-01');
  assert.equal(filters.toDate, '2026-12-13');
  assert.equal(filters.favoriteOnly, true);
  assert.equal(filters.limit, 20);
  assert.equal(filters.offset, 5);
  assert.equal(filters.sort, 'recent');

  assert.equal(calls[1].method, 'notes.getNote');
  assert.equal(calls[1].args[0], 'note-99');
});

test('boards_update_board forwards boardMode and board metadata fields', async () => {
  const { executor, calls } = createExecutorHarness();

  await executor.executeTool(
    'boards_update_board',
    {
      slug: 'dna-daily-resonance',
      boardMode: 'DIARY',
      semanticKind: 'GLOBAL_DAY',
      hashtags: ['dna', 'world-resonance'],
      vibeId: 'CHRONO_DAYFLOW',
      defaultActorId: 'actor-ansy',
      towerElement: 'FIRE',
    },
    MCP_IDENTITY,
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'boards.updateBoard');
  const patch = calls[0].args[1] as UpdateBoardInput;
  assert.equal(patch.boardMode, 'DIARY');
  assert.equal(patch.semanticKind, 'GLOBAL_DAY');
  assert.deepEqual(patch.hashtags, ['dna', 'world-resonance']);
  assert.equal(patch.vibeId, 'CHRONO_DAYFLOW');
  assert.equal(patch.defaultActorId, 'actor-ansy');
  assert.equal(patch.towerElement, 'FIRE');
});

test('MCP tools forward GLOBE boardMode and validate/clear note geo coordinates', async () => {
  const { executor, calls } = createExecutorHarness();

  await executor.executeTool(
    'boards_update_board',
    { slug: 'world-map', boardMode: 'GLOBE' },
    MCP_IDENTITY,
  );
  await executor.executeTool(
    'boards_post_note',
    {
      slug: 'world-map',
      text: 'Точка в Токио',
      geo: { lat: 35.6762, lon: 139.6503, label: 'Токио', country: 'Япония' },
    },
    MCP_IDENTITY,
  );
  await executor.executeTool(
    'boards_patch_note',
    { noteId: 'note-geo-1', geo: null },
    MCP_IDENTITY,
  );

  assert.equal(calls.length, 3);
  assert.equal((calls[0].args[1] as UpdateBoardInput).boardMode, 'GLOBE');
  const created = calls[1].args[1] as CreateNoteInput;
  assert.deepEqual(created.geo, { lat: 35.6762, lon: 139.6503, label: 'Токио', country: 'Япония' });
  const cleared = calls[2].args[1] as UpdateNoteInput;
  assert.equal(cleared.geo, null);

  await assert.rejects(
    () =>
      executor.executeTool(
        'boards_post_note',
        { slug: 'world-map', text: 'Неверные координаты', geo: { lat: 120, lon: 30 } },
        MCP_IDENTITY,
      ),
    /lat \(-90\.\.90\)/,
  );
});
