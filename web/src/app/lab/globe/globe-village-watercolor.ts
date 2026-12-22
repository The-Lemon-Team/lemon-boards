import { GlobeThemePalette } from './globe-themes';

export interface WatercolorVillagePalette {
  readonly isDark: boolean;
  readonly meadowStops: readonly [string, string, string];
  readonly steppeWash: string;
  readonly villageLand: string;
  readonly villageBorder: string;
  readonly forestPineBase: string;
  readonly forestLeafBase: string;
  readonly forestGlow: string;
  readonly waterSandRim: string;
  readonly waterShallow: string;
  readonly waterDeep: string;
  readonly waterGlint: string;
  readonly roadPrimary: string;
  readonly roadPrimaryCasing: string;
  readonly roadSecondary: string;
  readonly roadSecondaryCasing: string;
  readonly roadService: string;
  readonly streetInk: string;
  readonly streetHalo: string;
  readonly parkFill: string;
  readonly parkAccent: string;
  readonly pitchTrack: string;
  readonly pitchGrass: string;
  readonly cemeteryFill: string;
  readonly pillBg: string;
  readonly pillInk: string;
  readonly paperAlpha: number;
}

/** Generates a cached 256×256 organic watercolor paper grain CanvasPattern (zero per-frame cost). */
let cachedPaperCanvas: HTMLCanvasElement | null = null;

export function getWatercolorPaperPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  if (!cachedPaperCanvas) {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    if (!g) return null;

    // Warm base parchment paper
    g.fillStyle = '#fcf8ef';
    g.fillRect(0, 0, size, size);

    // Soft organic watercolor pigment clouds (deterministic PRNG)
    let seed = 13379;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 42; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 18 + rand() * 44;
      const grad = g.createRadialGradient(x, y, 2, x, y, r);
      const warm = rand() > 0.45;
      grad.addColorStop(0, warm ? 'rgba(222, 206, 174, 0.16)' : 'rgba(184, 208, 186, 0.12)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Fine cold-press watercolor paper tooth & fibers
    for (let i = 0; i < 900; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 1 + rand() * 2.2;
      const h = 0.8 + rand() * 1.4;
      g.fillStyle = rand() > 0.5 ? 'rgba(138, 120, 92, 0.055)' : 'rgba(255, 255, 255, 0.14)';
      g.fillRect(x, y, w, h);
    }
    cachedPaperCanvas = c;
  }
  return ctx.createPattern(cachedPaperCanvas, 'repeat');
}

