/**
 * Lemon Boards — Canvas Satellites domain contracts.
 *
 * Satellites are living, autonomous companions that orbit an anchor point on freeform
 * canvases (`Desktop` and `Simple Board`), display ambient visual signals (e.g. weather),
 * and expand on click into interactive controls.
 */

export type BoardSatelliteKind = 'WEATHER' | 'HASHTAGS_AGENT' | 'EASY_AGENT';

export type BoardSatelliteMotion = 'chaos' | 'orbit' | 'still';

export type WeatherConditionKind =
  | 'CLEAR'
  | 'PARTLY_CLOUDY'
  | 'CLOUDY'
  | 'FOG'
  | 'RAIN'
  | 'STORM'
  | 'SNOW';

export interface WeatherSatelliteConfig {
  /** City or location name queried against Open-Meteo (default: 'Москва'). */
  location?: string | null;
  /** 'live' fetches real weather; 'manual' previews a chosen weather signal. */
  mode?: 'live' | 'manual';
  /** Active condition when mode === 'manual'. */
  manualCondition?: WeatherConditionKind | null;
  /** Optional custom temperature (°C) when mode === 'manual'. */
  manualTempC?: number | null;
}

export interface BoardSatellite {
  id: string;
  kind: BoardSatelliteKind;
  title: string;
  /** Canonical anchor X in board units (1 board unit = 1 CSS px at 1.0x). */
  anchorX: number;
  /** Canonical anchor Y in board units (1 board unit = 1 CSS px at 1.0x). */
  anchorY: number;
  /** Autonomous movement pattern around the anchor axis. */
  motion: BoardSatelliteMotion;
  /** Maximum drift/orbit radius in board units (16..96). */
  orbitRadius: number;
  /** Motion speed multiplier (0.4..2.0). */
  orbitSpeed: number;
  /** Deterministic trajectory seed; regenerated on Drag & Drop to build a fresh chaotic path. */
  pathSeed: number;
  /** Whether the satellite is currently visible on the canvas. */
  enabled: boolean;
  /** Weather-specific configuration when kind === 'WEATHER'. */
  weather?: WeatherSatelliteConfig | null;
}

export interface BoardSatelliteCatalogEntry {
  kind: BoardSatelliteKind;
  label: string;
  shortLabel: string;
  icon: string;
  description: string;
  available: boolean;
  requiresAgents: boolean;
}

export interface LiveWeatherSnapshot {
  condition: WeatherConditionKind;
  wmoCode: number;
  label: string;
  icon: string;
  temperatureC: number;
  apparentTempC: number | null;
  windKmh: number | null;
  humidityPct: number | null;
  isDay: boolean;
  locationName: string;
  country: string | null;
  source: 'open-meteo' | 'fallback';
  fetchedAt: string;
}

export interface SatelliteOrbitOffset {
  dx: number;
  dy: number;
  tiltDeg: number;
}
