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
import { WeatherService } from '../src/satellites/weather.service';

const OWNER: RequestIdentity = {
  profileId: 'test-satellites-owner',
  profileName: 'Satellites Owner',
  profileType: 'HUMAN',
  workstationUser: 'ПК-1',
  isMcp: false,
  isTokenAuth: false,
  isAdmin: false,
};

const SAT_SLUG = 'test-satellites-board';

let db: DatabaseService;
let repo: BoardsRepository;
let boards: BoardsService;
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
  assert.equal(db.available, true, 'PostgreSQL must be reachable for satellites integration tests');

  repo = new BoardsRepository(db);
  const access = new BoardAccessService(db, repo);
  const actors = new ActorsService();
  const seasons = new SeasonsIntegrationService();
  const timelines = new TimelinesIntegrationService();
  const notes = new NotesService(db, repo, access, actors, seasons, timelines);
  const timelinesImport = new TimelinesImportService(db, repo, timelines);
  boards = new BoardsService(db, repo, access, seasons, timelines, timelinesImport, notes);

  await db.query(`DELETE FROM boards WHERE slug LIKE $1`, [`${SAT_SLUG}%`]);
});

after(async () => {
  if (db?.available && createdBoardIds.length) {
    await db.query(`DELETE FROM boards WHERE id = ANY($1::text[])`, [createdBoardIds]);
  }
  if (db) await db.onModuleDestroy();
});

test('board satellites persist across reads, clamp anchor coordinates, and migrate legacy WEATHER_SATELLITE cleanly', async () => {
  // 1. Legacy board with WEATHER_SATELLITE widget and unset satellites auto-migrates
  const legacyBoard = await boards.createBoard(
    {
      title: 'Legacy Sat Board',
      slug: `${SAT_SLUG}-legacy`,
      width: 1920,
      height: 1080,
      desktopConfig: {
        hideNotes: true,
        pinnedNoteIds: [],
        widgets: [
          {
            id: 'w-wx',
            kind: 'WEATHER_SATELLITE',
            title: 'Спутник погоды',
            x: 1120,
            y: 420,
            width: 280,
            location: 'Сочи',
          },
        ],
      },
    },
    OWNER,
  );
  createdBoardIds.push(legacyBoard.id);

  assert.equal(legacyBoard.satellites.length, 1);
  assert.equal(legacyBoard.satellites[0].kind, 'WEATHER');
  assert.equal(legacyBoard.satellites[0].weather?.location, 'Сочи');

  // 2. Updating satellites clamps coordinates and persists pathSeed + manual signal mode
  const updated = await boards.updateBoard(
    legacyBoard.slug,
    {
      satellites: [
        {
          id: 'sat-weather-1',
          kind: 'WEATHER',
          title: 'Погода на холсте',
          anchorX: 5000,
          anchorY: -40,
          motion: 'chaos',
          orbitRadius: 48,
          orbitSpeed: 1.1,
          pathSeed: 88123,
          enabled: true,
          weather: {
            location: 'Токио',
            mode: 'manual',
            manualCondition: 'RAIN',
            manualTempC: 12,
          },
        },
      ],
    },
    OWNER,
  );

  assert.equal(updated.satellites.length, 1);
  assert.equal(updated.satellites[0].id, 'sat-weather-1');
  assert.ok(updated.satellites[0].anchorX < 1920 && updated.satellites[0].anchorY > 0);
  assert.equal(updated.satellites[0].pathSeed, 88123);
  assert.equal(updated.satellites[0].weather?.location, 'Токио');
  assert.equal(updated.satellites[0].weather?.mode, 'manual');
  assert.equal(updated.satellites[0].weather?.manualCondition, 'RAIN');

  // 3. Reloading from DB keeps the updated satellite intact
  const reloaded = await boards.getBoard(legacyBoard.slug, OWNER);
  assert.equal(reloaded.satellites.length, 1);
  assert.equal(reloaded.satellites[0].weather?.location, 'Токио');

  // 4. Explicitly removing all satellites persists [] and does not revive legacy widget
  const cleared = await boards.updateBoard(legacyBoard.slug, { satellites: [] }, OWNER);
  assert.equal(cleared.satellites.length, 0);
  const reloadedCleared = await boards.getBoard(legacyBoard.slug, OWNER);
  assert.equal(reloadedCleared.satellites.length, 0);
});

test('WeatherService returns a valid LiveWeatherSnapshot even on upstream timeout/fallback', async () => {
  const weatherService = new WeatherService();
  const snap = await weatherService.getCurrentWeather('Москва');
  assert.ok(snap.locationName.length > 0);
  assert.equal(typeof snap.temperatureC, 'number');
  assert.ok(['open-meteo', 'fallback'].includes(snap.source));
  assert.ok(['CLEAR', 'PARTLY_CLOUDY', 'CLOUDY', 'FOG', 'RAIN', 'STORM', 'SNOW'].includes(snap.condition));
});
