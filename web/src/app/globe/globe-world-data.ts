import { Vec3, latLonToVec3, subdivideGeoPolygon } from './globe-math.utils';

export type GlobeBiome = 'meadow' | 'tropical' | 'ice' | 'desert';

export interface CartoonContinent {
  id: string;
  biome: GlobeBiome;
  vectors: Vec3[];
}

export interface CartoonBiomePatch {
  id: string;
  biome: 'desert' | 'ice';
  vectors: Vec3[];
}

export interface CartoonLandmark {
  kind: 'mountain' | 'tree' | 'wave';
  vec: Vec3;
  scale: number;
}

export interface CartoonCloudCluster {
  lat: number;
  lon: number;
  speed: number;
  size: number;
  puffs: ReadonlyArray<{ dx: number; dy: number; r: number }>;
}

export interface BackdropStar {
  xFrac: number;
  yFrac: number;
  size: number;
  phase: number;
  sparkle: boolean;
}

/**
 * Higher-detail world landmass polygons [lon, lat] covering major peninsulas,
 * inland seas (Mediterranean, Black, Red, Persian Gulf, Hudson Bay) and islands.
 */
const RAW_CONTINENTS: ReadonlyArray<{ id: string; biome: GlobeBiome; coords: ReadonlyArray<readonly [number, number]> }> = [
  // North & Central America
  {
    id: 'north-america',
    biome: 'meadow',
    coords: [
      [-168, 65.5], [-163, 69.5], [-156, 71.3], [-141, 69.6], [-130, 70], [-120, 69],
      [-108, 68], [-94, 67], [-90, 63], [-95, 59], [-88, 55], [-80, 52], [-78, 57],
      [-76, 62], [-66, 60], [-61, 56], [-55.5, 52], [-61, 47], [-66, 44.5], [-70, 42],
      [-74, 40.5], [-75.5, 35.5], [-80, 32], [-80.2, 25.5], [-82.5, 27.5], [-84, 30],
      [-90, 29], [-97, 26], [-97.5, 22], [-95, 18.5], [-90.5, 20], [-87, 21.5],
      [-88.5, 16], [-83.5, 15], [-83.2, 10], [-79.5, 9.2], [-77.5, 8.2], [-79, 7.5],
      [-83.5, 8.5], [-85.5, 11], [-88, 13], [-92.5, 14.8], [-97, 15.8], [-105, 20],
      [-109, 25], [-114, 31], [-110, 23], [-112, 24.5], [-117, 32.5], [-121, 35],
      [-124.2, 40.5], [-124.5, 48.3], [-131, 54], [-137, 58.5], [-148, 60.5],
      [-153, 58], [-160, 56], [-165, 59.5], [-162, 63.5],
    ],
  },
  {
    id: 'baffin-island',
    biome: 'ice',
    coords: [[-84, 71], [-73, 73], [-62, 66], [-65, 62.5], [-76, 64.5]],
  },
  {
    id: 'greenland',
    biome: 'ice',
    coords: [
      [-44, 60], [-36, 65], [-22, 70], [-18, 77], [-24, 82.5], [-44, 83.2],
      [-60, 81], [-70, 77], [-56, 72], [-53, 66], [-49, 61],
    ],
  },
  {
    id: 'iceland',
    biome: 'ice',
    coords: [[-24, 65.5], [-18, 66.2], [-13.8, 65.2], [-15.5, 63.8], [-22.5, 63.9]],
  },
  {
    id: 'cuba',
    biome: 'tropical',
    coords: [[-84.8, 21.8], [-80, 23.1], [-74.3, 20.3], [-77.5, 19.8], [-82.5, 22.3]],
  },
  {
    id: 'hispaniola',
    biome: 'tropical',
    coords: [[-74.4, 18.5], [-71.6, 19.9], [-68.4, 18.6], [-71.5, 17.8]],
  },

  // South America
  {
    id: 'south-america',
    biome: 'tropical',
    coords: [
      [-77.5, 8.5], [-75, 11], [-71, 12], [-66, 10.6], [-61.5, 10], [-56, 6],
      [-50, 2], [-44, -2.5], [-35, -5.8], [-34.8, -9], [-38.5, -13], [-39, -18],
      [-41, -22.8], [-48.5, -26], [-53.5, -34], [-57.5, -38.5], [-64.5, -41.5],
      [-65.5, -47], [-68.5, -52.5], [-67, -55], [-72, -54], [-75, -47],
      [-73.5, -38], [-71.5, -30], [-70.5, -18.5], [-77, -12], [-81.3, -4.8],
      [-79.8, 1], [-78, 5.5],
    ],
  },

  // Eurasia split along ~58°E (Urals -> Hormuz) into West & East fill lobes (<125° each)
  // so neither polygon can wrap around the back antipode; unbroken shoreline stays in CARTOON_COASTLINES.
  {
    id: 'eurasia-west',
    biome: 'meadow',
    coords: [
      [-9.2, 37], [-9.3, 41.8], [-8.8, 43.3], [-1.8, 43.4], [-4.5, 48.2], [1.8, 51],
      [4.8, 53], [8.5, 54], [8.2, 57], [10.6, 57.5], [10, 54.4], [14, 54],
      [18.5, 54.8], [21, 56], [24.5, 59.5], [29.5, 60], [24, 60.2], [21.5, 63.5],
      [25, 65.8], [21, 65], [18, 60], [16, 56], [13, 55.6], [11.2, 59], [7, 58.1],
      [5, 61.5], [10, 64.5], [15.5, 68.8], [25, 71], [31, 70], [40.5, 67.5],
      [36, 65.5], [43, 66.5], [56, 68.5], [59, 56], [59, 40], [56.3, 27.1],
      [50, 30], [48.2, 29.2], [51.5, 25.5], [56.2, 26.2], [59.8, 22.5], [53.5, 16.5],
      [43.4, 12.7], [40, 19.5], [35, 28], [34.2, 31.3],
      [35.8, 36.2], [30.5, 36.4], [26.2, 39.5], [29, 41.2], [35.5, 42], [41.5, 41.6],
      [38, 45], [33.5, 44.5], [30.5, 46.4], [28.5, 43.2], [27.5, 41.3], [26, 40.8],
      [23.5, 40.5], [24, 37.8], [22.4, 36.5], [20.5, 39.5], [19.4, 42], [15.5, 44.8],
      [13.6, 45.6], [12.3, 45.4], [14, 42.5], [18.4, 40.1], [15.8, 38], [13.8, 41.2],
      [9.5, 44.3], [7.4, 43.7], [3.2, 42.5], [0, 38.5], [-5.5, 36],
    ],
  },
  {
    id: 'eurasia-east',
    biome: 'meadow',
    coords: [
      [56, 68.5], [68, 72.5], [85, 73.5], [104, 77.2], [125, 73.5], [146, 72.5],
      [168, 69.5], [178, 66], [170, 60], [162, 56], [156.5, 51], [155.5, 56.5],
      [160, 60], [148, 59.5], [139, 55], [141, 50], [135.5, 44], [130.8, 42.3],
      [129.3, 35.1], [126.2, 34.8], [126.5, 37.6], [124.2, 39.8],
      [121.5, 39], [118, 39], [122.5, 37], [120, 34.5], [122, 31], [120.5, 27],
      [114.2, 22.3], [108.5, 21.5], [109.2, 12.5], [105, 8.6], [103.5, 10.5],
      [100.5, 13.5], [100, 9], [103.8, 1.3], [100.2, 5], [98.5, 10], [97, 16.5],
      [94.3, 16], [92.2, 21], [89, 22], [85.5, 19.5], [80.3, 13], [77.5, 8.1],
      [74.8, 13], [72.8, 19], [69, 22.5], [67, 24.9], [61.5, 25.2], [56.3, 27.1],
      [57, 40], [57, 56],
    ],
  },
  {
    id: 'great-britain',
    biome: 'meadow',
    coords: [[-5.6, 50.1], [-1.5, 50.8], [1.7, 51.4], [1.7, 52.8], [-1.4, 55.2], [-2, 57.6], [-5.2, 58.6], [-5.8, 55.5], [-4.8, 51.8]],
  },
  {
    id: 'ireland',
    biome: 'meadow',
    coords: [[-10, 51.8], [-6.2, 52.2], [-6, 55.2], [-8.5, 55.1], [-10.2, 53.5]],
  },
  {
    id: 'sicily',
    biome: 'meadow',
    coords: [[12.5, 37.8], [15.6, 38.2], [15.1, 36.7], [13.2, 37.3]],
  },
  {
    id: 'sardinia',
    biome: 'meadow',
    coords: [[8.2, 40.9], [9.8, 41.1], [9.6, 39], [8.4, 39]],
  },
  {
    id: 'japan-honshu',
    biome: 'meadow',
    coords: [[130.5, 31.3], [132.5, 33.4], [136.8, 34.4], [140.8, 35.8], [141.9, 40.5], [140.2, 41.2], [139.5, 38], [136.5, 36.8], [132.5, 35.3], [129.8, 33.4]],
  },
  {
    id: 'japan-hokkaido',
    biome: 'meadow',
    coords: [[140.2, 41.8], [145.4, 43.3], [144.2, 45.2], [141.7, 45.4], [140.1, 43.2]],
  },
  {
    id: 'taiwan',
    biome: 'tropical',
    coords: [[120.2, 22.1], [121.9, 25.2], [121.6, 22.8], [120.1, 23.6]],
  },
  {
    id: 'sri-lanka',
    biome: 'tropical',
    coords: [[79.8, 9.6], [81.8, 7.6], [80.6, 6], [79.8, 7.2]],
  },
  {
    id: 'philippines',
    biome: 'tropical',
    coords: [[120, 18.4], [122.4, 18.2], [126.4, 7.4], [124.2, 5.8], [121.8, 7.2], [122.5, 11.8], [119.9, 14.5]],
  },
  {
    id: 'sumatra',
    biome: 'tropical',
    coords: [[95.3, 5.5], [99.5, 3.3], [105.8, -5.8], [103.8, -5.2], [97.8, 1.5]],
  },
  {
    id: 'java',
    biome: 'tropical',
    coords: [[105.4, -6.2], [114.4, -7.8], [114.2, -8.7], [106, -7.2]],
  },
  {
    id: 'borneo',
    biome: 'tropical',
    coords: [[109.2, 1.4], [117, 6.8], [118.8, 1], [116, -3.8], [110.5, -3]],
  },
  {
    id: 'new-guinea',
    biome: 'tropical',
    coords: [[131, -1.5], [141, -2.5], [150.5, -10.2], [147, -10], [138, -8], [133, -4]],
  },

  // Africa (detailed Horn, Gulf of Guinea, Cape, Red Sea)
  {
    id: 'africa',
    biome: 'tropical',
    coords: [
      [-6, 35.8], [3, 36.8], [10.8, 37.1], [11.5, 33], [20, 32.5], [25, 31.6],
      [32.5, 31.3], [34.5, 28], [37.5, 21.5], [43.2, 12.6], [51.3, 11.8],
      [48.5, 5], [41.5, -1.5], [40.5, -11], [39.5, -17], [35, -24], [32.8, -26.8],
      [27.8, -33], [20, -34.8], [18.4, -34], [15, -26], [12.2, -16], [12.3, -6],
      [9.4, 1], [9.3, 4], [4, 4.5], [-4, 5.2], [-8, 4.5], [-13.5, 9], [-17.4, 14.7],
      [-16.2, 21], [-13.2, 27.8], [-9.6, 30.5],
    ],
  },
  {
    id: 'madagascar',
    biome: 'tropical',
    coords: [[43.8, -25.2], [47, -25.1], [50.4, -15.4], [49.3, -12], [46.3, -15.6], [43.5, -21]],
  },

  // Oceania
  {
    id: 'australia',
    biome: 'meadow',
    coords: [
      [113.5, -22], [122.2, -17.5], [129, -14.5], [131, -12], [136.8, -12.3],
      [136, -15.2], [141, -16.5], [142.5, -10.8], [145.5, -16], [150.5, -22.5],
      [153.5, -27.5], [150.2, -37.2], [144.8, -38.4], [138.5, -35.2], [131, -31.8],
      [122, -34], [115, -34.3], [113.2, -26.5],
    ],
  },
  {
    id: 'tasmania',
    biome: 'meadow',
    coords: [[144.8, -40.8], [148.3, -40.9], [147.8, -43.3], [145.4, -43]],
  },
  {
    id: 'nz-north',
    biome: 'meadow',
    coords: [[172.7, -34.5], [178.4, -37.7], [175.3, -41.5], [173.8, -39.2]],
  },
  {
    id: 'nz-south',
    biome: 'meadow',
    coords: [[172.8, -40.8], [174.1, -41.8], [169, -46.5], [166.5, -45.8], [170.5, -43]],
  },

  // Antarctica
  {
    id: 'antarctica',
    biome: 'ice',
    coords: [
      [-180, -74], [-140, -74.5], [-100, -72.5], [-62, -64], [-56, -65], [-40, -76],
      [-12, -71], [15, -70], [45, -67.5], [72, -69], [105, -66.5], [140, -67],
      [170, -72], [175, -84], [90, -86], [0, -86], [-90, -86], [-175, -84],
    ],
  },
];

