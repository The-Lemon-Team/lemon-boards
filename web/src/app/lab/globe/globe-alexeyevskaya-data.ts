import type { GeoJSONSourceSpecification } from 'maplibre-gl';
import { DistrictGeoBounds, DistrictLandmark, GlobeDistrictDef } from './globe-districts-data';
import { GlobePinItem } from './globe-notes.utils';
import {
  ALEX_TSAPLINO_POLY,
  ALEX_VILLAGE_OUTLINE,
  VillageLonLat,
} from './globe-alexeyevskaya-geometry';

export type VillageLandmarkCategory = 'water' | 'forest' | 'center' | 'civic' | 'exit' | 'sport';

export interface VillageLandmarkDef extends DistrictLandmark {
  readonly lat: number;
  readonly lon: number;
  readonly category: VillageLandmarkCategory;
  readonly minZoom?: number;
  readonly hours?: string;
  readonly fish?: readonly string[];
  readonly badges?: readonly string[];
}

export type VillageZoneKind = 'lake' | 'river' | 'forest' | 'district' | 'center';

export interface VillageZoneDef {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly emoji: string;
  readonly kind: VillageZoneKind;
  readonly accentColor: string;
  readonly center: { readonly lat: number; readonly lon: number };
  readonly ring: readonly VillageLonLat[];
  readonly description: string;
  readonly fish?: readonly string[];
  readonly schedule?: string;
  readonly archetypeIds: readonly string[];
}

export interface VillageArchetypeDef {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly emoji: string;
  readonly accentColor: string;
  readonly lat: number;
  readonly lon: number;
  readonly zoneIds: readonly string[];
  readonly stealth?: boolean;
  readonly bio: string;
  readonly activeHint: string;
  readonly scheduleNote?: string;
}

export const ALEX_VILLAGE_CENTER = { lat: 50.2906, lon: 42.1847 } as const;

export const ALEX_VILLAGE_BOUNDS: DistrictGeoBounds = {
  minLat: 50.264,
  maxLat: 50.318,
  minLon: 42.15,
  maxLon: 42.228,
};

function toUV(lat: number, lon: number): { u: number; v: number } {
  const u = ((lon - ALEX_VILLAGE_BOUNDS.minLon) / (ALEX_VILLAGE_BOUNDS.maxLon - ALEX_VILLAGE_BOUNDS.minLon)) * 2 - 1;
  const v = ((ALEX_VILLAGE_BOUNDS.maxLat - lat) / (ALEX_VILLAGE_BOUNDS.maxLat - ALEX_VILLAGE_BOUNDS.minLat)) * 2 - 1;
  return { u: Math.max(-0.98, Math.min(0.98, u)), v: Math.max(-0.98, Math.min(0.98, v)) };
}

function makeLandmark(
  spec: Omit<VillageLandmarkDef, 'u' | 'v' | 'height'> & { height?: number },
): VillageLandmarkDef {
  const { u, v } = toUV(spec.lat, spec.lon);
  return { ...spec, u, v, height: spec.height ?? 0.3 };
}

