import { BOARD_LIMITS, clamp, parseJsonArray, round } from './helpers';
import {
  BoardSatellite,
  BoardSatelliteCatalogEntry,
  BoardSatelliteKind,
  BoardSatelliteMotion,
  SatelliteOrbitOffset,
  WeatherConditionKind,
  WeatherSatelliteConfig,
} from './satellites.types';
import { BoardDesktopWidget } from './types';

export const SATELLITE_LIMITS = {
  maxPerBoard: 12,
  minOrbitRadius: 16,
  maxOrbitRadius: 96,
  defaultOrbitRadius: 42,
  minOrbitSpeed: 0.4,
  maxOrbitSpeed: 2.0,
  defaultOrbitSpeed: 1.0,
  edgeMargin: 56,
} as const;

export const BOARD_SATELLITE_CATALOG: readonly BoardSatelliteCatalogEntry[] = [
  {
    kind: 'WEATHER',
    label: 'Спутник погоды',
    shortLabel: 'Погода',
    icon: '🌤️',
    description: 'Окрашивается в сигнал погоды (солнце, тучка, дождь, снег) и дрейфует вокруг своей оси.',
    available: true,
    requiresAgents: false,
  },
  {
    kind: 'HASHTAGS_AGENT',
    label: 'Агент хештегов',
    shortLabel: 'Хештеги',
    icon: '#️⃣',
    description: 'Скоро: отслеживает актуальные хештеги доски в моменте.',
    available: false,
    requiresAgents: false,
  },
  {
    kind: 'EASY_AGENT',
    label: 'Агент Изи',
    shortLabel: 'Изи',
    icon: '🍋',
    description: 'Скоро: персонаж-спутник, который помогает начать работу и подсказывает следующий шаг.',
    available: false,
    requiresAgents: true,
  },
];

export const WEATHER_CONDITION_PRESETS: ReadonlyArray<{
  kind: WeatherConditionKind;
  label: string;
  icon: string;
  nightIcon: string;
  defaultTempC: number;
}> = [
  { kind: 'CLEAR', label: 'Ясно', icon: '☀️', nightIcon: '🌙', defaultTempC: 22 },
  { kind: 'PARTLY_CLOUDY', label: 'Переменная облачность', icon: '⛅', nightIcon: '☁️', defaultTempC: 17 },
  { kind: 'CLOUDY', label: 'Пасмурно', icon: '☁️', nightIcon: '☁️', defaultTempC: 13 },
  { kind: 'FOG', label: 'Туман', icon: '🌫️', nightIcon: '🌫️', defaultTempC: 9 },
  { kind: 'RAIN', label: 'Дождь', icon: '🌧️', nightIcon: '🌧️', defaultTempC: 11 },
  { kind: 'STORM', label: 'Гроза', icon: '⛈️', nightIcon: '⛈️', defaultTempC: 15 },
  { kind: 'SNOW', label: 'Снег', icon: '❄️', nightIcon: '❄️', defaultTempC: -3 },
];

const VALID_SATELLITE_KINDS = new Set<BoardSatelliteKind>(['WEATHER', 'HASHTAGS_AGENT', 'EASY_AGENT']);
const VALID_MOTIONS = new Set<BoardSatelliteMotion>(['chaos', 'orbit', 'still']);
const VALID_WEATHER_CONDITIONS = new Set<WeatherConditionKind>([
  'CLEAR',
  'PARTLY_CLOUDY',
  'CLOUDY',
  'FOG',
  'RAIN',
  'STORM',
  'SNOW',
]);

export function generateSatelliteSeed(): number {
  return Math.floor(10_000 + Math.random() * 899_999);
}

/**
 * Clamps a satellite anchor point into the bounded board container so both the body
 * and its chaotic drift remain safely inside the canvas bounds.
 */
export function clampSatelliteAnchor(input: {
  anchorX: number;
  anchorY: number;
  boardWidth: number;
  boardHeight: number;
  orbitRadius?: number;
}): { anchorX: number; anchorY: number } {
  const width = clamp(input.boardWidth, BOARD_LIMITS.minWidth, BOARD_LIMITS.maxWidth);
  const height = clamp(input.boardHeight, BOARD_LIMITS.minHeight, BOARD_LIMITS.maxHeight);
  const radius = clamp(
    input.orbitRadius ?? SATELLITE_LIMITS.defaultOrbitRadius,
    SATELLITE_LIMITS.minOrbitRadius,
    SATELLITE_LIMITS.maxOrbitRadius,
  );
  const padX = Math.min(width / 3, SATELLITE_LIMITS.edgeMargin + radius * 0.5);
  const padY = Math.min(height / 3, SATELLITE_LIMITS.edgeMargin + radius * 0.5);
  return {
    anchorX: round(clamp(input.anchorX, padX, width - padX)),
    anchorY: round(clamp(input.anchorY, padY, height - padY)),
  };
}

