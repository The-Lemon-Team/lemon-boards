import type { GeoJSONSourceSpecification } from 'maplibre-gl';
import { DistrictGeoBounds, DistrictLandmark, GlobeDistrictDef } from './globe-districts-data';
import { GlobePinItem } from './globe-notes.utils';
import {
  ALEX_TSAPLINO_POLY,
  ALEX_VILLAGE_OUTLINE,
  VillageLonLat,
} from './globe-alexeyevskaya-geometry';

export type VillageLandmarkCategory =
  | 'water'
  | 'beach'
  | 'forest'
  | 'steppe'
  | 'center'
  | 'shop'
  | 'civic'
  | 'exit'
  | 'sport';

export interface VillageLandmarkDef extends DistrictLandmark {
  readonly lat: number;
  readonly lon: number;
  readonly category: VillageLandmarkCategory;
  /** Minimum canvas zoom at which the marker is shown by default (prevents clutter). */
  readonly minZoom?: number;
  readonly hours?: string;
  readonly fish?: readonly string[];
  readonly badges?: readonly string[];
}

export type VillageZoneKind = 'lake' | 'river' | 'forest' | 'steppe' | 'district' | 'exit' | 'center';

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
  /** Hidden on map until pointer hovers or selects a forest zone. */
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

/** Interactive zones of Stanitsa Alexeyevskaya & surroundings. */
export const ALEX_ZONES: readonly VillageZoneDef[] = [
  {
    id: 'tsaplino-lake',
    name: 'Озеро Цаплино',
    subtitle: 'Любимое место Рыбака · Восток станицы',
    emoji: '🐟',
    kind: 'lake',
    accentColor: '#0284c7',
    center: { lat: 50.2876, lon: 42.1948 },
    ring: ALEX_TSAPLINO_POLY,
    description:
      'Тихое станичное озеро на восточном краю Алексеевской. Рыбак знает здесь каждую камышовую заводь и всегда проверяет прочность льда в морозы.',
    fish: ['Карась', 'Щука', 'Краснопёрка'],
    archetypeIds: ['fisher'],
  },
  {
    id: 'chiganak-lake',
    name: 'Озеро Чиганак',
    subtitle: 'Пойменное озеро · Северо-запад',
    emoji: '🎣',
    kind: 'lake',
    accentColor: '#0ea5e9',
    center: { lat: 50.305, lon: 42.1626 },
    ring: [
      [42.1558, 50.3025], [42.1592, 50.3088], [42.1665, 50.3106],
      [42.1694, 50.3065], [42.1662, 50.3012], [42.1598, 50.2998], [42.1558, 50.3025],
    ],
    description:
      'Глубокое пойменное озеро-старица с богатой рыбой: сюда едут на зорьку за линём, крупным карпом и щукой.',
    fish: ['Карась', 'Линь', 'Краснопёрка', 'Карп', 'Щука'],
    archetypeIds: ['fisher'],
  },
  {
    id: 'buzuluk-beaches',
    name: 'Река Бузулук и пляжи',
    subtitle: 'Мост на Поклоновский · Пляж 1 · Остролучка 1 и 2',
    emoji: '🏖️',
    kind: 'river',
    accentColor: '#06b6d4',
    center: { lat: 50.2925, lon: 42.1748 },
    ring: [
      [42.1712, 50.2862], [42.1782, 50.2868], [42.1778, 50.2992],
      [42.1704, 50.2998], [42.1694, 50.2922], [42.1712, 50.2862],
    ],
    description:
      'Живописная излучина Бузулука у моста в сторону Поклоновского хутора: слева — Пляж 1 и лес, справа — Остролучка и на сгибе Остролучка 2.',
    fish: ['Краснопёрка', 'Плотва', 'Голавль', 'Язь', 'Щука', 'Окунь', 'Пескарь', 'Уклейка'],
    archetypeIds: ['beachgoer', 'fisher', 'forester'],
  },
  {
    id: 'pine-forest-south',
    name: 'Сосновый бор и поляна Иван-чая',
    subtitle: 'Выезд в Усть-Бузулук · Грибной лес',
    emoji: '🍄',
    kind: 'forest',
    accentColor: '#15803d',
    center: { lat: 50.2816, lon: 42.1828 },
    ring: [
      [42.1765, 50.2752], [42.1872, 50.2758], [42.1864, 50.2852],
      [42.1778, 50.2848], [42.1765, 50.2752],
    ],
    description:
      'Любимый сосновый лес на выезде к Усть-Бузулуку: после дождей Грибник зовёт сюда за маслятами, а летом на соседней опушке Куратор собирает душистый Иван-чай.',
    archetypeIds: ['mushroomer', 'curator', 'forester'],
  },
  {
    id: 'travyanoy-forest',
    name: 'Лес у Травяного',
    subtitle: 'Восточный массив · Охотничьи тропы',
    emoji: '🌲',
    kind: 'forest',
    accentColor: '#166534',
    center: { lat: 50.2958, lon: 42.2098 },
    ring: [
      [42.2022, 50.2912], [42.2175, 50.2918], [42.2168, 50.3016],
      [42.2028, 50.3005], [42.2022, 50.2912],
    ],
    description:
      'Тихий густой лес в стороне Травяного, куда обычно ходят охотники и где держит свои скрытные тропы местный Лесник.',
    archetypeIds: ['forester'],
  },
  {
    id: 'steppe-pasture',
    name: 'Степное поле выпаса',
    subtitle: 'Выпас коров и коз · Просторы степи',
    emoji: '🌾',
    kind: 'steppe',
    accentColor: '#ca8a04',
    center: { lat: 50.2832, lon: 42.2092 },
    ring: [
      [42.2008, 50.2768], [42.2195, 50.2772], [42.2188, 50.2896],
      [42.2005, 50.2888], [42.2008, 50.2768],
    ],
    description:
      'Тёплая донская степь за станицей: здесь пасутся коровы, а раньше паслись и козы. Пастух выходит на выпас по утренней и вечерней прохладе.',
    schedule: 'Выпас: 06:00–11:30 · 16:00–20:00',
    archetypeIds: ['shepherd'],
  },
  {
    id: 'severny-district',
    name: 'Посёлок Северный',
    subtitle: 'Отдельный микрорайон · Север станицы',
    emoji: '🏘️',
    kind: 'district',
    accentColor: '#8b5cf6',
    center: { lat: 50.3015, lon: 42.1932 },
    ring: [
      [42.1878, 50.2982], [42.1995, 50.2986], [42.2002, 50.3046],
      [42.1882, 50.3042], [42.1878, 50.2982],
    ],
    description:
      'Отдельный уютный жилой микрорайон на севере Алексеевской — с тихими улочками, огородами и видом на северные рощи.',
    archetypeIds: ['curator', 'runner'],
  },
  {
    id: 'ust-buzuluk-exit',
    name: 'Выезд в Усть-Бузулук',
    subtitle: 'Церковь · Кладбище · Стройматериалы',
    emoji: '⛪',
    kind: 'exit',
    accentColor: '#d97706',
    center: { lat: 50.2792, lon: 42.1892 },
    ring: [
      [42.1852, 50.2752], [42.1945, 50.2756], [42.1938, 50.2836],
      [42.1855, 50.2832], [42.1852, 50.2752],
    ],
    description:
      'Южный выезд из станицы: единственная церковь, тихое кладбище и торговые ларьки стройматериалов для дома.',
    schedule: 'Стройматериалы: Пн–Сб 08:00–18:00, Вс 09:00–15:00',
    archetypeIds: ['mushroomer'],
  },
  {
    id: 'yaminsky-exit',
    name: 'Выезд в Яминский хутор',
    subtitle: 'ПМК · Газпром · АЗС · РЭС · Фермеры (РАО)',
    emoji: '🚜',
    kind: 'exit',
    accentColor: '#ea580c',
    center: { lat: 50.3065, lon: 42.2085 },
    ring: [
      [42.1955, 50.2985], [42.2215, 50.3025], [42.2212, 50.3142],
      [42.1995, 50.3095], [42.1955, 50.2985],
    ],
    description:
      'Северо-восточная дорога к Яминскому хутору: промзона ПМК и Газпром, круглосуточная бензоколонка, РЭС и фермерские постройки (РАО).',
    schedule: 'АЗС: круглосуточно (24/7)',
    archetypeIds: [],
  },
  {
    id: 'center-square',
    name: 'Центр станицы',
    subtitle: 'ДК · Сцена · Памятники · Магазины · МФЦ и ГАИ',
    emoji: '🏛️',
    kind: 'center',
    accentColor: '#f59e0b',
    center: { lat: 50.2908, lon: 42.1858 },
    ring: [
      [42.1818, 50.2886], [42.1895, 50.2886], [42.1895, 50.2938],
      [42.1818, 50.2938], [42.1818, 50.2886],
    ],
    description:
      'Сердце Алексеевской: Дом Культуры со сценой и трибуной, памятники Петру I и Казакам, магазины Хопёр, Магнит, Емельяновы, Почта, Ozon, школа, МФЦ и ГАИ.',
    archetypeIds: ['runner', 'curator'],
  },
];

