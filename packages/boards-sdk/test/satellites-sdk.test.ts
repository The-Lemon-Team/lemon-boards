import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_SATELLITE_CATALOG,
  clampSatelliteAnchor,
  createDefaultSatellite,
  mapWmoCodeToWeather,
  normalizeSatellites,
  sampleSatelliteOrbitOffset,
} from '../src/index';

test('clampSatelliteAnchor keeps anchor safely inside board bounds', () => {
  const low = clampSatelliteAnchor({ anchorX: -200, anchorY: -50, boardWidth: 1920, boardHeight: 1080, orbitRadius: 48 });
  assert.ok(low.anchorX >= 56 && low.anchorY >= 56);

  const high = clampSatelliteAnchor({ anchorX: 9999, anchorY: 9999, boardWidth: 1920, boardHeight: 1080, orbitRadius: 48 });
  assert.ok(high.anchorX <= 1920 - 56 && high.anchorY <= 1080 - 56);
});

test('normalizeSatellites sanitizes payloads and deduplicates ids', () => {
  const result = normalizeSatellites(
    [
      {
        id: 'sat-wx-1',
        kind: 'WEATHER',
        title: '  Моя погода  ',
        anchorX: 5000,
        anchorY: -20,
        motion: 'chaos',
        orbitRadius: 999,
        orbitSpeed: 10,
        pathSeed: 777,
        weather: { location: 'Сочи', mode: 'manual', manualCondition: 'STORM', manualTempC: 19.4 },
      },
      { id: 'sat-wx-1', kind: 'WEATHER', anchorX: 300, anchorY: 300 },
      { id: 'sat-bad', kind: 'UNKNOWN_KIND', anchorX: 300, anchorY: 300 },
    ],
    1920,
    1080,
  );

  assert.equal(result.length, 1);
  assert.equal(result[0].title, 'Моя погода');
  assert.equal(result[0].orbitRadius, 96);
  assert.equal(result[0].orbitSpeed, 2);
  assert.ok(result[0].anchorX < 1920 && result[0].anchorY > 0);
  assert.equal(result[0].weather?.location, 'Сочи');
  assert.equal(result[0].weather?.mode, 'manual');
  assert.equal(result[0].weather?.manualCondition, 'STORM');
  assert.equal(result[0].weather?.manualTempC, 19);
});

test('normalizeSatellites migrates legacy WEATHER_SATELLITE widget only when satellites is null/unset', () => {
  const legacyWidget = {
    id: 'w-wx',
    kind: 'WEATHER_SATELLITE' as const,
    title: 'Спутник погоды',
    x: 1120,
    y: 420,
    width: 280,
    location: 'Казань',
  };
  const migrated = normalizeSatellites(null, 1920, 1080, {
    legacyDesktopWidgets: [legacyWidget],
  });

  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].kind, 'WEATHER');
  assert.equal(migrated[0].weather?.location, 'Казань');
  assert.equal(migrated[0].anchorX, 1120);
  assert.equal(migrated[0].anchorY, 340);

  // Explicit empty array means the user intentionally removed all satellites.
  const explicitEmpty = normalizeSatellites([], 1920, 1080, {
    legacyDesktopWidgets: [legacyWidget],
  });
  assert.equal(explicitEmpty.length, 0);
});

test('sampleSatelliteOrbitOffset starts at origin on drop, stays within radius, and changes path on new seed', () => {
  const atStart = sampleSatelliteOrbitOffset(0, 12345, 48, 1.0, 'chaos');
  assert.deepEqual(atStart, { dx: 0, dy: 0, tiltDeg: 0 });

  const still = sampleSatelliteOrbitOffset(12.5, 12345, 48, 1.0, 'still');
  assert.deepEqual(still, { dx: 0, dy: 0, tiltDeg: 0 });

  for (let t = 0.2; t <= 40; t += 0.7) {
    const off = sampleSatelliteOrbitOffset(t, 12345, 48, 1.2, 'chaos');
    assert.ok(Math.hypot(off.dx, off.dy) <= 48.05, `offset exceeded radius at t=${t}: ${JSON.stringify(off)}`);
  }

  const pathA = sampleSatelliteOrbitOffset(8.5, 11111, 42, 1.0, 'chaos');
  const pathB = sampleSatelliteOrbitOffset(8.5, 99999, 42, 1.0, 'chaos');
  assert.ok(Math.hypot(pathA.dx - pathB.dx, pathA.dy - pathB.dy) > 1, 'different seeds must build distinct paths');
});

test('mapWmoCodeToWeather maps Open-Meteo WMO codes to visual weather signals', () => {
  assert.equal(mapWmoCodeToWeather(0, true).condition, 'CLEAR');
  assert.equal(mapWmoCodeToWeather(0, true).icon, '☀️');
  assert.equal(mapWmoCodeToWeather(0, false).icon, '🌙');
  assert.equal(mapWmoCodeToWeather(2, true).condition, 'PARTLY_CLOUDY');
  assert.equal(mapWmoCodeToWeather(3, true).condition, 'CLOUDY');
  assert.equal(mapWmoCodeToWeather(45, true).condition, 'FOG');
  assert.equal(mapWmoCodeToWeather(61, true).condition, 'RAIN');
  assert.equal(mapWmoCodeToWeather(73, true).condition, 'SNOW');
  assert.equal(mapWmoCodeToWeather(95, true).condition, 'STORM');
});

test('createDefaultSatellite and catalog expose WEATHER as available and future agents as upcoming', () => {
  const weatherEntry = BOARD_SATELLITE_CATALOG.find((c) => c.kind === 'WEATHER');
  assert.equal(weatherEntry?.available, true);
  assert.equal(BOARD_SATELLITE_CATALOG.find((c) => c.kind === 'HASHTAGS_AGENT')?.available, false);
  assert.equal(BOARD_SATELLITE_CATALOG.find((c) => c.kind === 'EASY_AGENT')?.available, false);

  const sat = createDefaultSatellite('WEATHER', {
    anchorX: 800,
    anchorY: 320,
    boardWidth: 1920,
    boardHeight: 1080,
    weatherLocation: 'Москва',
  });
  assert.equal(sat.kind, 'WEATHER');
  assert.equal(sat.motion, 'chaos');
  assert.equal(sat.weather?.location, 'Москва');
  assert.ok(sat.pathSeed >= 10_000);
});
