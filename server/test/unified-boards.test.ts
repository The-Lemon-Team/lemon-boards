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
import { BoardsService } from '../src/boards/boards.service';
import { BoardsMcpExecutor } from '../src/mcp/boards-mcp.executor';

const OWNER: RequestIdentity = {
  profileId: 'test-unified-owner',
  profileName: 'Unified Owner',
  profileType: 'HUMAN',
  workstationUser: 'ПК-1',
  isMcp: false,
  isTokenAuth: false,
  isAdmin: false,
};

const VERTICAL_SLUG = 'test-unified-vertical';
const HORIZONTAL_SLUG = 'test-unified-horizontal';
const SIMPLE_SLUG = 'test-unified-simple';

let db: DatabaseService;
let repo: BoardsRepository;
let notes: NotesService;
let boards: BoardsService;
let mcp: BoardsMcpExecutor;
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
  assert.equal(db.isAvailable, true, 'PostgreSQL must be reachable');

  await db.query('DELETE FROM boards WHERE slug = ANY($1)', [[VERTICAL_SLUG, HORIZONTAL_SLUG, SIMPLE_SLUG]]);

  repo = new BoardsRepository(db);
  const access = new BoardAccessService(db, repo);
  const actors = new ActorsService();
  const seasons = new SeasonsIntegrationService();
  const timelines = new TimelinesIntegrationService();
  const timelinesImport = new TimelinesImportService(repo, timelines);
  notes = new NotesService(db, repo, access, actors, seasons, timelines);
  boards = new BoardsService(db, repo, access, seasons, timelines, timelinesImport, notes);
  mcp = new BoardsMcpExecutor(boards, notes, actors);
});

after(async () => {
  if (db?.isAvailable) {
    await db.query('DELETE FROM boards WHERE id = ANY($1)', [createdBoardIds]);
  }
  await db?.onModuleDestroy();
});