/** Verified OSM natural & district zones of Stanitsa Alexeyevskaya (ready to expand collaboratively). */
export const ALEX_ZONES: readonly VillageZoneDef[] = [
  {
    id: 'tsaplino-lake',
    name: 'Озеро Цаплино',
    subtitle: 'Точный контур OSM · Восток станицы',
    emoji: '🐟',
    kind: 'lake',
    accentColor: '#0284c7',
    center: { lat: 50.2876, lon: 42.1948 },
    ring: ALEX_TSAPLINO_POLY,
    description:
      'Тихое станичное озеро на восточном краю Алексеевской. Любимое место Рыбака.',
    fish: ['Карась', 'Щука', 'Краснопёрка'],
    archetypeIds: ['fisher'],
  },
  {
    id: 'buzuluk-river',
    name: 'Река Бузулук у моста',
    subtitle: 'Мост в сторону Поклоновского хутора',
    emoji: '🌊',
    kind: 'river',
    accentColor: '#06b6d4',
    center: { lat: 50.2912, lon: 42.1755 },
    ring: [
      [42.1715, 50.2865], [42.1782, 50.2868], [42.1778, 50.2985],
      [42.1708, 50.2988], [42.1715, 50.2865],
    ],
    description:
      'Излучина реки Бузулук у моста на Поклоновский: пляжи и рыбалка.',
    fish: ['Краснопёрка', 'Плотва', 'Голавль', 'Язь', 'Щука', 'Окунь', 'Пескарь', 'Уклейка'],
    archetypeIds: ['beachgoer', 'fisher'],
  },
  {
    id: 'pine-forest-south',
    name: 'Сосновый лес (Усть-Бузулук)',
    subtitle: 'Южный выезд · Грибной бор',
    emoji: '🌲',
    kind: 'forest',
    accentColor: '#15803d',
    center: { lat: 50.2819, lon: 42.183 },
    ring: [
      [42.1772, 50.2768], [42.1865, 50.277], [42.1862, 50.2848],
      [42.178, 50.2845], [42.1772, 50.2768],
    ],
    description:
      'Реальный лесной массив у южного выезда: грибной лес и опушка для сбора Иван-чая.',
    archetypeIds: ['mushroomer', 'curator', 'forester'],
  },
  {
    id: 'severny-district',
    name: 'Посёлок Северный',
    subtitle: 'Северный микрорайон станицы',
    emoji: '🏘️',
    kind: 'district',
    accentColor: '#8b5cf6',
    center: { lat: 50.3014, lon: 42.193 },
    ring: [
      [42.1882, 50.2984], [42.1992, 50.2988], [42.1998, 50.3044],
      [42.1885, 50.304], [42.1882, 50.2984],
    ],
    description:
      'Северный жилой микрорайон станицы Алексеевской с реальной уличной застройкой.',
    archetypeIds: ['curator', 'runner'],
  },
];

/**
 * Strictly OSM-verified non-building point landmarks (all 28 named buildings are rendered
 * and clickable directly via their real 1:1 extruded OSM polygons in ALEX_REAL_BUILDINGS!).
 */
export const ALEX_LANDMARKS: readonly VillageLandmarkDef[] = [
  makeLandmark({
    id: 'traffic-light',
    title: 'Единственный светофор',
    subtitle: 'Точная точка OSM · Красногвардейская ул.',
    emoji: '🚦',
    lat: 50.29488,
    lon: 42.18678,
    category: 'civic',
    accentColor: '#ef4444',
    minZoom: 0.7,
    description:
      'Тот самый единственный светофор станицы Алексеевской — подтверждённый узел OpenStreetMap.',
  }),
  makeLandmark({
    id: 'poklonovsky-bridge',
    title: 'Мост через реку Бузулук',
    subtitle: 'Выезд в сторону Поклоновского хутора',
    emoji: '🌉',
    lat: 50.28956,
    lon: 42.17587,
    category: 'water',
    accentColor: '#0284c7',
    minZoom: 0.8,
    description:
      'Реальный мостовой переход через реку Бузулук. Рядом с ним находятся пляжи (Пляж 1, Остролучка и Остролучка 2).',
    fish: ['Краснопёрка', 'Плотва', 'Голавль', 'Язь', 'Щука', 'Окунь', 'Пескарь', 'Уклейка'],
  }),
  makeLandmark({
    id: 'monument-cossacks',
    title: 'Памятник Казакам',
    subtitle: 'Точная точка OSM · Центр',
    emoji: '⚔️',
    lat: 50.29008,
    lon: 42.18692,
    category: 'center',
    accentColor: '#b45309',
    minZoom: 1.8,
    description: 'Памятник донским казакам в центре станицы Алексеевской.',
  }),
  makeLandmark({
    id: 'stadium',
    title: 'Стадион',
    subtitle: 'Реальное поле OSM · Коммунальная ул.',
    emoji: '🏟️',
    lat: 50.2928,
    lon: 42.19265,
    category: 'sport',
    accentColor: '#10b981',
    minZoom: 1.0,
    description: 'Станичный стадион (футбольное поле), место тренировок Спортсмена.',
  }),
  makeLandmark({
    id: 'lake-tsaplino',
    title: 'Озеро Цаплино',
    subtitle: 'Реальный полигон OSM · Восток станицы',
    emoji: '🐟',
    lat: 50.2876,
    lon: 42.1948,
    category: 'water',
    accentColor: '#0284c7',
    minZoom: 0.8,
    description: 'Озеро Цаплино — любимое рыбное место станицы.',
    fish: ['Карась', 'Щука', 'Краснопёрка'],
  }),
  makeLandmark({
    id: 'cemetery-south',
    title: 'Кладбище',
    subtitle: 'Реальный полигон OSM · Выезд в Усть-Бузулук',
    emoji: '🕯️',
    lat: 50.27787,
    lon: 42.18843,
    category: 'exit',
    accentColor: '#64748b',
    minZoom: 1.2,
    description: 'Станичное кладбище на южном выезде в сторону Усть-Бузулука.',
  }),
  makeLandmark({
    id: 'pine-forest-mushrooms',
    title: 'Сосновый лес (Усть-Бузулук)',
    subtitle: 'Реальный массив OSM · Грибы и Иван-чай',
    emoji: '🌲',
    lat: 50.28191,
    lon: 42.18302,
    category: 'forest',
    accentColor: '#15803d',
    minZoom: 0.9,
    description: 'Лесной массив на южном выезде станицы — место Грибника и поляны Иван-чая.',
  }),
];

