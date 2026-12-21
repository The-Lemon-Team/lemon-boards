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

const RAW_CONTINENTS: ReadonlyArray<{ id: string; biome: GlobeBiome; coords: ReadonlyArray<readonly [number, number]> }> = [
  {
    id: 'north-america',
    biome: 'meadow',
    coords: [
      [-168, 65], [-161, 71], [-140, 70], [-125, 70], [-108, 68], [-94, 62],
      [-82, 63], [-75, 56], [-64, 59], [-55, 52], [-64, 44], [-74, 38],
      [-80, 26], [-84, 30], [-96, 26], [-96, 19], [-88, 21], [-83, 10],
      [-78, 8], [-85, 11], [-93, 15], [-105, 20], [-111, 28], [-118, 33],
      [-124, 41], [-125, 49], [-136, 57], [-152, 60], [-164, 55],
    ],
  },
  {
    id: 'greenland',
    biome: 'ice',
    coords: [
      [-51, 60], [-42, 60], [-32, 68], [-20, 76], [-28, 82], [-48, 82],
      [-61, 76], [-56, 68],
    ],
  },
  {
    id: 'iceland',
    biome: 'ice',
    coords: [[-24, 64], [-14, 64], [-14, 66.5], [-23, 66.5]],
  },
  {
    id: 'south-america',
    biome: 'tropical',
    coords: [
      [-79, 9], [-71, 11], [-61, 10], [-50, 2], [-35, -6], [-38, -14],
      [-41, -22], [-49, -28], [-54, -34], [-62, -40], [-67, -54], [-74, -52],
      [-73, -40], [-71, -20], [-81, -5],
    ],
  },
  {
    id: 'europe',
    biome: 'meadow',
    coords: [
      [-9, 37], [-9, 43], [-2, 44], [-4, 48], [2, 51], [8, 54], [10, 58],
      [5, 61], [15, 68], [28, 71], [41, 67], [43, 58], [38, 47], [28, 41],
      [23, 37], [18, 40], [13, 45], [8, 44], [3, 42], [-5, 36],
    ],
  },
  {
    id: 'uk',
    biome: 'meadow',
    coords: [[-6, 50], [1, 51], [1, 55], [-3, 58], [-6, 57], [-5, 53]],
  },
  {
    id: 'africa',
    biome: 'tropical',
    coords: [
      [-17, 15], [-13, 28], [-6, 36], [10, 37], [12, 33], [25, 32], [33, 31],
      [43, 12], [51, 11], [41, -2], [40, -15], [35, -24], [28, -33], [18, -34],
      [14, -22], [12, -6], [9, 4], [-8, 5], [-16, 11],
    ],
  },
  {
    id: 'madagascar',
    biome: 'tropical',
    coords: [[44, -25], [47, -25], [50, -13], [47, -14], [44, -20]],
  },
  {
    id: 'asia',
    biome: 'meadow',
    coords: [
      [36, 42], [41, 67], [60, 70], [85, 73], [115, 73], [140, 72], [170, 66],
      [162, 56], [142, 54], [135, 44], [129, 35], [122, 39], [121, 30],
      [114, 22], [108, 16], [103, 1], [98, 10], [92, 22], [80, 15], [77, 8],
      [70, 22], [62, 25], [56, 26], [50, 29], [48, 22], [58, 22], [52, 15],
      [44, 13], [35, 29], [27, 37],
    ],
  },
  {
    id: 'japan',
    biome: 'meadow',
    coords: [[130, 31], [136, 34], [141, 38], [145, 44], [140, 42], [136, 37], [131, 34]],
  },
  {
    id: 'indonesia',
    biome: 'tropical',
    coords: [[96, 5], [105, -6], [115, -8], [118, -2], [110, 1], [102, 1]],
  },
  {
    id: 'australia',
    biome: 'meadow',
    coords: [
      [114, -22], [123, -16], [131, -12], [136, -12], [142, -11], [146, -18],
      [153, -27], [150, -37], [140, -38], [131, -32], [115, -34], [113, -26],
    ],
  },
  {
    id: 'new-zealand',
    biome: 'meadow',
    coords: [[167, -46], [173, -41], [178, -37], [174, -35], [170, -42]],
  },
  {
    id: 'antarctica',
    biome: 'ice',
    coords: [
      [-180, -72], [-135, -73], [-90, -72], [-55, -65], [-30, -72], [0, -71],
      [45, -68], [90, -67], [135, -68], [170, -73], [175, -84], [90, -86],
      [0, -86], [-90, -86], [-175, -84],
    ],
  },
];