test('unified modes: SIMPLE, VERTICAL_TIMELINE, and HORIZONTAL_TIMELINE support full read-write CRUD, favorites, replies, and cross-links', async () => {
  const simple = await boards.createBoard(
    { title: 'Simple Canvas', slug: SIMPLE_SLUG, boardMode: 'SIMPLE', privacy: 'PUBLIC' },
    OWNER,
  );
  const vertical = await boards.createBoard(
    { title: 'Air Path Vertical', slug: VERTICAL_SLUG, boardMode: 'VERTICAL_TIMELINE', privacy: 'PUBLIC', semanticKind: 'DIARY' },
    OWNER,
  );
  const horizontal = await boards.createBoard(
    { title: 'Earth Path Horizontal', slug: HORIZONTAL_SLUG, boardMode: 'HORIZONTAL_TIMELINE', privacy: 'PUBLIC', semanticKind: 'TOWER' },
    OWNER,
  );
  createdBoardIds.push(simple.id, vertical.id, horizontal.id);

  assert.equal(simple.boardMode, 'SIMPLE');
  assert.equal(vertical.boardMode, 'VERTICAL_TIMELINE');
  assert.equal(vertical.boardKind, 'CANVAS');
  assert.equal(horizontal.boardMode, 'HORIZONTAL_TIMELINE');
  assert.equal(horizontal.semanticKind, 'TOWER');

  // Create on VERTICAL_TIMELINE without x/y coordinates
  const vNote = await notes.createNote(
    VERTICAL_SLUG,
    {
      title: 'Утренняя мысль',
      content: 'Иду через день по вертикальной оси',
      semanticType: 'thought',
      dateKey: '2026-12-06',
      time: '09:30',
      actorId: 'actor-alexey',
      subActorId: 'actor-alisa',
      tags: ['air', 'идея'],
      weather: { condition: 'CLEAR', label: 'Ясно', icon: '☀️', temperatureC: 5, locationName: 'Москва' },
    },
    OWNER,
    { skipSeasonsSync: true },
  );

  assert.equal(vNote.isEditable, true);
  assert.equal(vNote.dateKey, '2026-12-06');
  assert.equal(vNote.time, '09:30');
  assert.equal(vNote.timeMinutes, 570);
  assert.equal(vNote.subActorId, 'actor-alisa');
  assert.equal(vNote.weather?.locationName, 'Москва');

  // Edit on VERTICAL_TIMELINE (previously blocked on read-only TIMELINE)
  const edited = await notes.updateNote(
    vNote.id,
    { content: 'Обновлённая мысль на вертикальной оси', time: '10:15' },
    OWNER,
  );
  assert.equal(edited.content, 'Обновлённая мысль на вертикальной оси');
  assert.equal(edited.time, '10:15');
  assert.equal(edited.timeMinutes, 615);

  // Favorite toggle on SIMPLE board
  const sNote = await notes.createNote(
    SIMPLE_SLUG,
    { x: 350, y: 420, content: 'Избранная карточка на простой доске', isFavorite: false },
    OWNER,
    { skipSeasonsSync: true },
  );
  const favorited = await notes.setFavorite(sNote.id, true, OWNER);
  assert.equal(favorited.isFavorite, true);
  assert.ok(favorited.favoritedAt);

  // Create on HORIZONTAL_TIMELINE and cross-link to VERTICAL_TIMELINE
  const hNote = await notes.createNote(
    HORIZONTAL_SLUG,
    {
      title: 'Шаг по дороге дня',
      content: 'Прошли 10k шагов по тропе Земли',
      semanticType: 'action',
      dateKey: '2026-12-06',
      time: '14:00',
      replyToNoteId: undefined,
    },
    OWNER,
    { skipSeasonsSync: true },
  );
  assert.equal(hNote.isEditable, true);
  assert.equal(hNote.semanticType, 'action');

  const xref = await notes.createCrossLink(
    { sourceNoteId: hNote.id, targetNoteId: vNote.id, relationLabel: 'Утренняя мысль' },
    OWNER,
  );
  assert.equal(xref.targetBoardSlug, VERTICAL_SLUG);

  const reloaded = await notes.getNote(hNote.id, OWNER);
  assert.equal(reloaded.crossRefs.length, 1);
  assert.equal(reloaded.crossRefs[0].targetNoteId, vNote.id);

  // Reply on VERTICAL_TIMELINE
  const reply = await notes.createNote(
    VERTICAL_SLUG,
    { content: 'Ответ в вертикальной ветке', replyToNoteId: vNote.id },
    OWNER,
    { skipSeasonsSync: true },
  );
  assert.equal(reply.replyToNoteId, vNote.id);
  assert.equal(reply.replyToAuthorName, vNote.actorName);

  // Delete on VERTICAL_TIMELINE soft-deletes native note and allows restore
  const del = await notes.deleteNote(reply.id, OWNER);
  assert.equal(del.deleted, true);

  // Soft-deleting cross-link target hides the cross-link until restored
  await notes.deleteNote(vNote.id, OWNER);
  const withoutTarget = await notes.getNote(hNote.id, OWNER);
  assert.equal(withoutTarget.crossRefs.length, 0);
  await notes.restoreNote(vNote.id, OWNER);
  const withRestoredTarget = await notes.getNote(hNote.id, OWNER);
  assert.equal(withRestoredTarget.crossRefs.length, 1);

  // Global filter presets + DESKTOP mode + desktopConfig persistence
  const updatedBoard = await boards.updateBoard(
    SIMPLE_SLUG,
    {
      boardMode: 'DESKTOP',
      filterPresets: [
        { id: 'ideas', name: 'Идеи', icon: '💡', criteria: { style: 'IDEA', favoriteOnly: true } },
      ],
      desktopConfig: {
        hideNotes: true,
        pinnedNoteIds: [sNote.id],
        widgets: [
          { id: 'w-all', kind: 'ALL_NOTES_STACK', title: 'Все Notes', x: 640, y: 520, width: 320 },
          { id: 'w-wx', kind: 'WEATHER_SATELLITE', title: 'Спутник погоды', x: 1120, y: 420, width: 300, location: 'Москва' },
        ],
      },
    },
    OWNER,
  );
  assert.equal(updatedBoard.boardMode, 'DESKTOP');
  assert.equal(updatedBoard.filterPresets.length, 1);
  assert.equal(updatedBoard.filterPresets[0].criteria.style, 'IDEA');
  assert.equal(updatedBoard.desktopConfig.hideNotes, true);
  assert.deepEqual(updatedBoard.desktopConfig.pinnedNoteIds, [sNote.id]);
  assert.equal(updatedBoard.desktopConfig.widgets.length, 2);

  // Multiple simpleBoards persistence + clamped placement
  const withSimpleBoards = await boards.updateBoard(
    SIMPLE_SLUG,
    {
      simpleBoards: [
        {
          id: 'main',
          title: 'Основная',
          icon: '📌',
          pinnedNoteIds: [sNote.id],
          placements: { [sNote.id]: { x: 420, y: 540 } },
          widgets: [{ id: 'w-sb-all', kind: 'ALL_NOTES_STACK', title: 'Все Notes', x: 240, y: 460, width: 292 }],
        },
        {
          id: 'sb-ideas',
          title: 'Идеи',
          icon: '💡',
          pinnedNoteIds: [],
          placements: {},
          widgets: [{ id: 'w-sb-flt', kind: 'FILTER_STACK', title: 'Идеи', x: 320, y: 480, width: 292, presetId: 'ideas' }],
        },
      ],
    },
    OWNER,
  );
  assert.equal(withSimpleBoards.simpleBoards.length, 2);
  assert.equal(withSimpleBoards.simpleBoards[0].pinnedNoteIds[0], sNote.id);
  assert.deepEqual(withSimpleBoards.simpleBoards[0].placements[sNote.id], { x: 420, y: 540 });
  assert.equal(withSimpleBoards.simpleBoards[1].title, 'Идеи');

  // MCP agent summary
  const summary = (await mcp.executeTool(
    'boards_post_agent_summary',
    {
      boardId: VERTICAL_SLUG,
      title: 'Итог агента',
      text: 'Все три режима работают на единой базе.',
      anchorBoardId: HORIZONTAL_SLUG,
    },
    OWNER,
  )) as { note: { id: string }; anchorNote: { id: string } };
  assert.ok(summary.note.id);
  assert.ok(summary.anchorNote.id);

  // GLOBE board mode + explicit geo, inline @geo(...), relocate, and clear
  const globeBoard = await boards.updateBoard(SIMPLE_SLUG, { boardMode: 'GLOBE' }, OWNER);
  assert.equal(globeBoard.boardMode, 'GLOBE');

  const geoNote = await notes.createNote(
    SIMPLE_SLUG,
    {
      title: 'Встреча в Москве',
      content: 'Точка на глобусе',
      geo: { lat: 55.7558, lon: 37.6173, label: 'Москва', country: 'Россия' },
    },
    OWNER,
    { skipSeasonsSync: true },
  );
  assert.deepEqual(geoNote.geo, { lat: 55.7558, lon: 37.6173, label: 'Москва', country: 'Россия' });

  const inlineGeoNote = await notes.createNote(
    SIMPLE_SLUG,
    { content: 'Перелёт @geo(35.6762, 139.6503, Токио) осенью' },
    OWNER,
    { skipSeasonsSync: true },
  );
  assert.deepEqual(inlineGeoNote.geo, { lat: 35.6762, lon: 139.6503, label: 'Токио', country: null });

  const relocated = await notes.updateNote(
    geoNote.id,
    { geo: { lat: 48.8566, lon: 2.3522, label: 'Париж', country: 'Франция' } },
    OWNER,
  );
  assert.deepEqual(relocated.geo, { lat: 48.8566, lon: 2.3522, label: 'Париж', country: 'Франция' });

  const clearedGeo = await notes.updateNote(geoNote.id, { geo: null }, OWNER);
  assert.equal(clearedGeo.geo, null);
});
