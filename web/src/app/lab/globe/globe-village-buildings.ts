import { BuildingRole, VillageRealBuilding } from './globe-alexeyevskaya-geometry';

export interface ScreenPt {
  readonly x: number;
  readonly y: number;
}

export interface ExtrusionStyleContext {
  readonly isDark: boolean;
  readonly snowy: boolean;
  readonly zoom: number;
  readonly now: number;
}

interface SoftRoofTone {
  readonly lightDay: string;
  readonly deepDay: string;
  readonly lightDark: string;
  readonly deepDark: string;
  readonly inkDay: string;
  readonly inkDark: string;
}

const ROLE_WATERCOLOR_ROOFS: Record<BuildingRole, SoftRoofTone> = {
  residential: {
    lightDay: '#eba084', deepDay: '#d47c5f',
    lightDark: '#8c5a48', deepDark: '#6b4234',
    inkDay: 'rgba(138, 76, 54, 0.45)', inkDark: 'rgba(20, 28, 42, 0.65)',
  },
  culture: {
    lightDay: '#dc7c78', deepDay: '#b95555',
    lightDark: '#9e4848', deepDark: '#7a3333',
    inkDay: 'rgba(128, 46, 46, 0.5)', inkDark: 'rgba(20, 28, 42, 0.7)',
  },
  civic: {
    lightDay: '#7da0c9', deepDay: '#577aa6',
    lightDark: '#4a688c', deepDark: '#354e6e',
    inkDay: 'rgba(54, 82, 118, 0.48)', inkDark: 'rgba(20, 28, 42, 0.7)',
  },
  school: {
    lightDay: '#efc268', deepDay: '#d69c38',
    lightDark: '#b3832b', deepDark: '#8c631c',
    inkDay: 'rgba(148, 102, 26, 0.48)', inkDark: 'rgba(20, 28, 42, 0.7)',
  },
  medical: {
    lightDay: '#68c2b9', deepDay: '#3e9c94',
    lightDark: '#34827b', deepDark: '#24635d',
    inkDay: 'rgba(38, 114, 106, 0.48)', inkDark: 'rgba(20, 28, 42, 0.7)',
  },
  shop: {
    lightDay: '#ec966e', deepDay: '#d46f44',
    lightDark: '#ad5834', deepDark: '#874124',
    inkDay: 'rgba(154, 72, 38, 0.48)', inkDark: 'rgba(20, 28, 42, 0.7)',
  },
  industrial: {
    lightDay: '#9fb0c0', deepDay: '#7b8fa2',
    lightDark: '#5b6c7d', deepDark: '#42505e',
    inkDay: 'rgba(84, 98, 114, 0.42)', inkDark: 'rgba(20, 28, 42, 0.68)',
  },
};

const COTTAGE_PASTELS_DAY: readonly [string, string][] = [
  ['#eba286', '#d67f62'], // warm terracotta-peach
  ['#ecc07d', '#d69f54'], // soft honey-apricot
  ['#8cc49e', '#69a67f'], // cozy sage-mint
  ['#8cbce0', '#699dc7'], // gentle sky-blue
];

const COTTAGE_PASTELS_DARK: readonly [string, string][] = [
  ['#8f5c4a', '#6d4335'],
  ['#8f7245', '#6b532f'],
  ['#4a7359', '#355742'],
  ['#4c6d8a', '#365169'],
];