const RAW_BIOME_PATCHES: ReadonlyArray<{ id: string; biome: 'desert' | 'ice'; coords: ReadonlyArray<readonly [number, number]> }> = [
  {
    id: 'sahara',
    biome: 'desert',
    coords: [[-14, 26], [8, 30], [30, 27], [34, 18], [16, 15], [-12, 16]],
  },
  {
    id: 'arabia',
    biome: 'desert',
    coords: [[39, 27], [49, 26], [55, 21], [47, 15], [40, 20]],
  },
  {
    id: 'gobi',
    biome: 'desert',
    coords: [[88, 43], [108, 44], [110, 38], [90, 37]],
  },
  {
    id: 'outback',
    biome: 'desert',
    coords: [[120, -20], [141, -20], [142, -30], [122, -30]],
  },
  {
    id: 'siberia-snow',
    biome: 'ice',
    coords: [[64, 69], [102, 72], [144, 70], [156, 63], [118, 63], [74, 64]],
  },
];

export const CONTINENT_LAND_COORDS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> =
  RAW_CONTINENTS.map((c) => c.coords);

export const CARTOON_CONTINENTS: readonly CartoonContinent[] = RAW_CONTINENTS.map((c) => ({
  id: c.id,
  biome: c.biome,
  vectors: subdivideGeoPolygon(c.coords, 6),
}));

export const CARTOON_BIOME_PATCHES: readonly CartoonBiomePatch[] = RAW_BIOME_PATCHES.map((p) => ({
  id: p.id,
  biome: p.biome,
  vectors: subdivideGeoPolygon(p.coords, 6),
}));

export const CARTOON_LANDMARKS: readonly CartoonLandmark[] = [
  // Snow-capped cartoon mountains
  { kind: 'mountain', vec: latLonToVec3(29, 86), scale: 1.15 }, // Himalayas
  { kind: 'mountain', vec: latLonToVec3(33, 79), scale: 0.9 },
  { kind: 'mountain', vec: latLonToVec3(46, 9), scale: 0.85 }, // Alps
  { kind: 'mountain', vec: latLonToVec3(61, 60), scale: 0.85 }, // Urals
  { kind: 'mountain', vec: latLonToVec3(44, -110), scale: 1.0 }, // Rockies
  { kind: 'mountain', vec: latLonToVec3(52, -118), scale: 0.85 },
  { kind: 'mountain', vec: latLonToVec3(-18, -68), scale: 1.05 }, // Andes
  { kind: 'mountain', vec: latLonToVec3(-33, -70), scale: 0.9 },
  { kind: 'mountain', vec: latLonToVec3(35.3, 138.7), scale: 0.75 }, // Fuji
  // Cute tree tufts
  { kind: 'tree', vec: latLonToVec3(-5, -62), scale: 1.0 }, // Amazon
  { kind: 'tree', vec: latLonToVec3(-10, -54), scale: 0.85 },
  { kind: 'tree', vec: latLonToVec3(58, 38), scale: 0.9 }, // Russia/Europe
  { kind: 'tree', vec: latLonToVec3(55, 82), scale: 0.95 }, // Taiga
  { kind: 'tree', vec: latLonToVec3(50, -90), scale: 0.9 }, // Canada
  { kind: 'tree', vec: latLonToVec3(1, 22), scale: 0.95 }, // Congo
  { kind: 'tree', vec: latLonToVec3(24, 108), scale: 0.8 },
  // Gentle cartoon ocean wave glints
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
];

/** Deterministic cartoon starfield for the sky/space backdrop. */
export const BACKDROP_STARS: readonly BackdropStar[] = Array.from({ length: 56 }, (_, i) => {
  const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
  const s3 = Math.sin(i * 419.2 + 71.1) * 43758.5453;
  return {
    xFrac: s1 - Math.floor(s1),
    yFrac: s2 - Math.floor(s2),
    size: 1.2 + (s3 - Math.floor(s3)) * 2.2,
    phase: (i * 0.73) % (Math.PI * 2),
    sparkle: i % 5 === 0,
  };
});
