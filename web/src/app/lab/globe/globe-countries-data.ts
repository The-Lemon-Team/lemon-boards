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
 * Stylized cartoon country polygons [lon, lat].
 * Clipped against the continent silhouettes at render time so coastlines stay razor-sharp
 * while internal borders cleanly divide every continent into recognizable countries.
 */
const RAW_COUNTRIES: readonly CartoonCountryDef[] = [
  // North America
  {
    id: 'canada',
    name: 'Канада',
    flag: '🇨🇦',
    colorIndex: 1,
    center: [-104, 58],
    coords: [
      [-141, 72], [-90, 72], [-52, 60], [-52, 46], [-70, 45], [-83, 42],
      [-95, 49], [-126, 49], [-141, 59],
    ],
  },
  {
    id: 'usa',
    name: 'США',
    flag: '🇺🇸',
    colorIndex: 0,
    center: [-99, 39],
    coords: [
      [-126, 49], [-95, 49], [-83, 42], [-70, 45], [-64, 42], [-76, 24],
      [-97, 25], [-104, 29], [-117, 32], [-126, 40],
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
      [-117, 32], [-104, 29], [-97, 25], [-86, 22], [-86, 14], [-93, 14], [-112, 22],
    ],
  },
  {
    id: 'central-america',
    name: 'Центр. Америка',
    flag: '🌴',
    colorIndex: 4,
    center: [-85, 12],
    coords: [[-93, 15], [-86, 15], [-77, 8], [-82, 7], [-92, 13]],
  },
  {
    id: 'greenland',
    name: 'Гренландия',
    flag: '🇬🇱',
    colorIndex: 5,
    center: [-42, 72],
    coords: [[-64, 83], [-16, 83], [-16, 59], [-64, 59]],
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
    id: 'colombia-venezuela',
    name: 'Колумбия и Венесуэла',
    flag: '🇨🇴',
    colorIndex: 2,
    center: [-70, 6],
    coords: [[-82, 12], [-58, 12], [-60, 1], [-70, -2], [-81, -1]],
  },
  {
    id: 'brazil',
    name: 'Бразилия',
    flag: '🇧🇷',
    colorIndex: 0,
    center: [-52, -12],
    coords: [
      [-70, 2], [-58, 6], [-34, -4], [-37, -24], [-53, -34], [-58, -28],
      [-60, -18], [-71, -8],
    ],
  },
  {
    id: 'peru-bolivia',
    name: 'Перу и Боливия',
    flag: '🇵🇪',
    colorIndex: 3,
    center: [-71, -13],
    coords: [[-82, -1], [-70, -2], [-71, -8], [-60, -18], [-62, -23], [-72, -22], [-82, -10]],
  },
  {
    id: 'argentina-chile',
    name: 'Аргентина и Чили',
    flag: '🇦🇷',
    colorIndex: 4,
    center: [-66, -37],
    coords: [[-76, -22], [-62, -23], [-53, -34], [-60, -56], [-76, -56]],
  },

  // Europe
  {
    id: 'uk',
    name: 'Великобритания',
    flag: '🇬🇧',
    colorIndex: 4,
    center: [-2, 54],
    coords: [[-8, 59], [2, 59], [2, 49.5], [-8, 49.5]],
  },
  {
    id: 'spain',
    name: 'Испания и Португалия',
    flag: '🇪🇸',
    colorIndex: 3,
    center: [-4, 40],
    coords: [[-10, 44], [3.5, 43], [3.5, 35.5], [-10, 35.5]],
  },
  {
    id: 'france',
    name: 'Франция',
    flag: '🇫🇷',
    colorIndex: 2,
    center: [2.5, 46.5],
    coords: [[-5.5, 51], [6.5, 51], [8, 45.5], [7, 43], [-2, 43], [-5.5, 48]],
  },
  {
    id: 'germany',
    name: 'Германия',
    flag: '🇩🇪',
    colorIndex: 1,
    center: [10.5, 51],
    coords: [[6.5, 55.5], [14.5, 55], [14.5, 47.2], [7.5, 47.2], [6.5, 51]],
  },
  {
    id: 'italy',
    name: 'Италия',
    flag: '🇮🇹',
    colorIndex: 0,
    center: [12.5, 42.5],
    coords: [[7, 47.2], [14.5, 47.2], [19, 40], [16, 36.5], [8, 38.5], [7, 43.5]],
  },
  {
    id: 'poland-central',
    name: 'Польша и Центр. Европа',
    flag: '🇵🇱',
    colorIndex: 3,
    center: [19, 50],
    coords: [[14.5, 55], [24, 55], [24, 45], [14.5, 45]],
  },
  {
    id: 'nordics',
    name: 'Скандинавия',
    flag: '🇸🇪',
    colorIndex: 4,
    center: [16, 63],
    coords: [[4, 72], [30, 72], [30, 59], [16, 55.5], [6, 55.5]],
  },
  {
    id: 'ukraine-east',
    name: 'Украина и Балканы',
    flag: '🇺🇦',
    colorIndex: 2,
    center: [28, 47],
    coords: [[19, 45], [24, 45], [24, 54], [38, 52], [38, 44], [26, 36], [19, 38]],
  },
  {
    id: 'turkey',
    name: 'Турция',
    flag: '🇹🇷',
    colorIndex: 3,
    center: [35, 39],
    coords: [[26, 42], [44, 42], [44, 36], [26, 36]],
  },

  // Eurasia & Asia
  {
    id: 'russia',
    name: 'Россия',
    flag: '🇷🇺',
    colorIndex: 0,
    center: [88, 62],
    coords: [
      [28, 71], [60, 74], [115, 75], [174, 68], [166, 52], [142, 52],
      [135, 43], [120, 50], [87, 50], [72, 54], [48, 51], [38, 44],
      [38, 52], [28, 56],
    ],
  },
  {
    id: 'kazakhstan',
    name: 'Казахстан и Ср. Азия',
    flag: '🇰🇿',
    colorIndex: 2,
    center: [66, 46],
    coords: [[48, 51], [72, 54], [87, 50], [82, 40], [54, 38], [46, 42]],
  },
  {
    id: 'mongolia',
    name: 'Монголия',
    flag: '🇲🇳',
    colorIndex: 3,
    center: [103, 47],
    coords: [[87, 50], [120, 50], [119, 43], [90, 42]],
  },
  {
    id: 'china',
    name: 'Китай',
    flag: '🇨🇳',
    colorIndex: 1,
    center: [105, 35],
    coords: [
      [75, 42], [90, 42], [119, 43], [134, 48], [124, 40], [123, 22],
      [108, 21], [98, 24], [88, 28], [75, 34],
    ],
  },
  {
    id: 'india',
    name: 'Индия',
    flag: '🇮🇳',
    colorIndex: 3,
    center: [79, 21],
    coords: [[68, 35], [78, 35], [88, 28], [94, 24], [88, 20], [77, 7], [68, 22]],
  },
  {
    id: 'iran-pakistan',
    name: 'Иран и Пакистан',
    flag: '🇮🇷',
    colorIndex: 4,
    center: [58, 31],
    coords: [[44, 40], [56, 39], [73, 36], [68, 23], [55, 24], [48, 30], [44, 35]],
  },
  {
    id: 'arabia',
    name: 'Аравия и ОАЭ',
    flag: '🇦🇪',
    colorIndex: 2,
    center: [46, 23],
    coords: [[34, 35], [48, 30], [60, 23], [53, 12], [42, 12], [34, 28]],
  },
  {
    id: 'south-korea',
    name: 'Южная Корея',
    flag: '🇰🇷',
    colorIndex: 4,
    center: [127.5, 36.5],
    coords: [[124.5, 39.5], [130, 39.5], [130, 34], [124.5, 34]],
  },
  {
    id: 'japan',
    name: 'Япония',
    flag: '🇯🇵',
    colorIndex: 3,
    center: [138, 36],
    coords: [[129, 45], [147, 45], [147, 30], [129, 30]],
  },
  {
    id: 'se-asia',
    name: 'Юго-Вост. Азия',
    flag: '🇹🇭',
    colorIndex: 0,
    center: [102, 15],
    coords: [[92, 25], [108, 22], [112, 8], [103, 0], [96, 8]],
  },
  {
    id: 'indonesia',
    name: 'Индонезия',
    flag: '🇮🇩',
    colorIndex: 2,
    center: [110, -3],
    coords: [[94, 6], [122, 6], [122, -10], [94, -10]],
  },

  // Africa
  {
    id: 'egypt-libya',
    name: 'Египет и Ливия',
    flag: '🇪🇬',
    colorIndex: 2,
    center: [24, 26],
    coords: [[10, 34], [35, 32], [38, 20], [12, 20]],
  },
  {
    id: 'maghreb',
    name: 'Марокко и Алжир',
    flag: '🇲🇦',
    colorIndex: 3,
    center: [0, 28],
    coords: [[-18, 37], [11, 38], [12, 20], [-18, 20]],
  },
  {
    id: 'west-africa',
    name: 'Западная Африка',
    flag: '🌍',
    colorIndex: 0,
    center: [-2, 12],
    coords: [[-18, 20], [16, 20], [16, 3], [-18, 3]],
  },
  {
    id: 'east-africa',
    name: 'Восточная Африка',
    flag: '🇰🇪',
    colorIndex: 1,
    center: [36, 4],
    coords: [[16, 20], [52, 14], [43, -12], [28, -12], [16, 3]],
  },
  {
    id: 'central-africa',
    name: 'Центр. Африка',
    flag: '🇨🇩',
    colorIndex: 4,
    center: [21, -5],
    coords: [[9, 3], [28, 3], [28, -16], [11, -16]],
  },
  {
    id: 'south-africa',
    name: 'Южная Африка',
    flag: '🇿🇦',
    colorIndex: 3,
    center: [24, -26],
    coords: [[11, -16], [42, -12], [36, -35], [14, -35]],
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
    coords: [[112, -10], [155, -10], [155, -40], [112, -40]],
  },
  {
    id: 'new-zealand',
    name: 'Новая Зеландия',
    flag: '🇳🇿',
    colorIndex: 4,
    center: [173, -41],
    coords: [[165, -34], [180, -34], [180, -48], [165, -48]],
  },
  {
    id: 'antarctica',
    name: 'Антарктида',
    flag: '🧊',
    colorIndex: 5,
    center: [0, -80],
    coords: [[-180, -64], [180, -64], [180, -89], [-180, -89]],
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
    vectors: subdivideGeoPolygon(c.coords, 6),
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