export function pointInScreenPoly(px: number, py: number, poly: readonly ScreenPt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const hit = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

/**
 * Renders a real OSM building polygon in a soft Snap Map × Watercolor hybrid 2.5D style:
 * soft two-tier ambient-occlusion + sun shadow, warm pastel plaster walls,
 * luminous diagonal watercolor roof gradient, subtle ridge highlight, and soft sepia ink edge.
 */
export function drawExtrudedBuilding25D(
  ctx: CanvasRenderingContext2D,
  basePts: readonly ScreenPt[],
  b: VillageRealBuilding,
  style: ExtrusionStyleContext,
  opts: { active: boolean; hovered: boolean; colorSeed: number },
): readonly ScreenPt[] {
  const n = basePts.length;
  const h = Math.max(2.6, Math.min(34, b.levels * 2.65 * Math.pow(style.zoom, 0.78)));

  // 1. Soft two-pass Snap Map ambient occlusion + warm directional sun shadow
  const sx = h * 0.56;
  const sy = h * 0.34;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const p = basePts[i];
    if (i === 0) ctx.moveTo(p.x + sx * 1.15, p.y + sy * 1.15);
    else ctx.lineTo(p.x + sx * 1.15, p.y + sy * 1.15);
  }
  ctx.closePath();
  ctx.fillStyle = style.isDark ? 'rgba(2, 6, 23, 0.24)' : 'rgba(66, 86, 62, 0.08)';
  ctx.fill();

  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const p = basePts[i];
    if (i === 0) ctx.moveTo(p.x + sx * 0.68, p.y + sy * 0.68);
    else ctx.lineTo(p.x + sx * 0.68, p.y + sy * 0.68);
  }
  ctx.closePath();
  ctx.fillStyle = style.isDark ? 'rgba(2, 6, 23, 0.32)' : 'rgba(54, 72, 54, 0.13)';
  ctx.fill();

  // Compute signed area for outward edge normals
  let area2 = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const a = basePts[i];
    const c = basePts[(i + 1) % n];
    area2 += a.x * c.y - c.x * a.y;
    if (a.x < minX) minX = a.x;
    if (a.x > maxX) maxX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.y > maxY) maxY = a.y;
  }
  const windingSign = area2 >= 0 ? 1 : -1;

  // 2. Soft cream-pastel vertical walls sorted north-to-south
  const walls: Array<{ a: ScreenPt; b: ScreenPt; midY: number; shade: number }> = [];
  for (let i = 0; i < n; i++) {
    const a = basePts[i];
    const c = basePts[(i + 1) % n];
    const dx = c.x - a.x;
    const dy = c.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) continue;
    const nx = (-dy * windingSign) / len;
    const ny = (dx * windingSign) / len;
    if (ny < -0.18) continue;
    const light = nx * -0.5 + ny * 0.85;
    walls.push({ a, b: c, midY: (a.y + c.y) * 0.5, shade: light });
  }
  walls.sort((u, v) => u.midY - v.midY);

  const wallStroke = style.isDark ? 'rgba(15, 23, 42, 0.45)' : 'rgba(116, 96, 72, 0.22)';
  ctx.lineJoin = 'round';
  for (const w of walls) {
    ctx.beginPath();
    ctx.moveTo(w.a.x, w.a.y);
    ctx.lineTo(w.b.x, w.b.y);
    ctx.lineTo(w.b.x, w.b.y - h);
    ctx.lineTo(w.a.x, w.a.y - h);
    ctx.closePath();

    if (style.isDark) {
      const lum = Math.round(54 + Math.max(0, w.shade) * 24);
      ctx.fillStyle = `rgb(${lum + 2}, ${lum + 10}, ${lum + 20})`;
    } else {
      const lum = Math.round(234 + Math.max(-0.4, w.shade) * 18);
      ctx.fillStyle = `rgb(${Math.min(254, lum + 5)}, ${Math.min(249, lum)}, ${Math.max(204, lum - 18)})`;
    }
    ctx.fill();
    if (style.zoom >= 1.7) {
      ctx.strokeStyle = wallStroke;
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }

    // Soft warm storybook windows on close zoom
    if (style.zoom >= 2.6 && h >= 8) {
      const segLen = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
      if (segLen >= 16) {
        const winCount = Math.min(8, Math.floor(segLen / 10));
        const rows = b.levels >= 2 ? 2 : 1;
        ctx.strokeStyle = style.isDark ? 'rgba(254, 240, 138, 0.78)' : 'rgba(84, 114, 138, 0.5)';
        ctx.lineWidth = Math.min(2.8, h * 0.17);
        ctx.lineCap = 'round';
        for (let r = 0; r < rows; r++) {
          const wy = h * (rows === 2 ? (r === 0 ? 0.34 : 0.7) : 0.52);
          for (let k = 0; k < winCount; k++) {
            const t0 = (k + 0.25) / winCount;
            const t1 = (k + 0.7) / winCount;
            ctx.beginPath();
            ctx.moveTo(w.a.x + (w.b.x - w.a.x) * t0, w.a.y + (w.b.y - w.a.y) * t0 - wy);
            ctx.lineTo(w.a.x + (w.b.x - w.a.x) * t1, w.a.y + (w.b.y - w.a.y) * t1 - wy);
            ctx.stroke();
          }
        }
      }
    }
  }

  // 3. Soft sunlit watercolor rooftop polygon
  const roofPts: ScreenPt[] = basePts.map((p) => ({ x: p.x, y: p.y - h }));
  const roleTone = ROLE_WATERCOLOR_ROOFS[b.role];
  let roofLight: string;
  let roofDeep: string;
  if (b.role === 'residential') {
    const pair = (style.isDark ? COTTAGE_PASTELS_DARK : COTTAGE_PASTELS_DAY)[opts.colorSeed & 3];
    roofLight = pair[0];
    roofDeep = pair[1];
  } else {
    roofLight = style.isDark ? roleTone.lightDark : roleTone.lightDay;
    roofDeep = style.isDark ? roleTone.deepDark : roleTone.deepDay;
  }

  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const p = roofPts[i];
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();

  const grad = ctx.createLinearGradient(minX, minY - h, maxX, maxY - h);
  grad.addColorStop(0, roofLight);
  grad.addColorStop(1, roofDeep);
  ctx.fillStyle = grad;
  ctx.fill();

  if (style.snowy) {
    ctx.fillStyle = style.isDark ? 'rgba(222, 240, 255, 0.55)' : 'rgba(248, 252, 255, 0.76)';
    ctx.fill();
  }

  // Soft sunlit ridge/bevel highlight inside rooftop on close zoom
  if (style.zoom >= 1.8 && !style.snowy) {
    const rcx = (minX + maxX) * 0.5;
    const rcy = (minY + maxY) * 0.5 - h;
    ctx.beginPath();
    ctx.moveTo((minX + rcx) * 0.5, rcy);
    ctx.lineTo((maxX + rcx) * 0.5, rcy);
    ctx.strokeStyle = 'rgba(255, 253, 244, 0.34)';
    ctx.lineWidth = Math.max(1, Math.min(2.2, style.zoom * 0.45));
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Gentle watercolor sepia ink outline (or warm golden glow on active/hover)
  ctx.strokeStyle = opts.active
    ? '#f59e0b'
    : opts.hovered
      ? '#0ea5e9'
      : style.isDark
        ? roleTone.inkDark
        : roleTone.inkDay;
  ctx.lineWidth = opts.active ? 2.6 : opts.hovered ? 2.1 : style.zoom >= 1.8 ? 1.15 : 0.75;
  ctx.stroke();

  if (opts.active || opts.hovered) {
    ctx.fillStyle = opts.active ? 'rgba(251, 191, 36, 0.2)' : 'rgba(56, 189, 248, 0.16)';
    ctx.fill();
  }

  return roofPts;
}