/** Detailed local landmarks of Stanitsa Alexeyevskaya (OSM-anchored + local knowledge). */
export const ALEX_LANDMARKS: readonly VillageLandmarkDef[] = [
  // Key famous & nature landmarks (visible at zoom 1.0)
  makeLandmark({
    id: 'traffic-light',
    title: 'Единственный светофор',
    subtitle: 'Главный ориентир станицы · Красногвардейская',
    emoji: '🚦',
    lat: 50.29488,
    lon: 42.18678,
    category: 'civic',
    accentColor: '#ef4444',
    minZoom: 0.7,
    description:
      'Легендарный единственный светофор в станице Алексеевской — его знает абсолютно каждый местный житель и гость!',
    badges: ['Единственный в станице', 'Главный перекрёсток'],
  }),
  makeLandmark({
    id: 'poklonovsky-bridge',
    title: 'Мост на Поклоновский хутор',
    subtitle: 'Река Бузулук · Западный выезд',
    emoji: '🌉',
    lat: 50.28956,
    lon: 42.17587,
    category: 'water',
    accentColor: '#0284c7',
    minZoom: 0.7,
    description:
      'Мост через Бузулук в сторону Поклоновского хутора. По левую сторону — Пляж 1 и лес, по правую — Остролучка и Остролучка 2 на сгибе реки.',
    fish: ['Краснопёрка', 'Плотва', 'Голавль', 'Язь', 'Щука', 'Окунь', 'Пескарь', 'Уклейка'],
  }),
  makeLandmark({
    id: 'beach-1',
    title: 'Пляж 1 и прибрежный лес',
    subtitle: 'По левую сторону от моста · Бузулук',
    emoji: '🏖️',
    lat: 50.2878,
    lon: 42.1752,
    category: 'beach',
    accentColor: '#06b6d4',
    minZoom: 0.9,
    description:
      'Первый пляж у моста на левой стороне Бузулука. Рядом тянется прохладный прибрежный лес, где летом неподалёку держится скрытный Лесник.',
  }),
  makeLandmark({
    id: 'ostroluchka-1',
    title: 'Остролучка',
    subtitle: 'Купальный пляж · Правая сторона моста',
    emoji: '🏊',
    lat: 50.2928,
    lon: 42.1753,
    category: 'beach',
    accentColor: '#0ea5e9',
    minZoom: 0.95,
    description:
      'Популярное летнее место для купания по правую сторону от моста. Сюда Пляжник зовёт в жаркие дни!',
  }),
  makeLandmark({
    id: 'ostroluchka-2',
    title: 'Остролучка 2 (на сгибе)',
    subtitle: 'Излучина Бузулука · Дальний пляж',
    emoji: '🌊',
    lat: 50.2966,
    lon: 42.1731,
    category: 'beach',
    accentColor: '#0284c7',
    minZoom: 1.05,
    description:
      'Если пройти дальше за Остролучку вдоль реки — прямо на живописном сгибе Бузулука открывается Остролучка 2.',
  }),
  makeLandmark({
    id: 'lake-tsaplino',
    title: 'Озеро Цаплино',
    subtitle: 'Рыбное озеро · Восток станицы',
    emoji: '🐟',
    lat: 50.2876,
    lon: 42.1948,
    category: 'water',
    accentColor: '#0284c7',
    minZoom: 0.7,
    description:
      'Любимое озеро Рыбака. Тихая гладь в камышах, отличный клёв летом и коварный первый лёд по зиме.',
    fish: ['Карась', 'Щука', 'Краснопёрка'],
  }),
  makeLandmark({
    id: 'lake-chiganak',
    title: 'Озеро Чиганак',
    subtitle: 'Пойменное озеро-старица',
    emoji: '🏞️',
    lat: 50.305,
    lon: 42.1626,
    category: 'water',
    accentColor: '#0369a1',
    minZoom: 0.7,
    description:
      'Большое пойменное озеро Чиганак — славится тихими зорьками, линём, карпом и крупной щукой.',
    fish: ['Карась', 'Линь', 'Краснопёрка', 'Карп', 'Щука'],
  }),
  makeLandmark({
    id: 'church-michael',
    title: 'Церковь Михаила Архангела',
    subtitle: 'Единственная церковь · Выезд в Усть-Бузулук',
    emoji: '⛪',
    lat: 50.2804,
    lon: 42.1886,
    category: 'exit',
    accentColor: '#f59e0b',
    minZoom: 0.7,
    description:
      'Единственная церковь в станице Алексеевской на южном выезде в сторону Усть-Бузулука.',
    badges: ['Единственная в станице'],
  }),
  makeLandmark({
    id: 'cemetery-south',
    title: 'Кладбище',
    subtitle: 'Южный выезд в сторону Усть-Бузулука',
    emoji: '🕯️',
    lat: 50.27787,
    lon: 42.18843,
    category: 'exit',
    accentColor: '#64748b',
    minZoom: 1.1,
    description: 'Станичное кладбище на выезде из Алексеевской в сторону Усть-Бузулука.',
  }),
  makeLandmark({
    id: 'building-materials-stalls',
    title: 'Ларьки стройматериалов',
    subtitle: 'Выезд в Усть-Бузулук · Всё для дома',
    emoji: '🧱',
    lat: 50.2822,
    lon: 42.1892,
    category: 'shop',
    accentColor: '#d97706',
    minZoom: 1.05,
    hours: 'Пн–Сб 08:00–18:00 · Вс 09:00–15:00',
    description:
      'Торговые ларьки на выезде к Усть-Бузулуку, где берут пиломатериалы, цемент и всё необходимое для ремонта и стройки дома.',
  }),
  makeLandmark({
    id: 'pine-forest-mushrooms',
    title: 'Сосновый лес (грибной)',
    subtitle: 'Выезд в Усть-Бузулук · Тихая охота',
    emoji: '🍄',
    lat: 50.2819,
    lon: 42.183,
    category: 'forest',
    accentColor: '#15803d',
    minZoom: 0.7,
    description:
      'Хвойный сосновый бор у выезда в Усть-Бузулук: главное грибное место станицы после тёплых дождей.',
  }),
  makeLandmark({
    id: 'ivan-tea-glade',
    title: 'Поляна Иван-чая',
    subtitle: 'Опушка у соснового леса · Летний сбор',
    emoji: '🍵',
    lat: 50.2788,
    lon: 42.1812,
    category: 'forest',
    accentColor: '#10b981',
    minZoom: 0.95,
    description:
      'Солнечная опушка рядом с сосновым лесом, где летом цветёт Иван-чай. Местный куратор знает, когда лист набирает лучший аромат.',
  }),
  makeLandmark({
    id: 'travyanoy-woods',
    title: 'Лес у Травяного',
    subtitle: 'Охотничий лес · Восточная окраина',
    emoji: '🦌',
    lat: 50.2958,
    lon: 42.2098,
    category: 'forest',
    accentColor: '#166534',
    minZoom: 0.7,
    description:
      'Массив леса в сторону Травяного — сюда чаще ходят охотники, а на тропах можно встретить скрытного Лесника.',
  }),
  makeLandmark({
    id: 'steppe-field',
    title: 'Степное поле (выпас)',
    subtitle: 'Пасутся коровы и козы · Пастух',
    emoji: '🐄',
    lat: 50.2832,
    lon: 42.2092,
    category: 'steppe',
    accentColor: '#ca8a04',
    minZoom: 0.75,
    hours: 'Выпас: 06:00–11:30 и 16:00–20:00',
    description:
      'Открытая степь на юго-востоке станицы, где пасутся стада коров, а когда-то паслись и козы.',
  }),
  makeLandmark({
    id: 'stadium',
    title: 'Стадион',
    subtitle: 'Тренировки Спортсмена · Восточнее центра',
    emoji: '🏟️',
    lat: 50.2928,
    lon: 42.19265,
    category: 'sport',
    accentColor: '#10b981',
    minZoom: 0.75,
    description:
      'Станичный стадион и футбольное поле — стартовая точка пробежек местного Спортсмена.',
  }),
  makeLandmark({
    id: 'severny-microdistrict',
    title: 'Посёлок Северный',
    subtitle: 'Отдельный микрорайон',
    emoji: '🏘️',
    lat: 50.3016,
    lon: 42.193,
    category: 'center',
    accentColor: '#8b5cf6',
    minZoom: 0.75,
    description:
      'Отдельный жилой микрорайон на севере Алексеевской со своими тихими улочками и садами.',
  }),
  // Center landmarks (cluster nicely, progressively visible as user zooms into center)
  makeLandmark({
    id: 'culture-house',
    title: 'Дом Культуры',
    subtitle: 'Центр · ул. Ленина, 37',
    emoji: '🎭',
    lat: 50.29103,
    lon: 42.18561,
    category: 'center',
    accentColor: '#ec4899',
    minZoom: 0.85,
    description:
      'Главный культурный центр станицы — концерты, праздники и встречи жителей.',
  }),
  makeLandmark({
    id: 'stage-tribune',
    title: 'Сцена и трибуна',
    subtitle: 'Центральный парк · Площадь праздников',
    emoji: '🎪',
    lat: 50.29105,
    lon: 42.18625,
    category: 'center',
    accentColor: '#f43f5e',
    minZoom: 1.3,
    description:
      'Уличная сцена и собранная трибуна в центре станицы — сердце всех станичных праздников.',
  }),
  makeLandmark({
    id: 'monument-cossacks',
    title: 'Памятник Казакам',
    subtitle: 'Центр · Исторический монумент',
    emoji: '⚔️',
    lat: 50.29008,
    lon: 42.18692,
    category: 'center',
    accentColor: '#b45309',
    minZoom: 1.2,
    description: 'Памятник донским казакам в центре станицы Алексеевской.',
  }),
  makeLandmark({
    id: 'monument-peter1',
    title: 'Памятник Петру I',
    subtitle: 'Центральный сквер',
    emoji: '👑',
    lat: 50.29142,
    lon: 42.18585,
    category: 'center',
    accentColor: '#d97706',
    minZoom: 1.35,
    description: 'Памятник Петру I в центральной части станицы рядом с парком и ДК.',
  }),
  makeLandmark({
    id: 'bus-stop-station',
    title: 'Остановка / Автостанция',
    subtitle: 'Центр · Рейсы по району и области',
    emoji: '🚌',
    lat: 50.28954,
    lon: 42.18745,
    category: 'civic',
    accentColor: '#0ea5e9',
    minZoom: 1.15,
    description: 'Алексеевская автостанция и главная остановка в центре станицы.',
  }),
  makeLandmark({
    id: 'post-office',
    title: 'Почта',
    subtitle: 'Советский пер., 22',
    emoji: '📮',
    lat: 50.29009,
    lon: 42.18648,
    category: 'civic',
    accentColor: '#2563eb',
    minZoom: 1.5,
    description: 'Отделение почтовой связи в центре Алексеевской.',
  }),
  makeLandmark({
    id: 'ozon-pickup',
    title: 'Пункт выдачи Ozon',
    subtitle: 'Центр · Посылки и заказы',
    emoji: '📦',
    lat: 50.29018,
    lon: 42.18678,
    category: 'shop',
    accentColor: '#3b82f6',
    minZoom: 1.55,
    hours: 'Ежедневно 09:00–21:00',
    description: 'Пункт выдачи заказов Ozon в самом центре станицы.',
  }),
  makeLandmark({
    id: 'school-alex',
    title: 'Алексеевская школа (СОШ)',
    subtitle: 'ул. Ленина, 44А',
    emoji: '🏫',
    lat: 50.29289,
    lon: 42.18316,
    category: 'civic',
    accentColor: '#8b5cf6',
    minZoom: 1.15,
    description: 'Алексеевская средняя общеобразовательная школа.',
  }),
  makeLandmark({
    id: 'mfc-admin',
    title: 'Администрация и МФЦ',
    subtitle: 'Муниципальные здания · ул. Ленина, 39',
    emoji: '🏛️',
    lat: 50.29126,
    lon: 42.18488,
    category: 'civic',
    accentColor: '#475569',
    minZoom: 1.2,
    hours: 'Пн–Пт 08:00–17:00',
    description:
      'Администрация Алексеевского района, МФЦ, ЗАГС и муниципальные учреждения в центре.',
  }),
  makeLandmark({
    id: 'gai-gibdd',
    title: 'ГАИ / ГИБДД и МВД',
    subtitle: 'Советский пер., 18',
    emoji: '🚓',
    lat: 50.29022,
    lon: 42.18775,
    category: 'civic',
    accentColor: '#1d4ed8',
    minZoom: 1.35,
    description: 'Отделение ГИБДД (ГАИ) и отдел полиции на Советском переулке.',
  }),
  makeLandmark({
    id: 'magnit-shop',
    title: 'Магнит',
    subtitle: 'Супермаркет · Центр',
    emoji: '🛒',
    lat: 50.2903,
    lon: 42.18415,
    category: 'shop',
    accentColor: '#dc2626',
    minZoom: 1.3,
    hours: 'Ежедневно 08:00–22:00',
    description: 'Центральный продуктовый супермаркет Магнит.',
  }),
  makeLandmark({
    id: 'khoper-shop',
    title: 'Магазин «Хопёр»',
    subtitle: 'Центр станицы',
    emoji: '🏪',
    lat: 50.29065,
    lon: 42.18525,
    category: 'shop',
    accentColor: '#f97316',
    minZoom: 1.45,
    description: 'Знакомый местным магазин «Хопёр» в центральной части станицы.',
  }),
  makeLandmark({
    id: 'emelyanovy-barber',
    title: 'Емельяновы и Парикмахерская',
    subtitle: 'Центр · Торговый ряд',
    emoji: '💈',
    lat: 50.29055,
    lon: 42.18458,
    category: 'shop',
    accentColor: '#a855f7',
    minZoom: 1.6,
    description: 'Магазин «Емельяновы» и парикмахерская рядом в центре Алексеевской.',
  }),
  makeLandmark({
    id: 'kb-shop',
    title: 'Красное&Белое',
    subtitle: 'Центр станицы',
    emoji: '🛍️',
    lat: 50.28988,
    lon: 42.18518,
    category: 'shop',
    accentColor: '#e11d48',
    minZoom: 1.65,
    hours: 'Ежедневно 09:00–22:00',
    description: 'Магазин «Красное&Белое» в центре.',
  }),
  makeLandmark({
    id: 'bristol-shop',
    title: 'Бристоль',
    subtitle: 'Центр станицы',
    emoji: '🧃',
    lat: 50.28982,
    lon: 42.18592,
    category: 'shop',
    accentColor: '#ef4444',
    minZoom: 1.65,
    hours: 'Ежедневно 09:00–22:00',
    description: 'Магазин «Бристоль» в центре станицы.',
  }),
  makeLandmark({
    id: 'belyakin-bakery',
    title: 'Пекарня Белякина',
    subtitle: 'Свежий хлеб и выпечка',
    emoji: '🥖',
    lat: 50.2932,
    lon: 42.1869,
    category: 'shop',
    accentColor: '#d97706',
    minZoom: 1.15,
    hours: 'Ежедневно 07:30–19:00',
    description: 'Знаменитая местная пекарня Белякина — аромат свежего хлеба разносится по всей улице.',
  }),
  // North-East exit to Yaminsky hamlet
  makeLandmark({
    id: 'pmk-gazprom',
    title: 'ПМК и Газпром',
    subtitle: 'Северо-восток · Выезд к Яминскому',
    emoji: '🏭',
    lat: 50.2998,
    lon: 42.1965,
    category: 'exit',
    accentColor: '#0284c7',
    minZoom: 1.0,
    description: 'Промзона ПМК и участок Газпрома на выезде в сторону Яминского хутора.',
  }),
  makeLandmark({
    id: 'gas-station-yaminsky',
    title: 'Бензоколонка (Лукойл)',
    subtitle: 'Выезд в Яминский хутор',
    emoji: '⛽',
    lat: 50.30727,
    lon: 42.21263,
    category: 'exit',
    accentColor: '#dc2626',
    minZoom: 0.85,
    hours: 'Круглосуточно (24/7)',
    description: 'Автозаправка на трассе при выезде в сторону Яминского хутора.',
  }),
  makeLandmark({
    id: 'res-electric',
    title: 'РЭС',
    subtitle: 'Районные электросети · Выезд в Яминский',
    emoji: '⚡',
    lat: 50.3052,
    lon: 42.2082,
    category: 'exit',
    accentColor: '#eab308',
    minZoom: 1.1,
    description: 'Алексеевские районные электрические сети (РЭС) на выезде к Яминскому.',
  }),
  makeLandmark({
    id: 'rao-farm-buildings',
    title: 'Фермерские здания (РАО)',
    subtitle: 'Выезд в Яминский хутор',
    emoji: '🚜',
    lat: 50.3128,
    lon: 42.2135,
    category: 'exit',
    accentColor: '#ea580c',
    minZoom: 1.05,
    description: 'Фермерские и хозяйственные здания (РАО) на дороге к Яминскому хутору.',
  }),
];