const RAW_BIOME_PATCHES: ReadonlyArray<{ id: string; biome: 'desert' | 'ice'; coords: ReadonlyArray<readonly [number, number]> }> = [
  { id: 'sahara', biome: 'desert', coords: [[-15, 27], [10, 31], [32, 28], [35, 17], [15, 14], [-13, 16]] },
  { id: 'arabia', biome: 'desert', coords: [[37, 29], [49, 28], [58, 22], [50, 14], [41, 16]] },
  { id: 'gobi', biome: 'desert', coords: [[86, 44], [111, 45], [112, 38], [88, 37]] },
  { id: 'outback', biome: 'desert', coords: [[119, -20], [142, -20], [143, -31], [121, -30]] },
  { id: 'siberia-snow', biome: 'ice', coords: [[62, 70], [105, 76], [152, 71], [164, 63], [118, 63], [70, 64]] },
  { id: 'canada-snow', biome: 'ice', coords: [[-140, 69], [-96, 68], [-88, 61], [-128, 61]] },
];

const WEST_EURASIA = RAW_CONTINENTS.find((c) => c.id === 'eurasia-west')!.coords;
const EAST_EURASIA = RAW_CONTINENTS.find((c) => c.id === 'eurasia-east')!.coords;
const UNBROKEN_EURASIA_COORDS: ReadonlyArray<readonly [number, number]> = [
  ...WEST_EURASIA.slice(0, 34),
  ...EAST_EURASIA.slice(1, -2),
  ...WEST_EURASIA.slice(37),
];

