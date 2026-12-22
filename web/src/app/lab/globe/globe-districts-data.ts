import { NoteGeoLocation } from '@lemon/boards-sdk';
import { GlobePinItem } from './globe-notes.utils';
import { SPB_CITY_DEF } from './globe-spb-data';

export type GlobeDistrictKind = 'landmark' | 'street' | 'village' | 'city';
export type GlobeDistrictStatus = 'ready' | 'planned';

export interface DistrictGeoBounds {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

export interface DistrictLandmark {
  id: string;
  title: string;
  subtitle: string;
  emoji: string;
  u: number;
  v: number;
  height: number;
  accentColor: string;
  description: string;
}

export interface GlobeDistrictDef {
  id: string;
  name: string;
  cityLabel: string;
  kind: GlobeDistrictKind;
  kindLabel: string;
  status: GlobeDistrictStatus;
  emoji: string;
  countryName?: string;
  accentColor: string;
  center: { lat: number; lon: number };
  bounds: DistrictGeoBounds;
  landmarks: readonly DistrictLandmark[];
  demoPins: readonly GlobePinItem[];
}

const TIMES_SQUARE_BOUNDS: DistrictGeoBounds = {
  minLat: 40.7547,
  maxLat: 40.7607,
  minLon: -73.9892,
  maxLon: -73.9822,
};

const TIMES_SQUARE_LANDMARKS: readonly DistrictLandmark[] = [
  {
    id: 'tkts',
    title: 'Красные ступеньки TKTS',
    subtitle: 'Duffy Square · 47-я улица',
    emoji: '🎟️',
    u: 0.0,
    v: -0.58,
    height: 0.24,
    accentColor: '#ef4444',
    description:
      'Знаменитая рубиновая лестница-амфитеатр в северном треугольнике площади: лучшая смотровая точка на неоновый Бродвей.',
  },
  {
    id: 'one-times-sq',
    title: 'One Times Square',
    subtitle: '42-я улица · Шар Нового года',
    emoji: '🪩',
    u: 0.03,
    v: 0.68,
    height: 0.88,
    accentColor: '#f59e0b',
    description:
      'Башня с бегущими экранами и хрустальным новогодним шаром на шпиле — главный символ перекрёстка мира.',
  },
  {
    id: 'nasdaq',
    title: 'Башня Nasdaq',
    subtitle: '43-я ул. и Бродвей',
    emoji: '📈',
    u: 0.54,
    v: 0.24,
    height: 0.68,
    accentColor: '#0ea5e9',
    description:
      'Изогнутый цилиндрический небоскрёб-экран с неоновой волной котировок и панорамной подсветкой.',
  },
  {
    id: 'broadway-theater',
    title: 'Бродвейский театр',
    subtitle: 'Театральный квартал · 44-я ул.',
    emoji: '🎭',
    u: -0.62,
    v: 0.16,
    height: 0.44,
    accentColor: '#e11d48',
    description:
      'Мультяшный фасад с бегущими лампочками маркизы, афишами мюзиклов и красной ковровой дорожкой.',
  },
  {
    id: 'subway-42',
    title: 'Метро Times Sq – 42 St',
    subtitle: 'Подземный срез · Линии 1/N/Q',
    emoji: '🚇',
    u: -0.52,
    v: 0.72,
    height: 0.18,
    accentColor: '#10b981',
    description:
      'Вход с зелёными фонарями-шарами, ведущий прямо на платформу в подземном разрезе нашей диорамы.',
  },
  {
    id: 'lemon-billboard',
    title: 'Неоновый мега-экран',
    subtitle: 'Восточный фасад · 46-я ул.',
    emoji: '🍋',
    u: 0.62,
    v: -0.52,
    height: 0.64,
    accentColor: '#eab308',
    description:
      'Живой мультяшный билборд, который прокручивает названия заметок вашей доски прямо над Бродвеем.',
  },
];

const TIMES_SQUARE_DEMO_PINS: readonly GlobePinItem[] = [
  {
    id: 'demo-tsq-tkts',
    note: null,
    isDemo: true,
    lat: 40.7595,
    lon: -73.9857,
    placeLabel: 'Ступеньки TKTS',
    country: 'США',
    title: 'Вечерний скетч с вершины Красных ступенек',
    snippet: 'Демо-точка района: все локальные заметки из диапазона Таймс-сквер автоматически появляются прямо на улицах диорамы.',
    emoji: '🎟️',
    category: 'Арт',
    color: '#ef4444',
    accentBg: '#fee2e2',
    actorName: 'Lemon Lab',
    dateKey: null,
    sortKey: '0010',
    shortDateLabel: '',
    monthIndex: null,
    dateLabel: 'Район · Демо',
    tags: ['таймс-сквер', 'бродвей'],
    linkedIds: ['demo-tsq-ball'],
  },
  {
    id: 'demo-tsq-ball',
    note: null,
    isDemo: true,
    lat: 40.7556,
    lon: -73.9855,
    placeLabel: 'One Times Square',
    country: 'США',
    title: 'Новогодний шар и бегущая строка Lemon',
    snippet: 'Кликните «📍 Точка» вверху, чтобы поставить свою заметку прямо на Бродвей или 7-ю авеню — она сохранит точные координаты!',
    emoji: '🪩',
    category: 'События',
    color: '#f59e0b',
    accentBg: '#fef3c7',
    actorName: 'Lemon Lab',
    dateKey: null,
    sortKey: '0011',
    shortDateLabel: '',
    monthIndex: null,
    dateLabel: 'Район · Демо',
    tags: ['неон', 'нью-йорк'],
    linkedIds: ['demo-tsq-subway'],
  },
  {
    id: 'demo-tsq-subway',
    note: null,
    isDemo: true,
    lat: 40.7554,
    lon: -73.9875,
    placeLabel: 'Метро 42 St',
    country: 'США',
    title: 'Внизу под площадью бежит поезд подземки',
    snippet: 'Обратите внимание на передний срез диорамы: это объёмный формат-вырезка, который позже можно применить к улицам и посёлкам.',
    emoji: '🚇',
    category: 'Маршрут',
    color: '#10b981',
    accentBg: '#d1fae5',
    actorName: 'Lemon Lab',
    dateKey: null,
    sortKey: '0012',
    shortDateLabel: '',
    monthIndex: null,
    dateLabel: 'Район · Демо',
    tags: ['метро', 'разрез'],
    linkedIds: [],
  },
];

export const GLOBE_DISTRICTS: readonly GlobeDistrictDef[] = [
  {
    id: 'times-square',
    name: 'Таймс-сквер',
    cityLabel: 'Нью-Йорк · 42–47 ул.',
    kind: 'landmark',
    kindLabel: 'Знаменитое место',
    status: 'ready',
    emoji: '🗽',
    accentColor: '#f59e0b',
    countryName: 'США',
    center: { lat: 40.7577, lon: -73.9857 },
    bounds: TIMES_SQUARE_BOUNDS,
    landmarks: TIMES_SQUARE_LANDMARKS,
    demoPins: TIMES_SQUARE_DEMO_PINS,
  },
  SPB_CITY_DEF,
  {
    id: 'quiet-street',
    name: 'Тихая улочка',
    cityLabel: 'Городской квартал · Скоро',
    kind: 'street',
    kindLabel: 'Простая улица',
    status: 'planned',
    emoji: '🏘️',
    accentColor: '#10b981',
    center: { lat: 52.3676, lon: 4.9041 },
    bounds: { minLat: 52.365, maxLat: 52.37, minLon: 4.901, maxLon: 4.907 },
    landmarks: [],
    demoPins: [],
  },
  {
    id: 'distant-village',
    name: 'Далёкий посёлок',
    cityLabel: 'Северная глубинка · Скоро',
    kind: 'village',
    kindLabel: 'Далёкий посёлок',
    status: 'planned',
    emoji: '🏡',
    accentColor: '#8b5cf6',
    center: { lat: 61.7849, lon: 34.3469 },
    bounds: { minLat: 61.782, maxLat: 61.788, minLon: 34.342, maxLon: 34.352 },
    landmarks: [],
    demoPins: [],
  },
];

export function getDistrictById(id: string | null): GlobeDistrictDef | null {
  if (!id) return null;
  return GLOBE_DISTRICTS.find((d) => d.id === id) ?? null;
}

export function isGeoInDistrict(lat: number, lon: number, district: GlobeDistrictDef): boolean {
  const { minLat, maxLat, minLon, maxLon } = district.bounds;
  return lat >= minLat && lat <= maxLat && lon >= minLon && lon <= maxLon;
}

export function geoToDistrictUV(
  lat: number,
  lon: number,
  district: GlobeDistrictDef,
): { u: number; v: number } {
  const { minLat, maxLat, minLon, maxLon } = district.bounds;
  const lonSpan = maxLon - minLon || 0.001;
  const latSpan = maxLat - minLat || 0.001;
  const u = ((lon - minLon) / lonSpan) * 2 - 1;
  const v = ((maxLat - lat) / latSpan) * 2 - 1;
  return {
    u: Math.max(-0.96, Math.min(0.96, u)),
    v: Math.max(-0.96, Math.min(0.96, v)),
  };
}

export function districtUVToGeo(
  u: number,
  v: number,
  district: GlobeDistrictDef,
): { lat: number; lon: number } {
  const { minLat, maxLat, minLon, maxLon } = district.bounds;
  const cu = Math.max(-1, Math.min(1, u));
  const cv = Math.max(-1, Math.min(1, v));
  const lon = minLon + ((cu + 1) * 0.5) * (maxLon - minLon);
  const lat = maxLat - ((cv + 1) * 0.5) * (maxLat - minLat);
  return {
    lat: Math.round(lat * 10000) / 10000,
    lon: Math.round(lon * 10000) / 10000,
  };
}

export function findDistrictBeaconAt(lat: number, lon: number, maxDeg = 4.2): GlobeDistrictDef | null {
  let best: GlobeDistrictDef | null = null;
  let bestDist = maxDeg;
  for (const d of GLOBE_DISTRICTS) {
    const dist = Math.hypot(lat - d.center.lat, (lon - d.center.lon) * Math.cos((d.center.lat * Math.PI) / 180));
    if (dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  return best;
}

export function buildPickedNoteGeo(
  lat: number,
  lon: number,
  existingGeo: NoteGeoLocation | null | undefined,
  district: GlobeDistrictDef | null,
  detectedCountryName: string | null,
): NoteGeoLocation {
  return {
    lat,
    lon,
    label: existingGeo?.label ?? district?.name ?? detectedCountryName ?? `${lat.toFixed(1)}°, ${lon.toFixed(1)}°`,
    country: existingGeo?.country ?? (district ? (district.countryName ?? 'США') : detectedCountryName),
  };
}