/** Seven local archetypes anchored to their real territories (Stage 1 placement; Stage 2 adds reactive rules). */
export const ALEX_ARCHETYPES: readonly VillageArchetypeDef[] = [
  {
    id: 'mushroomer',
    name: 'Грибник',
    role: 'Проводник по сосновому бору',
    emoji: '🍄',
    accentColor: '#15803d',
    lat: 50.2824,
    lon: 42.1818,
    zoneIds: ['pine-forest-south'],
    bio: 'Знает все грибные полянки в сосновом лесу на выезде в Усть-Бузулук.',
    activeHint: 'Этап 2: позовёт в сосновый лес после дождя за маслятами и белыми.',
  },
  {
    id: 'curator',
    name: 'Местный куратор',
    role: 'Хранитель обычаев, чая и огорода',
    emoji: '🍵',
    accentColor: '#10b981',
    lat: 50.2794,
    lon: 42.1846,
    zoneIds: ['pine-forest-south', 'severny-district', 'center-square'],
    bio: 'Живёт в станице очень давно, бережёт местные обычаи, ухаживает за огородом и собирает Иван-чай у бора.',
    activeHint: 'Этап 2: летом откроет сезон сборки Иван-чая и огородных дел.',
  },
  {
    id: 'beachgoer',
    name: 'Пляжник',
    role: 'Завсегдатай Бузулука и Остролучки',
    emoji: '🏖️',
    accentColor: '#06b6d4',
    lat: 50.2922,
    lon: 42.1762,
    zoneIds: ['buzuluk-beaches'],
    bio: 'Обитает у моста на Поклоновский: Пляж 1, Остролучка и Остролучка 2 на сгибе реки.',
    activeHint: 'Этап 2: откликнется в жаркую летнюю погоду и позовёт купаться на речку.',
  },
  {
    id: 'forester',
    name: 'Лесник',
    role: 'Скрытный хранитель лесных троп',
    emoji: '🌲',
    accentColor: '#166534',
    lat: 50.2952,
    lon: 42.2082,
    zoneIds: ['travyanoy-forest', 'pine-forest-south', 'buzuluk-beaches'],
    stealth: true,
    bio: 'Скрытный архетип: появляется только когда вы заходите в лес. Летом держится в лесу рядом с Пляжником и у Травяного.',
    activeHint: 'Скрытный режим уже активен: наведите курсор на лес, чтобы обнаружить Лесника.',
  },
  {
    id: 'runner',
    name: 'Спортсмен',
    role: 'Бегун по станице и стадиону',
    emoji: '🏃',
    accentColor: '#f97316',
    lat: 50.2932,
    lon: 42.1912,
    zoneIds: ['center-square', 'severny-district'],
    bio: 'Нет-нет да выбежит на утреннюю или вечернюю тренировку от стадиона через центр и Северный.',
    activeHint: 'Этап 2: будет периодически выходить на пробежку в хорошую погоду.',
  },
  {
    id: 'fisher',
    name: 'Рыбак',
    role: 'Знаток Цаплино, Чиганака и Бузулука',
    emoji: '🎣',
    accentColor: '#0284c7',
    lat: 50.2882,
    lon: 42.1942,
    zoneIds: ['tsaplino-lake', 'chiganak-lake', 'buzuluk-beaches'],
    bio: 'Знает все рыбные места вокруг станицы: где берёт карась, линь, голавль и щука.',
    activeHint: 'Этап 2: летом подскажет лучший клёв, а зимой предупредит детей про тонкий лёд!',
  },
  {
    id: 'shepherd',
    name: 'Пастух',
    role: 'Хозяин степного выпаса',
    emoji: '🐄',
    accentColor: '#ca8a04',
    lat: 50.2836,
    lon: 42.2078,
    zoneIds: ['steppe-pasture'],
    bio: 'Выводит коров в степь за станицей, где раньше паслись и козы.',
    scheduleNote: 'Выпас: 06:00–11:30 · 16:00–20:00',
    activeHint: 'Этап 2: будет выходить в степь по расписанию выпаса и прятать стадо в грозу.',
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
    snippet: 'Легендарный перекрёсток, по которому в Алексеевской ориентируются все: и местные, и гости.',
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
    linkedIds: ['demo-alex-tsaplino'],
  },
  {
    id: 'demo-alex-tsaplino',
    note: null,
    isDemo: true,
    lat: 50.2876,
    lon: 42.1948,
    placeLabel: 'Озеро Цаплино',
    country: 'Россия',
    title: 'Утренний клёв на Цаплино: карась, щука и краснопёрка',
    snippet: 'Любимое озеро Рыбака. Кликните «📍 Точка», чтобы оставить свою историю или событие прямо на карте станицы!',
    emoji: '🎣',
    category: 'Природа',
    color: '#0284c7',
    accentBg: '#e0f2fe',
    actorName: 'Рыбак',
    dateKey: null,
    sortKey: '0031',
    shortDateLabel: '',
    monthIndex: null,
    dateLabel: 'Алексеевская · Демо',
    tags: ['цаплино', 'рыбалка'],
    linkedIds: ['demo-alex-pine'],
  },
  {
    id: 'demo-alex-pine',
    note: null,
    isDemo: true,
    lat: 50.2819,
    lon: 42.183,
    placeLabel: 'Сосновый бор · Усть-Бузулук',
    country: 'Россия',
    title: 'Грибной сосновый лес и летняя поляна Иван-чая',
    snippet: 'После дождя сюда зовёт Грибник, а летом рядом Местный куратор собирает душистый Иван-чай.',
    emoji: '🍄',
    category: 'Лес',
    color: '#15803d',
    accentBg: '#dcfce7',
    actorName: 'Грибник',
    dateKey: null,
    sortKey: '0032',
    shortDateLabel: '',
    monthIndex: null,
    dateLabel: 'Алексеевская · Демо',
    tags: ['лес', 'грибы', 'иван-чай'],
    linkedIds: [],
  },
];

export const ALEXEYEVSKAYA_VILLAGE_DEF: GlobeDistrictDef = {
  id: 'alexeyevskaya',
  name: 'Ст. Алексеевская',
  cityLabel: 'Волгоградская обл. · р. Бузулук',
  kind: 'village',
  kindLabel: 'Деревушка 2D + Погода',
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