/**
 * Draws a lush Snap Map × Watercolor tree with soft AO shadow,
 * layered translucent pigment puffs, and warm sunlit crown highlight.
 */
export function drawWatercolorTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  pine: boolean,
  snowy: boolean,
  isDark: boolean,
): void {
  // Soft rounded AO shadow
  ctx.beginPath();
  ctx.ellipse(x + size * 0.44, y + size * 0.22, size * 0.85, size * 0.42, 0.15, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? 'rgba(2, 6, 23, 0.3)' : 'rgba(58, 86, 54, 0.14)';
  ctx.fill();

  // Warm soft trunk
  ctx.fillStyle = isDark ? '#5c4234' : '#8b6343';
  ctx.fillRect(x - size * 0.12, y - size * 0.32, size * 0.24, size * 0.48);

  if (pine) {
    const deep = snowy ? (isDark ? '#325f55' : '#5f9486') : isDark ? '#1e5c40' : '#358458';
    const mid = snowy ? (isDark ? '#4a7a6e' : '#85b3a6') : isDark ? '#2a7552' : '#4fa36d';
    const tip = snowy ? 'rgba(246, 252, 255, 0.92)' : isDark ? '#42966b' : '#84c98b';

    // Lower soft rounded pine skirt
    ctx.beginPath();
    ctx.moveTo(x, y - size * 1.45);
    ctx.quadraticCurveTo(x - size * 0.88, y - size * 0.35, x - size * 0.72, y - size * 0.14);
    ctx.quadraticCurveTo(x, y + size * 0.04, x + size * 0.72, y - size * 0.14);
    ctx.quadraticCurveTo(x + size * 0.88, y - size * 0.35, x, y - size * 1.45);
    ctx.fillStyle = deep;
    ctx.fill();

    // Upper sunlit pine tier
    ctx.beginPath();
    ctx.moveTo(x, y - size * 1.92);
    ctx.quadraticCurveTo(x - size * 0.62, y - size * 0.95, x - size * 0.52, y - size * 0.78);
    ctx.quadraticCurveTo(x, y - size * 0.62, x + size * 0.52, y - size * 0.78);
    ctx.quadraticCurveTo(x + size * 0.62, y - size * 0.95, x, y - size * 1.92);
    ctx.fillStyle = mid;
    ctx.fill();

    // Sunlit watercolor highlight puff
    ctx.beginPath();
    ctx.arc(x - size * 0.1, y - size * 1.38, size * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = tip;
    ctx.fill();
  } else {
    const deep = snowy ? (isDark ? '#487064' : '#8cb8a8') : isDark ? '#246644' : '#539e62';
    const mid = snowy ? (isDark ? '#668f82' : '#b4d6c8') : isDark ? '#328256' : '#74bf73';
    const sun = snowy ? 'rgba(248, 252, 255, 0.88)' : isDark ? 'rgba(134, 214, 152, 0.45)' : 'rgba(232, 248, 178, 0.58)';

    // Three overlapping soft watercolor puffs
    ctx.beginPath();
    ctx.arc(x + size * 0.24, y - size * 0.78, size * 0.54, 0, Math.PI * 2);
    ctx.fillStyle = deep;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x - size * 0.22, y - size * 0.84, size * 0.56, 0, Math.PI * 2);
    ctx.arc(x, y - size * 1.12, size * 0.6, 0, Math.PI * 2);
    ctx.fillStyle = mid;
    ctx.fill();

    // Sunlit top-left watercolor wash
    ctx.beginPath();
    ctx.arc(x - size * 0.22, y - size * 1.18, size * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = sun;
    ctx.fill();
  }
}

/** Draws a gentle storybook wooden pier + softly bobbing boat on Lake Tsaplino. */
export function drawWatercolorPierAndBoat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  zoom: number,
  now: number,
  snowy: boolean,
): void {
  const s = Math.max(0.68, Math.min(1.5, 0.62 + zoom * 0.24));
  ctx.save();
  // Soft water ripple under boat
  const bob = Math.sin(now * 0.0022) * 1.2 * s;
  ctx.beginPath();
  ctx.ellipse(x + 11 * s, y + 3 * s + bob, 9.5 * s, 4.5 * s, -0.18, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Warm wooden pier planks
  ctx.fillStyle = '#9c6e44';
  ctx.beginPath();
  ctx.roundRect(x - 10 * s, y - 3.2 * s, 15 * s, 6.4 * s, 2 * s);
  ctx.fill();
  ctx.fillStyle = snowy ? '#e6f3fc' : '#d6a46c';
  ctx.fillRect(x - 9 * s, y - 2 * s, 13 * s, 4 * s);

  // Cute watercolor wooden rowboat
  ctx.beginPath();
  ctx.ellipse(x + 11 * s, y + 2 * s + bob, 7.2 * s, 3.2 * s, -0.18, 0, Math.PI * 2);
  ctx.fillStyle = '#b97b4c';
  ctx.fill();
  ctx.strokeStyle = '#784c2a';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** Draws a cute Snap-Map-style animated traffic signal at the single real OSM traffic_signals node. */
export function drawRealTrafficSignal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  zoom: number,
  now: number,
  highlighted: boolean,
): { hitR: number } {
  const s = Math.max(0.76, Math.min(1.55, 0.68 + zoom * 0.22));
  ctx.save();
  if (highlighted) {
    ctx.beginPath();
    ctx.arc(x, y - 9 * s, 15 * s, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(x + 4 * s, y + 2 * s, 6.5 * s, 2.5 * s, 0.15, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(54, 72, 54, 0.2)';
  ctx.fill();

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2.4 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + 1);
  ctx.lineTo(x, y - 16 * s);
  ctx.stroke();

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(x - 4 * s, y - 23 * s, 8 * s, 15 * s, 3 * s);
  ctx.fill();

  const phase = Math.floor((now / 1500) % 3);
  const lights: ReadonlyArray<[number, string, string]> = [
    [y - 19.5 * s, '#fb7185', '#4c1d24'],
    [y - 15.5 * s, '#fde047', '#4a3a12'],
    [y - 11.5 * s, '#4ade80', '#143822'],
  ];
  lights.forEach(([ly, onCol, offCol], idx) => {
    ctx.beginPath();
    ctx.arc(x, ly, 2.1 * s, 0, Math.PI * 2);
    ctx.fillStyle = phase === idx ? onCol : offCol;
    ctx.fill();
  });
  ctx.restore();
  return { hitR: Math.max(12, 15 * s) };
}