/** Seven local archetypes (Stage 1 roster; coordinates anchored to verified zones, refined together in Stage 2). */
export const ALEX_ARCHETYPES: readonly VillageArchetypeDef[] = [
  {
    id: 'mushroomer',
    name: 'Грибник',
    role: 'Проводник по сосновому бору',
    emoji: '🍄',
    accentColor: '#15803d',
    lat: 50.2819,
    lon: 42.183,
    zoneIds: ['pine-forest-south'],
    bio: 'Знает все грибные полянки в сосновом лесу на выезде в Усть-Бузулук.',
    activeHint: 'Этап 2: позовёт в лес после дождя за грибами.',
  },
  {
    id: 'curator',
    name: 'Местный куратор',
    role: 'Хранитель обычаев, чая и огорода',
    emoji: '🍵',
    accentColor: '#10b981',
    lat: 50.2802,
    lon: 42.1848,
    zoneIds: ['pine-forest-south', 'severny-district'],
    bio: 'Живёт в станице очень давно, знает все обычаи, ухаживает за огородом и летом зовёт на сбор Иван-чая.',
    activeHint: 'Этап 2: летом откроет сезон сборки чая и огородных дел.',
  },
  {
    id: 'beachgoer',
    name: 'Пляжник',
    role: 'Завсегдатай Бузулука и Остролучки',
    emoji: '🏖️',
    accentColor: '#06b6d4',
    lat: 50.2902,
    lon: 42.1756,
    zoneIds: ['buzuluk-river'],
    bio: 'Обитает у моста на Поклоновский: Пляж 1, Остролучка и Остролучка 2.',
    activeHint: 'Этап 2: откликнется в жаркую летнюю погоду и позовёт на речку.',
  },
  {
    id: 'forester',
    name: 'Лесник',
    role: 'Скрытный хранитель лесных троп',
    emoji: '🌲',
    accentColor: '#166534',
    lat: 50.2826,
    lon: 42.1815,
    zoneIds: ['pine-forest-south'],
    stealth: true,
    bio: 'Скрытный архетип: появляется только когда вы заходите в лес.',
    activeHint: 'Наведите курсор на лесную зону, чтобы обнаружить Лесника.',
  },
  {
    id: 'runner',
    name: 'Спортсмен',
    role: 'Бегун по станице и стадиону',
    emoji: '🏃',
    accentColor: '#f97316',
    lat: 50.2928,
    lon: 42.1926,
    zoneIds: ['severny-district'],
    bio: 'Периодически выходит на пробежку от стадиона по улицам станицы.',
    activeHint: 'Этап 2: будет выходить на пробежку в подходящую погоду.',
  },
  {
    id: 'fisher',
    name: 'Рыбак',
    role: 'Знаток Цаплино, Чиганака и Бузулука',
    emoji: '🎣',
    accentColor: '#0284c7',
    lat: 50.2876,
    lon: 42.1948,
    zoneIds: ['tsaplino-lake', 'buzuluk-river'],
    bio: 'Знает все рыбные места вокруг станицы: где берёт карась, линь, голавль и щука.',
    activeHint: 'Этап 2: летом подскажет клёв, а зимой предупредит детей про тонкий лёд.',
  },
  {
    id: 'shepherd',
    name: 'Пастух',
    role: 'Хозяин степного выпаса',
    emoji: '🐄',
    accentColor: '#ca8a04',
    lat: 50.2855,
    lon: 42.2035,
    zoneIds: [],
    bio: 'Выводит коров в степь за станицей, где раньше паслись и козы.',
    scheduleNote: 'Выпас: 06:00–11:30 · 16:00–20:00',
    activeHint: 'Этап 2: выпас по расписанию и реакция на грозу.',
  },
];