export function getWatercolorVillagePalette(
  theme: GlobeThemePalette,
  snowy: boolean,
): WatercolorVillagePalette {
  if (theme.id === 'night' || theme.id === 'realistic') {
    return {
      isDark: true,
      meadowStops: snowy ? ['#1d2d42', '#172538', '#121e2e'] : ['#1b2c27', '#162522', '#111d1b'],
      steppeWash: snowy ? 'rgba(186, 214, 240, 0.14)' : 'rgba(196, 168, 96, 0.14)',
      villageLand: snowy ? '#253850' : '#243630',
      villageBorder: 'rgba(125, 211, 252, 0.34)',
      forestPineBase: snowy ? '#2b4d4a' : '#1b4737',
      forestLeafBase: snowy ? '#32564b' : '#245740',
      forestGlow: 'rgba(110, 231, 183, 0.14)',
      waterSandRim: 'rgba(218, 196, 146, 0.25)',
      waterShallow: snowy ? '#2b5d82' : '#1b5a82',
      waterDeep: snowy ? '#1d4466' : '#124264',
      waterGlint: 'rgba(210, 240, 255, 0.34)',
      roadPrimary: '#6d7f96',
      roadPrimaryCasing: '#293548',
      roadSecondary: '#526278',
      roadSecondaryCasing: '#243042',
      roadService: 'rgba(100, 116, 139, 0.42)',
      streetInk: '#cbd5e1',
      streetHalo: 'rgba(15, 23, 42, 0.85)',
      parkFill: 'rgba(52, 168, 108, 0.3)',
      parkAccent: 'rgba(110, 231, 183, 0.22)',
      pitchTrack: '#7c5347',
      pitchGrass: '#287a4e',
      cemeteryFill: 'rgba(100, 116, 139, 0.28)',
      pillBg: 'rgba(14, 23, 42, 0.92)',
      pillInk: '#f8fafc',
      paperAlpha: 0.08,
    };
  }
  if (theme.id === 'pastel') {
    return {
      isDark: false,
      meadowStops: snowy ? ['#edf5fc', '#e2effa', '#d7e8f7'] : ['#e4f2d8', '#d9edc9', '#e8ecc8'],
      steppeWash: snowy ? 'rgba(240, 247, 255, 0.5)' : 'rgba(247, 224, 152, 0.48)',
      villageLand: snowy ? '#f7fbff' : '#f7f4e8',
      villageBorder: 'rgba(116, 168, 128, 0.42)',
      forestPineBase: snowy ? '#8fb5aa' : '#80be96',
      forestLeafBase: snowy ? '#a6c7ba' : '#9ad0a4',
      forestGlow: 'rgba(255, 251, 220, 0.34)',
      waterSandRim: '#f7e5b4',
      waterShallow: snowy ? '#a8d8f2' : '#8ed6f2',
      waterDeep: snowy ? '#89c3e6' : '#65bde4',
      waterGlint: 'rgba(255, 255, 255, 0.68)',
      roadPrimary: '#fffaf0',
      roadPrimaryCasing: '#e3cfa9',
      roadSecondary: '#fffdf8',
      roadSecondaryCasing: '#e4ded0',
      roadService: 'rgba(255, 253, 246, 0.78)',
      streetInk: '#5c5346',
      streetHalo: 'rgba(255, 253, 248, 0.94)',
      parkFill: '#bfe7c2',
      parkAccent: '#9fdca8',
      pitchTrack: '#e3a58e',
      pitchGrass: '#97d99d',
      cemeteryFill: '#d8e0e6',
      pillBg: 'rgba(255, 253, 248, 0.94)',
      pillInk: '#38322a',
      paperAlpha: 0.26,
    };
  }
  // Signature Snap Map × Storybook Watercolor default!
  return {
    isDark: false,
    meadowStops: snowy ? ['#e8f2fa', '#dcebf7', '#d1e4f4'] : ['#d9efc4', '#cbe8b4', '#e4e8b8'],
    steppeWash: snowy ? 'rgba(238, 246, 255, 0.52)' : 'rgba(244, 218, 134, 0.5)',
    villageLand: snowy ? '#f5f9fd' : '#f7f3e4',
    villageBorder: 'rgba(104, 156, 112, 0.38)',
    forestPineBase: snowy ? '#7da69a' : '#68aa7d',
    forestLeafBase: snowy ? '#94b9aa' : '#86c28c',
    forestGlow: 'rgba(254, 249, 195, 0.32)',
    waterSandRim: '#f5dfaa',
    waterShallow: snowy ? '#99cfee' : '#74ccf0',
    waterDeep: snowy ? '#76b6df' : '#49b1e2',
    waterGlint: 'rgba(255, 255, 255, 0.65)',
    roadPrimary: '#fff6de',
    roadPrimaryCasing: '#d9bc88',
    roadSecondary: '#fffdf7',
    roadSecondaryCasing: '#ded8c8',
    roadService: 'rgba(255, 252, 244, 0.74)',
    streetInk: '#544b3e',
    streetHalo: 'rgba(255, 253, 246, 0.94)',
    parkFill: '#b5e3b4',
    parkAccent: '#93d697',
    pitchTrack: '#de9a7e',
    pitchGrass: '#87d48c',
    cemeteryFill: '#cfd9df',
    pillBg: 'rgba(255, 252, 245, 0.95)',
    pillInk: '#363028',
    paperAlpha: 0.32,
  };
}
