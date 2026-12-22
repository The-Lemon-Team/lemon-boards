import { Vec3, latLonToVec3, subdivideGeoPolygon } from './globe-math.utils';
import { CONTINENT_LAND_COORDS } from './globe-world-data';

export interface CartoonCountryDef {
  id: string;
  name: string;
  flag: string;
  colorIndex: number;
  center: readonly [number, number]; // [lon, lat]
  coords: ReadonlyArray<readonly [number, number]>;
}

export interface CartoonCountry extends CartoonCountryDef {
  vectors: Vec3[];
  centerVec: Vec3;
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
}

/**
 * Refined world country polygons [lon, lat] with shared regional borders.
 * Clipped strictly against the high-detail continent silhouettes at render time
 * so coastlines stay crisp while internal political borders remain realistic.
 */
const RAW_COUNTRIES: readonly CartoonCountryDef[] = [
  // North & Central America
  {
    id: 'canada',
    name: 'Канада',
    flag: '🇨🇦',
    colorIndex: 1,
    center: [-102, 57],
    coords: [
      [-141, 72], [-84, 74], [-53, 62], [-53, 45], [-67, 45], [-71, 45], [-76, 44],
      [-83, 42.2], [-89, 48], [-95.1, 49], [-125, 49], [-131, 54.5], [-141, 60.2],
    ],
  },
  {
    id: 'usa',
    name: 'США',
    flag: '🇺🇸',
    colorIndex: 0,
    center: [-98, 39],
    coords: [
      [-125, 49], [-95.1, 49], [-89, 48], [-83, 42.2], [-76, 44], [-71, 45], [-66.5, 45],
      [-66, 40], [-76, 24], [-97.2, 25.9], [-100, 29], [-104.5, 29.5], [-106.5, 31.8],
      [-111, 31.3], [-117.1, 32.5], [-125, 40],
    ],
  },
  {
    id: 'alaska',
    name: 'США (Аляска)',
    flag: '🇺🇸',
    colorIndex: 0,
    center: [-152, 64],
    coords: [[-170, 72], [-141, 72], [-141, 58], [-170, 54]],
  },
  {
    id: 'mexico',
    name: 'Мексика',
    flag: '🇲🇽',
    colorIndex: 3,
    center: [-102, 23],
    coords: [
      [-117.1, 32.5], [-111, 31.3], [-106.5, 31.8], [-104.5, 29.5], [-100, 29],
      [-97.2, 25.9], [-86.5, 22], [-87.5, 17.8], [-91.2, 17.8], [-92.3, 14.5], [-116, 22],
    ],
  },
  {
    id: 'costa-rica-ca',
    name: 'Центр. Америка и Коста-Рика',
    flag: '🇨🇷',
    colorIndex: 4,
    center: [-84.5, 11.5],
    coords: [[-92.3, 14.5], [-91.2, 17.8], [-87.5, 17.8], [-82, 16], [-77.3, 8.5], [-79, 7], [-86, 9], [-92.5, 13.5]],
  },
  {
    id: 'cuba',
    name: 'Куба',
    flag: '🇨🇺',
    colorIndex: 2,
    center: [-79.5, 21.6],
    coords: [[-85.5, 23.6], [-73.8, 23.6], [-73.8, 19.3], [-85.5, 19.3]],
  },
  {
    id: 'greenland',
    name: 'Гренландия',
    flag: '🇬🇱',
    colorIndex: 5,
    center: [-42, 72],
    coords: [[-72, 84], [-14, 84], [-14, 59], [-72, 59]],
  },
  {
    id: 'iceland',
    name: 'Исландия',
    flag: '🇮🇸',
    colorIndex: 5,
    center: [-19, 65],
    coords: [[-25, 67], [-13, 67], [-13, 63], [-25, 63]],
  },

  // South America
  {
    id: 'colombia',
    name: 'Колумбия',
    flag: '🇨🇴',
    colorIndex: 2,
    center: [-73.5, 4],
    coords: [[-79.5, 12], [-71.5, 12.2], [-70, 7], [-67, 1.5], [-70, -4], [-76, 0.5], [-79.5, 2]],
  },
  {
    id: 'venezuela',
    name: 'Венесуэла',
    flag: '🇻🇪',
    colorIndex: 3,
    center: [-66, 7.5],
    coords: [[-71.5, 12.2], [-60, 11], [-60, 4.5], [-64, 1], [-67, 1.5], [-70, 7]],
  },
  {
    id: 'guianas',
    name: 'Гайана и Суринам',
    flag: '🇬🇾',
    colorIndex: 4,
    center: [-56, 4.5],
    coords: [[-60, 10], [-51.5, 6], [-52.5, 1.5], [-60, 1.5]],
  },
  {
    id: 'brazil',
    name: 'Бразилия',
    flag: '🇧🇷',
    colorIndex: 0,
    center: [-52, -11],
    coords: [
      [-70, 1.5], [-64, 1], [-60, 4.5], [-52.5, 1.5], [-51.5, 5], [-34, -4],
      [-37, -23], [-53.3, -33.8], [-57.6, -30.2], [-54.5, -25.5], [-58, -20],
      [-60.5, -14], [-65.5, -10], [-70, -11], [-73.8, -7.5], [-70, -4],
    ],
  },
  {
    id: 'peru',
    name: 'Перу',
    flag: '🇵🇪',
    colorIndex: 3,
    center: [-75, -10],
    coords: [[-81.5, -1], [-76, 0.5], [-70, -4], [-73.8, -7.5], [-69, -12.5], [-69.5, -17.5], [-71, -18.5], [-81.5, -6]],
  },
  {
    id: 'bolivia',
    name: 'Боливия',
    flag: '🇧🇴',
    colorIndex: 1,
    center: [-64.5, -16.8],
    coords: [[-69, -12.5], [-65.5, -10], [-60.5, -14], [-58, -20], [-62.5, -22.5], [-68.5, -22.8], [-69.5, -17.5]],
  },
  {
    id: 'chile',
    name: 'Чили',
    flag: '🇨🇱',
    colorIndex: 2,
    center: [-71.5, -34],
    coords: [[-71, -18.5], [-68.5, -22.8], [-69.5, -33], [-71.5, -42], [-73, -51], [-68.5, -55], [-76, -55], [-76, -18.5]],
  },
  {
    id: 'argentina',
    name: 'Аргентина и Уругвай',
    flag: '🇦🇷',
    colorIndex: 4,
    center: [-64, -36],
    coords: [
      [-68.5, -22.8], [-62.5, -22.5], [-58, -20], [-54.5, -25.5], [-57.6, -30.2],
      [-53.3, -33.8], [-58, -42], [-66, -55], [-68.5, -55], [-73, -51],
      [-71.5, -42], [-69.5, -33],
    ],
  },

  // Western & Northern Europe
  {
    id: 'uk',
    name: 'Великобритания',
    flag: '🇬🇧',
    colorIndex: 4,
    center: [-2, 54],
    coords: [[-6.5, 59], [2.2, 59], [2.2, 49.5], [-6.5, 49.5]],
  },
  {
    id: 'ireland',
    name: 'Ирландия',
    flag: '🇮🇪',
    colorIndex: 0,
    center: [-8.2, 53.3],
    coords: [[-11, 55.6], [-5.8, 55.6], [-5.8, 51.2], [-11, 51.2]],
  },
  {
    id: 'portugal',
    name: 'Португалия',
    flag: '🇵🇹',
    colorIndex: 1,
    center: [-8.2, 39.6],
    coords: [[-10, 42.2], [-6.5, 42], [-7.2, 37], [-10, 36.8]],
  },
  {
    id: 'spain',
    name: 'Испания',
    flag: '🇪🇸',
    colorIndex: 3,
    center: [-3.5, 40.2],
    coords: [[-9.5, 43.8], [-1.8, 43.4], [3.3, 42.5], [1, 36], [-7.2, 35.5], [-6.5, 42], [-9.5, 42.2]],
  },
  {
    id: 'france',
    name: 'Франция',
    flag: '🇫🇷',
    colorIndex: 2,
    center: [2.4, 46.6],
    coords: [[-5.2, 48.5], [2.5, 51.1], [6, 49.6], [8.2, 49], [7.6, 47.6], [6, 46.2], [7.5, 43.7], [3.3, 42.5], [-1.8, 43.4]],
  },
  {
    id: 'benelux',
    name: 'Бельгия и Нидерланды',
    flag: '🇧🇪',
    colorIndex: 3,
    center: [4.8, 51.4],
    coords: [[2.5, 51.1], [4.8, 53.6], [7.1, 53.3], [6, 49.6]],
  },
  {
    id: 'switzerland',
    name: 'Швейцария',
    flag: '🇨🇭',
    colorIndex: 4,
    center: [8.2, 46.8],
    coords: [[6, 46.2], [7.6, 47.6], [10.4, 47.5], [10.4, 46.2], [8.5, 45.8]],
  },
  {
    id: 'germany',
    name: 'Германия',
    flag: '🇩🇪',
    colorIndex: 1,
    center: [10.4, 51.2],
    coords: [[7.1, 53.3], [8.5, 55], [14.2, 54.2], [14.8, 51], [12.2, 50.2], [13.8, 48.5], [12.9, 47.5], [10.4, 47.5], [7.6, 47.6], [6, 49.6]],
  },
  {
    id: 'italy',
    name: 'Италия',
    flag: '🇮🇹',
    colorIndex: 0,
    center: [12.6, 42.5],
    coords: [[7.5, 43.7], [6, 46.2], [8.5, 45.8], [10.4, 46.5], [13.7, 46.5], [14, 45.5], [19, 40], [16, 36.2], [8, 38.5]],
  },
  {
    id: 'austria',
    name: 'Австрия',
    flag: '🇦🇹',
    colorIndex: 2,
    center: [14.2, 47.6],
    coords: [[10.4, 47.5], [12.9, 47.5], [13.8, 48.5], [17, 48.6], [16.5, 46.8], [13.7, 46.5], [10.4, 46.5]],
  },
  {
    id: 'czech-hungary',
    name: 'Венгрия и Чехия',
    flag: '🇭🇺',
    colorIndex: 3,
    center: [18.5, 48.2],
    coords: [[12.2, 50.2], [14.8, 51], [19.5, 49.5], [22.8, 48.2], [20.5, 46], [16.5, 46.8], [17, 48.6], [13.8, 48.5]],
  },
  {
    id: 'poland',
    name: 'Польша',
    flag: '🇵🇱',
    colorIndex: 0,
    center: [19.2, 52.1],
    coords: [[14.2, 54.5], [19.5, 54.5], [23.6, 54], [24, 50.5], [22.8, 49.2], [19.5, 49.5], [14.8, 51]],
  },
  {
    id: 'norway',
    name: 'Норвегия',
    flag: '🇳🇴',
    colorIndex: 4,
    center: [9.5, 61.5],
    coords: [[4.5, 58], [11.5, 59], [12.5, 64], [18, 68.5], [29, 70.5], [26, 71.5], [14, 69], [4.5, 62]],
  },
  {
    id: 'sweden',
    name: 'Швеция',
    flag: '🇸🇪',
    colorIndex: 2,
    center: [15.8, 62],
    coords: [[11.5, 59], [13, 55.4], [17, 56], [19, 60.5], [24, 65.8], [21, 69], [18, 68.5], [12.5, 64]],
  },
  {
    id: 'finland',
    name: 'Финляндия',
    flag: '🇫🇮',
    colorIndex: 5,
    center: [26, 64],
    coords: [[21, 69], [28.5, 70], [30.5, 65.5], [28.2, 60.5], [22, 60], [21.5, 63.5], [24, 65.8]],
  },

  // Eastern Europe & Balkans
  {
    id: 'romania',
    name: 'Румыния',
    flag: '🇷🇴',
    colorIndex: 1,
    center: [25, 45.8],
    coords: [[20.5, 46], [22.8, 48.2], [26.8, 48.2], [28.2, 46.5], [29.6, 45.2], [28.5, 43.8], [22.6, 44.2]],
  },
  {
    id: 'moldova',
    name: 'Молдова',
    flag: '🇲🇩',
    colorIndex: 2,
    center: [28.5, 47.2],
    coords: [[26.8, 48.2], [28.5, 48.4], [30, 46.5], [28.2, 45.5]],
  },
  {
    id: 'bulgaria',
    name: 'Болгария',
    flag: '🇧🇬',
    colorIndex: 3,
    center: [25.4, 42.7],
    coords: [[22.4, 44.2], [28.5, 43.8], [28, 41.9], [26.2, 41.6], [22.4, 41.3]],
  },
  {
    id: 'balkans-greece',
    name: 'Греция и Балканы',
    flag: '🇬🇷',
    colorIndex: 4,
    center: [21, 41],
    coords: [[13.7, 46.5], [16.5, 46.8], [20.5, 46], [22.4, 44.2], [22.4, 41.3], [26.2, 41.6], [25, 36.5], [19, 38], [14, 45.5]],
  },
  {
    id: 'belarus-baltics',
    name: 'Беларусь и Прибалтика',
    flag: '🇧🇾',
    colorIndex: 2,
    center: [26.5, 55.2],
    coords: [[20.5, 55], [24, 59.8], [28, 59.5], [32.5, 53.5], [31, 51.8], [23.8, 51.5], [23.6, 54]],
  },
  {
    id: 'ukraine',
    name: 'Украина',
    flag: '🇺🇦',
    colorIndex: 3,
    center: [31.5, 49],
    coords: [
      [22.8, 49.2], [23.8, 51.5], [31, 51.8], [34.5, 52.2], [40.2, 49.5], [38, 47],
      [35, 45], [30.5, 46], [28.5, 48.4], [26.8, 48.2], [22.8, 48.2],
    ],
  },

  // Russia & Eurasia
  {
    id: 'russia',
    name: 'Россия',
    flag: '🇷🇺',
    colorIndex: 0,
    center: [92, 62],
    coords: [
      [28, 60.5], [30.5, 65.5], [28.5, 70], [45, 70], [105, 78], [178, 67], [168, 56],
      [155, 50], [141, 49], [135.5, 42.5], [130.8, 42.3], [131, 45], [127.5, 50],
      [119.5, 50], [104, 50.5], [87.5, 49.5], [81, 51.2], [73, 54.5], [61, 53.5],
      [51, 51.5], [47, 46], [47.5, 42], [40, 43.4], [36, 45.2], [38, 47],
      [40.2, 49.5], [34.5, 52.2], [32.5, 53.5], [28, 59.5],
    ],
  },
  {
    id: 'kazakhstan',
    name: 'Казахстан',
    flag: '🇰🇿',
    colorIndex: 2,
    center: [67, 48],
    coords: [
      [47, 46], [51, 51.5], [61, 53.5], [73, 54.5], [81, 51.2], [87.5, 49.5],
      [80.2, 42.2], [70, 41.5], [60, 44.5], [53, 41.5],
    ],
  },
  {
    id: 'central-asia',
    name: 'Средняя Азия',
    flag: '🇺🇿',
    colorIndex: 4,
    center: [64, 40],
    coords: [[53, 41.5], [60, 44.5], [70, 41.5], [80.2, 42.2], [74.5, 37.2], [62, 35.5], [54, 37.5]],
  },
  {
    id: 'turkey',
    name: 'Турция',
    flag: '🇹🇷',
    colorIndex: 3,
    center: [35, 39],
    coords: [[26, 41.6], [28, 41.9], [42, 41.6], [44.8, 39.5], [44.5, 37.2], [36, 36.2], [26, 36.5]],
  },
  {
    id: 'levant',
    name: 'Израиль, Ливан и Сирия',
    flag: '🇮🇱',
    colorIndex: 2,
    center: [36.5, 33.8],
    coords: [[34, 31], [35.5, 36.5], [42, 37.2], [39, 32.5], [35.5, 29.5]],
  },
  {
    id: 'iraq',
    name: 'Ирак',
    flag: '🇮🇶',
    colorIndex: 1,
    center: [43.5, 33.2],
    coords: [[39, 32.5], [42, 37.2], [44.5, 37.2], [47.5, 31], [48.5, 29.5], [44, 29.2], [39, 31.8]],
  },
  {
    id: 'saudi-arabia',
    name: 'Саудовская Аравия',
    flag: '🇸🇦',
    colorIndex: 3,
    center: [45, 24],
    coords: [[35, 29.5], [39, 31.8], [44, 29.2], [48.5, 29.5], [51.2, 24.5], [55.5, 22], [52, 18.5], [43, 16.5], [35, 27.5]],
  },
  {
    id: 'uae-gulf',
    name: 'ОАЭ, Катар и Оман',
    flag: '🇦🇪',
    colorIndex: 4,
    center: [55, 23.5],
    coords: [[50.8, 26.2], [56.5, 26.5], [60.2, 22], [53, 16], [52, 18.5], [55.5, 22], [51.2, 24.5]],
  },
  {
    id: 'yemen',
    name: 'Йемен',
    flag: '🇾🇪',
    colorIndex: 2,
    center: [47, 15.5],
    coords: [[43, 16.5], [52, 18.5], [53.5, 16], [43.2, 12.2]],
  },
  {
    id: 'iran',
    name: 'Иран',
    flag: '🇮🇷',
    colorIndex: 4,
    center: [53.5, 32.5],
    coords: [
      [44.5, 39.5], [49, 38.5], [54, 37.5], [61.2, 35.5], [61.5, 25], [56, 26.8],
      [48.5, 29.5], [47.5, 31], [44.5, 37.2],
    ],
  },
  {
    id: 'afghanistan',
    name: 'Афганистан',
    flag: '🇦🇫',
    colorIndex: 2,
    center: [66, 33.8],
    coords: [[61.2, 35.5], [62, 35.5], [74.5, 37.2], [71.5, 34], [66.5, 29.5], [61.5, 29.5]],
  },
  {
    id: 'pakistan',
    name: 'Пакистан',
    flag: '🇵🇰',
    colorIndex: 0,
    center: [69.5, 29.8],
    coords: [[61.5, 29.5], [66.5, 29.5], [71.5, 34], [75, 36.8], [75.5, 32], [71, 27], [68, 23.5], [61.5, 25]],
  },

  // South & East Asia
  {
    id: 'india',
    name: 'Индия',
    flag: '🇮🇳',
    colorIndex: 3,
    center: [79, 22],
    coords: [
      [68, 23.5], [71, 27], [75.5, 32], [78, 35.5], [81, 30], [88.5, 27.5],
      [97, 28], [94, 22], [89, 21.5], [85, 19], [77.5, 7.5], [72, 19],
    ],
  },
  {
    id: 'mongolia',
    name: 'Монголия',
    flag: '🇲🇳',
    colorIndex: 3,
    center: [103.5, 46.8],
    coords: [[87.5, 49.5], [104, 50.5], [119.5, 50], [119.5, 44.5], [106, 42], [90, 44.5]],
  },
  {
    id: 'china',
    name: 'Китай',
    flag: '🇨🇳',
    colorIndex: 1,
    center: [104, 35],
    coords: [
      [74.5, 37.2], [80.2, 42.2], [87.5, 49.5], [90, 44.5], [106, 42], [119.5, 44.5],
      [119.5, 50], [127.5, 50], [131, 45], [130.8, 42.3], [124.2, 39.8], [122.5, 31],
      [114.2, 22], [108, 21.5], [102, 22.5], [98, 24], [97, 28], [88.5, 27.5],
      [81, 30], [78, 35.5],
    ],
  },
  {
    id: 'north-korea',
    name: 'КНДР',
    flag: '🇰🇵',
    colorIndex: 2,
    center: [127, 40],
    coords: [[124.2, 39.8], [130.8, 42.3], [129, 38.2], [125, 37.8]],
  },
  {
    id: 'south-korea',
    name: 'Южная Корея',
    flag: '🇰🇷',
    colorIndex: 4,
    center: [127.8, 36.2],
    coords: [[125, 37.8], [129, 38.2], [130, 34.5], [125.8, 34.5]],
  },
  {
    id: 'japan',
    name: 'Япония',
    flag: '🇯🇵',
    colorIndex: 3,
    center: [138, 36.5],
    coords: [[129, 46], [146.5, 46], [146.5, 30.5], [129, 30.5]],
  },
  {
    id: 'myanmar',
    name: 'Мьянма',
    flag: '🇲🇲',
    colorIndex: 4,
    center: [96.2, 21],
    coords: [[92.2, 22], [97, 28], [101, 21.5], [99, 15], [98.5, 10], [94, 16]],
  },
  {
    id: 'thailand-indochina',
    name: 'Таиланд и Индокитай',
    flag: '🇹🇭',
    colorIndex: 0,
    center: [103, 15.5],
    coords: [[98.5, 10], [99, 15], [101, 21.5], [108.5, 21.5], [109.5, 12], [105, 8], [103.8, 1], [99.5, 5]],
  },
  {
    id: 'philippines',
    name: 'Филиппины',
    flag: '🇵🇭',
    colorIndex: 2,
    center: [122.5, 12.5],
    coords: [[118.5, 19.2], [127, 19.2], [127, 5], [118.5, 5]],
  },
  {
    id: 'indonesia',
    name: 'Индонезия',
    flag: '🇮🇩',
    colorIndex: 2,
    center: [113, -2.5],
    coords: [[94.5, 6.5], [141, 2], [141, -10.5], [94.5, -10.5]],
  },

  // Africa
  {
    id: 'morocco',
    name: 'Марокко',
    flag: '🇲🇦',
    colorIndex: 3,
    center: [-6.5, 32],
    coords: [[-13.5, 27.5], [-10, 36], [-2, 35.5], [-2, 30], [-8.5, 27.5]],
  },
  {
    id: 'algeria-tunisia',
    name: 'Алжир и Тунис',
    flag: '🇩🇿',
    colorIndex: 2,
    center: [3, 28.5],
    coords: [[-8.5, 27.5], [-2, 30], [-2, 36.8], [11.5, 37.5], [10, 30], [11.5, 23.5], [5, 19.5], [-5, 24.5]],
  },
  {
    id: 'libya',
    name: 'Ливия',
    flag: '🇱🇾',
    colorIndex: 4,
    center: [17.5, 27],
    coords: [[10, 33.5], [25, 32], [25, 20], [15, 22], [11.5, 23.5]],
  },
  {
    id: 'egypt',
    name: 'Египет',
    flag: '🇪🇬',
    colorIndex: 3,
    center: [30, 26.8],
    coords: [[25, 32], [35, 31.6], [37, 22], [25, 22]],
  },
  {
    id: 'sudan',
    name: 'Судан',
    flag: '🇸🇩',
    colorIndex: 1,
    center: [30, 15],
    coords: [[22.5, 22], [37.5, 22], [38.5, 15], [35, 9.5], [24, 9.5]],
  },
  {
    id: 'west-africa',
    name: 'Западная Африка',
    flag: '🇳🇬',
    colorIndex: 0,
    center: [1, 13],
    coords: [[-18, 27.5], [-5, 24.5], [5, 19.5], [14.5, 22], [22.5, 22], [24, 9.5], [15, 4], [9, 3], [-18, 4]],
  },
  {
    id: 'east-africa',
    name: 'Кения, Уганда и Эфиопия',
    flag: '🇰🇪',
    colorIndex: 2,
    center: [37, 3],
    coords: [[29.5, 9.5], [35, 9.5], [38.5, 15], [51.5, 12], [43, -5], [30, -5], [29.5, 4]],
  },
  {
    id: 'central-africa',
    name: 'Центр. Африка и Конго',
    flag: '🇨🇩',
    colorIndex: 4,
    center: [21, -4],
    coords: [[9, 4], [15, 4], [24, 9.5], [29.5, 4], [30, -5], [41, -11], [30, -15], [11, -16]],
  },
  {
    id: 'south-africa',
    name: 'Южная Африка',
    flag: '🇿🇦',
    colorIndex: 3,
    center: [24, -26],
    coords: [[11, -16], [30, -15], [41, -11], [35, -35], [14, -35]],
  },
  {
    id: 'madagascar',
    name: 'Мадагаскар',
    flag: '🇲🇬',
    colorIndex: 2,
    center: [47, -19],
    coords: [[43, -11], [51, -11], [51, -26], [43, -26]],
  },

  // Oceania & Antarctica
  {
    id: 'australia',
    name: 'Австралия',
    flag: '🇦🇺',
    colorIndex: 2,
    center: [134, -25],
    coords: [[112, -10], [155, -10], [155, -44], [112, -44]],
  },
  {
    id: 'new-zealand',
    name: 'Новая Зеландия',
    flag: '🇳🇿',
    colorIndex: 4,
    center: [173, -41],
    coords: [[165, -33.5], [180, -33.5], [180, -48], [165, -48]],
  },
  {
    id: 'antarctica',
    name: 'Антарктида',
    flag: '🧊',
    colorIndex: 5,
    center: [0, -80],
    coords: [
      [-180, -63], [-120, -63], [-60, -63], [0, -63], [60, -63], [120, -63],
      [179, -63], [179, -89], [120, -89], [60, -89], [0, -89], [-60, -89], [-120, -89],
    ],
  },
];

export const CARTOON_COUNTRIES: readonly CartoonCountry[] = RAW_COUNTRIES.map((c) => {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of c.coords) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return {
    ...c,
    vectors: subdivideGeoPolygon(c.coords, 5),
    centerVec: latLonToVec3(c.center[1], c.center[0]),
    minLon,
    maxLon,
    minLat,
    maxLat,
  };
});

function pointInLonLatPoly(
  lon: number,
  lat: number,
  poly: ReadonlyArray<readonly [number, number]>,
): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersects = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function isPointOnLand(lon: number, lat: number): boolean {
  for (const poly of CONTINENT_LAND_COORDS) {
    if (pointInLonLatPoly(lon, lat, poly)) return true;
  }
  return false;
}

/** Fast point-in-country lookup for hover highlighting and pin auto-tagging. */
export function findCountryAt(lat: number, lon: number, requireLand = true): CartoonCountry | null {
  if (requireLand && !isPointOnLand(lon, lat)) return null;
  for (const country of CARTOON_COUNTRIES) {
    if (lon < country.minLon || lon > country.maxLon || lat < country.minLat || lat > country.maxLat) {
      continue;
    }
    if (pointInLonLatPoly(lon, lat, country.coords)) {
      return country;
    }
  }
  return null;
}