export const ALEX_DEMO_PINS: readonly GlobePinItem[] = [
  {
    id: 'demo-alex-light',
    note: null,
    isDemo: true,
    lat: 50.29488,
    lon: 42.18678,
    placeLabel: 'Единственный светофор',
    country: 'Россия',
    title: 'Тот самый единственный светофор станицы Алексеевской',
    snippet: 'Подтверждённая точка OpenStreetMap на перекрёстке Красногвардейской улицы.',
    emoji: '🚦',
    category: 'Ориентир',
    color: '#ef4444',
    accentBg: '#fee2e2',
    actorName: 'Lemon Lab',
    dateKey: null,
    sortKey: '0030',
    shortDateLabel: '',
    monthIndex: null,
    dateLabel: 'Алексеевская · Демо',
    tags: ['алексеевская', 'светофор'],
    linkedIds: [],
  },
];

export const ALEXEYEVSKAYA_VILLAGE_DEF: GlobeDistrictDef = {
  id: 'alexeyevskaya',
  name: 'Ст. Алексеевская',
  cityLabel: 'Волгоградская обл. · р. Бузулук',
  kind: 'village',
  kindLabel: 'Реальная 2.5D-карта OSM',
  status: 'ready',
  emoji: '🏡',
  countryName: 'Россия',
  accentColor: '#16a34a',
  center: { lat: ALEX_VILLAGE_CENTER.lat, lon: ALEX_VILLAGE_CENTER.lon },
  bounds: ALEX_VILLAGE_BOUNDS,
  landmarks: ALEX_LANDMARKS,
  demoPins: ALEX_DEMO_PINS,
};

export function buildAlexOutlineGeoJson(): GeoJSONSourceSpecification['data'] {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Станица Алексеевская' },
        geometry: {
          type: 'Polygon',
          coordinates: [ALEX_VILLAGE_OUTLINE.map(([lon, lat]) => [lon, lat])],
        },
      },
    ],
  };
}

export function buildAlexZonesGeoJson(): GeoJSONSourceSpecification['data'] {
  return {
    type: 'FeatureCollection',
    features: ALEX_ZONES.map((z) => ({
      type: 'Feature',
      properties: { id: z.id, name: z.name, kind: z.kind, color: z.accentColor },
      geometry: {
        type: 'Polygon',
        coordinates: [z.ring.map(([lon, lat]) => [lon, lat])],
      },
    })),
  };
}

export function appendAlexOverlayToStyle(
  style: import('maplibre-gl').StyleSpecification,
  opts: {
    showZones: boolean;
    arcsGeoJson: GeoJSONSourceSpecification['data'];
  },
): void {
  style.sources = {
    ...style.sources,
    'alex-outline-src': { type: 'geojson', data: buildAlexOutlineGeoJson() },
    'alex-zones-src': { type: 'geojson', data: buildAlexZonesGeoJson() },
    'alex-arcs-src': { type: 'geojson', data: opts.arcsGeoJson },
  };
  style.layers = [
    ...(style.layers ?? []),
    {
      id: 'alex-outline-line',
      type: 'line',
      source: 'alex-outline-src',
      paint: { 'line-color': '#15803d', 'line-width': 2.4, 'line-dasharray': [4, 3] },
    },
    {
      id: 'alex-zones-fill',
      type: 'fill',
      source: 'alex-zones-src',
      paint: { 'fill-color': ['get', 'color'], 'fill-opacity': opts.showZones ? 0.16 : 0 },
    },
    {
      id: 'alex-zones-line',
      type: 'line',
      source: 'alex-zones-src',
      paint: { 'line-color': ['get', 'color'], 'line-width': opts.showZones ? 2 : 0 },
    },
    {
      id: 'alex-arcs-line',
      type: 'line',
      source: 'alex-arcs-src',
      paint: {
        'line-color': ['case', ['==', ['get', 'active'], 1], '#f59e0b', '#0ea5e9'],
        'line-width': ['case', ['==', ['get', 'active'], 1], 3, 2],
        'line-dasharray': [2, 2],
      },
    },
  ];
}