export const CONTINENT_LAND_COORDS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  ...RAW_CONTINENTS.filter((c) => c.id !== 'eurasia-west' && c.id !== 'eurasia-east').map((c) => c.coords),
  UNBROKEN_EURASIA_COORDS,
];

export const CARTOON_CONTINENTS: readonly CartoonContinent[] = RAW_CONTINENTS.map((c) => ({
  id: c.id,
  biome: c.biome,
  vectors: subdivideGeoPolygon(c.coords, 5),
}));

export const CARTOON_COASTLINES: ReadonlyArray<Vec3[]> = CONTINENT_LAND_COORDS.map((coords) =>
  subdivideGeoPolygon(coords, 5),
);

export const CARTOON_BIOME_PATCHES: readonly CartoonBiomePatch[] = RAW_BIOME_PATCHES.map((p) => ({
  id: p.id,
  biome: p.biome,
  vectors: subdivideGeoPolygon(p.coords, 6),
}));

export const CARTOON_LANDMARKS: readonly CartoonLandmark[] = [
  { kind: 'mountain', vec: latLonToVec3(29, 86), scale: 1.15 },
  { kind: 'mountain', vec: latLonToVec3(34, 77), scale: 0.9 },
  { kind: 'mountain', vec: latLonToVec3(46.5, 9), scale: 0.85 },
  { kind: 'mountain', vec: latLonToVec3(61, 60), scale: 0.85 },
  { kind: 'mountain', vec: latLonToVec3(44, -110), scale: 1.0 },
  { kind: 'mountain', vec: latLonToVec3(52, -118), scale: 0.85 },
  { kind: 'mountain', vec: latLonToVec3(-16, -69), scale: 1.05 },
  { kind: 'mountain', vec: latLonToVec3(-33, -70), scale: 0.9 },
  { kind: 'mountain', vec: latLonToVec3(35.3, 138.7), scale: 0.72 },
  { kind: 'tree', vec: latLonToVec3(-5, -62), scale: 1.0 },
  { kind: 'tree', vec: latLonToVec3(-10, -54), scale: 0.85 },
  { kind: 'tree', vec: latLonToVec3(58, 38), scale: 0.9 },
  { kind: 'tree', vec: latLonToVec3(56, 84), scale: 0.95 },
  { kind: 'tree', vec: latLonToVec3(52, -92), scale: 0.9 },
  { kind: 'tree', vec: latLonToVec3(1, 22), scale: 0.95 },
  { kind: 'tree', vec: latLonToVec3(24, 108), scale: 0.8 },
  { kind: 'wave', vec: latLonToVec3(26, -42), scale: 1.0 },
  { kind: 'wave', vec: latLonToVec3(-12, -18), scale: 0.9 },
  { kind: 'wave', vec: latLonToVec3(15, -148), scale: 1.0 },
  { kind: 'wave', vec: latLonToVec3(-22, -125), scale: 0.9 },
  { kind: 'wave', vec: latLonToVec3(-15, 76), scale: 1.0 },
  { kind: 'wave', vec: latLonToVec3(20, 155), scale: 0.85 },
  { kind: 'wave', vec: latLonToVec3(-40, 15), scale: 0.85 },
];