function normalizeWeatherConfig(
  raw: unknown,
  fallbackLocation?: string | null,
): WeatherSatelliteConfig {
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const rawLocation = typeof src.location === 'string' ? src.location.trim().slice(0, 80) : '';
  const location = rawLocation || (fallbackLocation ? fallbackLocation.trim().slice(0, 80) : null) || 'Москва';
  const mode: 'live' | 'manual' = src.mode === 'manual' ? 'manual' : 'live';
  const manualCondition =
    typeof src.manualCondition === 'string' && VALID_WEATHER_CONDITIONS.has(src.manualCondition as WeatherConditionKind)
      ? (src.manualCondition as WeatherConditionKind)
      : null;
  const rawTemp = Number(src.manualTempC);
  const manualTempC =
    src.manualTempC !== null && src.manualTempC !== undefined && Number.isFinite(rawTemp)
      ? Math.round(clamp(rawTemp, -60, 60))
      : null;
  return {
    location,
    mode,
    manualCondition,
    manualTempC,
  };
}

function defaultSatelliteTitle(kind: BoardSatelliteKind): string {
  const entry = BOARD_SATELLITE_CATALOG.find((item) => item.kind === kind);
  return entry?.label ?? 'Спутник';
}

export function normalizeSatellites(
  raw: unknown,
  boardWidth: number = BOARD_LIMITS.defaultWidth,
  boardHeight: number = BOARD_LIMITS.defaultHeight,
  opts?: {
    legacyDesktopWidgets?: readonly BoardDesktopWidget[] | null;
    defaultWeatherLocation?: string | null;
  },
): BoardSatellite[] {
  const items = parseJsonArray<Record<string, unknown>>(raw, []);
  const out: BoardSatellite[] = [];
  const seen = new Set<string>();

  for (const entry of items) {
    if (!entry || typeof entry !== 'object') continue;
    const kind = VALID_SATELLITE_KINDS.has(entry.kind as BoardSatelliteKind)
      ? (entry.kind as BoardSatelliteKind)
      : null;
    if (!kind) continue;

    const id =
      typeof entry.id === 'string' && entry.id.trim()
        ? entry.id.trim().slice(0, 64)
        : `sat-${kind.toLowerCase()}-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const motion = VALID_MOTIONS.has(entry.motion as BoardSatelliteMotion)
      ? (entry.motion as BoardSatelliteMotion)
      : 'chaos';
    const orbitRadius = Math.round(
      clamp(
        Number(entry.orbitRadius ?? SATELLITE_LIMITS.defaultOrbitRadius),
        SATELLITE_LIMITS.minOrbitRadius,
        SATELLITE_LIMITS.maxOrbitRadius,
      ),
    );
    const orbitSpeed = round(
      clamp(
        Number(entry.orbitSpeed ?? SATELLITE_LIMITS.defaultOrbitSpeed),
        SATELLITE_LIMITS.minOrbitSpeed,
        SATELLITE_LIMITS.maxOrbitSpeed,
      ),
      2,
    );
    const rawSeed = Number(entry.pathSeed);
    const pathSeed = Number.isFinite(rawSeed) && rawSeed > 0 ? Math.floor(rawSeed) : 13579 + out.length * 997;

    const clamped = clampSatelliteAnchor({
      anchorX: Number(entry.anchorX ?? boardWidth * 0.72),
      anchorY: Number(entry.anchorY ?? Math.min(260, boardHeight * 0.28)),
      boardWidth,
      boardHeight,
      orbitRadius,
    });

    const title =
      typeof entry.title === 'string' && entry.title.trim()
        ? entry.title.trim().slice(0, 64)
        : defaultSatelliteTitle(kind);

    out.push({
      id,
      kind,
      title,
      anchorX: clamped.anchorX,
      anchorY: clamped.anchorY,
      motion,
      orbitRadius,
      orbitSpeed,
      pathSeed,
      enabled: entry.enabled !== false,
      weather: kind === 'WEATHER' ? normalizeWeatherConfig(entry.weather, opts?.defaultWeatherLocation) : null,
    });
    if (out.length >= SATELLITE_LIMITS.maxPerBoard) break;
  }

  // Seamless backward compatibility: migrate legacy WEATHER_SATELLITE desktop widgets
  // only when satellites have never been explicitly persisted yet (raw == null).
  if (out.length === 0 && (raw === null || raw === undefined) && opts?.legacyDesktopWidgets?.length) {
    const legacy = opts.legacyDesktopWidgets.find((w) => w.kind === 'WEATHER_SATELLITE');
    if (legacy) {
      const clamped = clampSatelliteAnchor({
        anchorX: legacy.x,
        anchorY: legacy.y - 80,
        boardWidth,
        boardHeight,
        orbitRadius: SATELLITE_LIMITS.defaultOrbitRadius,
      });
      out.push({
        id: 'sat-weather-migrated',
        kind: 'WEATHER',
        title: legacy.title || 'Спутник погоды',
        anchorX: clamped.anchorX,
        anchorY: clamped.anchorY,
        motion: 'chaos',
        orbitRadius: SATELLITE_LIMITS.defaultOrbitRadius,
        orbitSpeed: SATELLITE_LIMITS.defaultOrbitSpeed,
        pathSeed: 42421,
        enabled: true,
        weather: normalizeWeatherConfig(
          { location: legacy.location ?? opts.defaultWeatherLocation ?? 'Москва', mode: 'live' },
          opts.defaultWeatherLocation,
        ),
      });
    }
  }

  return out;
}

export function createDefaultSatellite(
  kind: BoardSatelliteKind,
  opts: {
    anchorX: number;
    anchorY: number;
    boardWidth: number;
    boardHeight: number;
    weatherLocation?: string | null;
  },
): BoardSatellite {
  const clamped = clampSatelliteAnchor({
    anchorX: opts.anchorX,
    anchorY: opts.anchorY,
    boardWidth: opts.boardWidth,
    boardHeight: opts.boardHeight,
    orbitRadius: SATELLITE_LIMITS.defaultOrbitRadius,
  });
  return {
    id: `sat-${kind.toLowerCase()}-${Date.now().toString(36)}`,
    kind,
    title: defaultSatelliteTitle(kind),
    anchorX: clamped.anchorX,
    anchorY: clamped.anchorY,
    motion: 'chaos',
    orbitRadius: SATELLITE_LIMITS.defaultOrbitRadius,
    orbitSpeed: SATELLITE_LIMITS.defaultOrbitSpeed,
    pathSeed: generateSatelliteSeed(),
    enabled: true,
    weather:
      kind === 'WEATHER'
        ? {
            location: opts.weatherLocation?.trim() || 'Москва',
            mode: 'live',
            manualCondition: null,
            manualTempC: null,
          }
        : null,
  };
}

/** Deterministic PRNG helper (Mulberry32) used to derive unique chaotic harmonics per seed. */
function seededUnit(seed: number, salt: number): number {
  let t = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(salt + 1, 0xc2b2ae35)) | 0;
  t = (t ^ (t >>> 15)) | 0;
  t = Math.imul(t, 0x2c1b3c6d) | 0;
  t = (t ^ (t >>> 12)) | 0;
  return ((t >>> 0) % 10_000) / 10_000;
}

/**
 * Samples the satellite's current offset (dx, dy) around its own anchor axis.
 *
 * - `still`: stays exactly on anchor (0, 0).
 * - `orbit`: gentle tilted ellipse around anchor.
 * - `chaos`: organic, non-repeating chaotic Lissajous/harmonic path driven by `pathSeed`
 *   with a smooth ramp-in envelope (`1 - exp(-t / 1.8)`) so dropping the satellite at a new
 *   anchor starts right at `(0, 0)` and gracefully builds a brand-new trajectory outward.
 */
export function sampleSatelliteOrbitOffset(
  timeSec: number,
  seed: number,
  radius: number,
  speed: number,
  motion: BoardSatelliteMotion,
): SatelliteOrbitOffset {
  if (motion === 'still' || radius <= 0 || !Number.isFinite(timeSec) || timeSec <= 0) {
    return { dx: 0, dy: 0, tiltDeg: 0 };
  }

  const safeRadius = clamp(radius, SATELLITE_LIMITS.minOrbitRadius, SATELLITE_LIMITS.maxOrbitRadius);
  const safeSpeed = clamp(speed, SATELLITE_LIMITS.minOrbitSpeed, SATELLITE_LIMITS.maxOrbitSpeed);
  const t = timeSec * safeSpeed;
  // Smoothly grows from 0 at drop moment to 1.0 over ~2.5s so there is never a jump after DnD.
  const ramp = 1 - Math.exp(-timeSec / 1.6);

  if (motion === 'orbit') {
    const p0 = seededUnit(seed, 1) * Math.PI * 2;
    const tilt = (seededUnit(seed, 2) - 0.5) * 0.7;
    const ux = Math.cos(t * 0.55 + p0) * safeRadius;
    const uy = Math.sin(t * 0.55 + p0) * safeRadius * 0.62;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const dx = (ux * cosT - uy * sinT) * ramp;
    const dy = (ux * sinT + uy * cosT) * ramp;
    return {
      dx: round(dx, 2),
      dy: round(dy, 2),
      tiltDeg: round(Math.sin(t * 0.55 + p0) * 6 * ramp, 2),
    };
  }

  // Chaotic quasi-periodic attractor: 3 incommensurable harmonic modes per axis.
  const f1 = 0.29 + seededUnit(seed, 1) * 0.16;
  const f2 = 0.53 + seededUnit(seed, 2) * 0.24;
  const f3 = 0.89 + seededUnit(seed, 3) * 0.32;
  const g1 = 0.34 + seededUnit(seed, 4) * 0.17;
  const g2 = 0.61 + seededUnit(seed, 5) * 0.25;
  const g3 = 0.97 + seededUnit(seed, 6) * 0.31;

  const px1 = seededUnit(seed, 7) * Math.PI * 2;
  const px2 = seededUnit(seed, 8) * Math.PI * 2;
  const px3 = seededUnit(seed, 9) * Math.PI * 2;
  const py1 = seededUnit(seed, 10) * Math.PI * 2;
  const py2 = seededUnit(seed, 11) * Math.PI * 2;
  const py3 = seededUnit(seed, 12) * Math.PI * 2;

  // Subtract initial phase offset smoothly via ramp so path starts cleanly at (0, 0).
  const rawX =
    Math.sin(t * f1 + px1) * 0.54 +
    Math.cos(t * f2 + px2) * 0.30 +
    Math.sin(t * f3 + px3) * 0.16;
  const rawY =
    Math.cos(t * g1 + py1) * 0.52 +
    Math.sin(t * g2 + py2) * 0.31 +
    Math.cos(t * g3 + py3) * 0.17;

  // Soft radial clamp keeps the satellite inside `safeRadius` even at constructive peaks.
  const mag = Math.hypot(rawX, rawY);
  const norm = mag > 1 ? 1 / mag : 1;
  const dx = rawX * norm * safeRadius * ramp;
  const dy = rawY * norm * safeRadius * 0.84 * ramp;
  const tiltDeg = (rawX * 7 + Math.sin(t * f2) * 3) * ramp;

  return {
    dx: round(dx, 2),
    dy: round(dy, 2),
    tiltDeg: round(tiltDeg, 2),
  };
}

/**
 * Maps an Open-Meteo WMO weather interpretation code (0..99) to our canonical
 * WeatherConditionKind, Russian label, and day/night icon.
 */
export function mapWmoCodeToWeather(
  wmoCode: number,
  isDay = true,
): { condition: WeatherConditionKind; label: string; icon: string } {
  const code = Math.round(Number(wmoCode) || 0);
  if (code === 0) {
    return { condition: 'CLEAR', label: isDay ? 'Ясно' : 'Ясная ночь', icon: isDay ? '☀️' : '🌙' };
  }
  if (code === 1 || code === 2) {
    return {
      condition: 'PARTLY_CLOUDY',
      label: code === 1 ? 'Малооблачно' : 'Переменная облачность',
      icon: isDay ? '⛅' : '☁️',
    };
  }
  if (code === 3) {
    return { condition: 'CLOUDY', label: 'Пасмурно', icon: '☁️' };
  }
  if (code === 45 || code === 48) {
    return { condition: 'FOG', label: 'Туман', icon: '🌫️' };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      condition: 'RAIN',
      label: code >= 80 ? 'Ливень' : code <= 57 ? 'Морось' : 'Дождь',
      icon: '🌧️',
    };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'SNOW', label: 'Снег', icon: '❄️' };
  }
  if (code >= 95 && code <= 99) {
    return { condition: 'STORM', label: 'Гроза', icon: '⛈️' };
  }
  return { condition: 'CLOUDY', label: 'Облачно', icon: '☁️' };
}