export const CARTOON_CLOUDS: readonly CartoonCloudCluster[] = [
  { lat: 46, lon: -28, speed: 0.0022, size: 1.0, puffs: [{ dx: -10, dy: 2, r: 8 }, { dx: 0, dy: -2, r: 11 }, { dx: 11, dy: 2, r: 8 }] },
  { lat: 24, lon: 68, speed: 0.0018, size: 0.9, puffs: [{ dx: -9, dy: 1, r: 7 }, { dx: 1, dy: -2, r: 10 }, { dx: 10, dy: 2, r: 7 }] },
  { lat: -14, lon: -95, speed: 0.0025, size: 1.05, puffs: [{ dx: -11, dy: 2, r: 8 }, { dx: 0, dy: -3, r: 12 }, { dx: 12, dy: 1, r: 8 }] },
  { lat: 56, lon: 112, speed: 0.0016, size: 0.85, puffs: [{ dx: -8, dy: 1, r: 7 }, { dx: 0, dy: -2, r: 9 }, { dx: 9, dy: 2, r: 7 }] },
  { lat: -32, lon: 132, speed: 0.0021, size: 0.95, puffs: [{ dx: -9, dy: 2, r: 8 }, { dx: 1, dy: -2, r: 10 }, { dx: 10, dy: 2, r: 7 }] },
  { lat: 12, lon: 162, speed: 0.0024, size: 0.9, puffs: [{ dx: -9, dy: 2, r: 7 }, { dx: 0, dy: -2, r: 10 }, { dx: 9, dy: 2, r: 7 }] },
  { lat: -26, lon: 16, speed: 0.0019, size: 0.88, puffs: [{ dx: -8, dy: 1, r: 7 }, { dx: 0, dy: -2, r: 9.5 }, { dx: 9, dy: 2, r: 7 }] },
  { lat: 38, lon: -138, speed: 0.002, size: 0.92, puffs: [{ dx: -9, dy: 2, r: 7.5 }, { dx: 0, dy: -2, r: 10 }, { dx: 10, dy: 2, r: 7 }] },
  { lat: -48, lon: -50, speed: 0.0023, size: 0.9, puffs: [{ dx: -12, dy: 1, r: 7 }, { dx: 0, dy: -1, r: 9 }, { dx: 12, dy: 1, r: 7 }] },
];

/** Deterministic starfield for sky/space backdrops. */
export const BACKDROP_STARS: readonly BackdropStar[] = Array.from({ length: 84 }, (_, i) => {
  const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
  const s3 = Math.sin(i * 419.2 + 71.1) * 43758.5453;
  return {
    xFrac: s1 - Math.floor(s1),
    yFrac: s2 - Math.floor(s2),
    size: 0.9 + (s3 - Math.floor(s3)) * 2.1,
    phase: (i * 0.73) % (Math.PI * 2),
    sparkle: i % 6 === 0,
  };
});
