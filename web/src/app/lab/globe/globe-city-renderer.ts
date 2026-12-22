import { DistrictLandmark, GlobeDistrictDef } from './globe-districts-data';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import {
  CityLonLat,
  SPB_BRIDGES,
  SPB_CENTRAL_ZONE,
  SPB_CITY_OUTLINE,
  SPB_LANDMARK_COORDS,
  SPB_NEVA_MAIN,
  SPB_ROADS,
  SPB_WATER_BRANCHES,
} from './globe-spb-data';
import { GlobeThemePalette } from './globe-themes';

export interface CityProjector {
  cx: number;
  cy: number;
  scalePxPerDegLat: number;
  cosLat: number;
  centerLon: number;
  centerLat: number;
  zoom: number;
}

export interface ProjectedCityPin {
  pin: GlobePinItem;
  x: number;
  y: number;
  steadyX: number;
  steadyY: number;
  baseX: number;
  baseY: number;
  radius: number;
}

export interface ProjectedCityLandmark {
  landmark: DistrictLandmark;
  x: number;
  y: number;
  radius: number;
  lat: number;
  lon: number;
}

export interface CityRenderState {
  width: number;
  height: number;
  dpr: number;
  panX: number;
  panY: number;
  zoom: number;
  sidebarOpen: boolean;
  now: number;
  theme: GlobeThemePalette;
  district: GlobeDistrictDef;
  showWaterways: boolean;
  showDistrictPolygon: boolean;
  showLandmarkLabels: boolean;
  pins: readonly GlobePinItem[];
  arcs: readonly GlobeArcPair[];
  activePinId: string | null;
  hoveredPinId: string | null;
  activeLandmarkId: string | null;
  hoveredLandmarkId: string | null;
  districtHovered: boolean;
  districtSelected: boolean;
  suppressActiveLabel?: boolean;
  pickHover: { sx: number; sy: number; lat: number; lon: number } | null;
}

export interface CityRenderResult {
  pins: ProjectedCityPin[];
  landmarks: ProjectedCityLandmark[];
  districtCenter: { x: number; y: number };
}

interface CityPalette {
  isRealistic: boolean;
  isDark: boolean;
  seaStops: readonly [string, string, string];
  seaGrid: string;
  seaWave: string;
  landShadow: string;
  landFill: readonly [string, string];
  landCoastGlow: string;
  landOutline: string;
  parkTint: string;
  roadMinor: string;
  roadPrimary: string;
  waterFill: string;
  waterHighlight: string;
  waterBank: string;
  bridgeDeck: string;
  bridgeGlow: string;
  districtFill: string;
  districtHoverFill: string;
  districtStroke: string;
  ink: string;
  labelBg: string;
  labelInk: string;
}

export function computeCityProjector(
  width: number,
  height: number,
  panX: number,
  panY: number,
  zoom: number,
  sidebarOpen: boolean,
): CityProjector {
  const sideOffset = sidebarOpen && width >= 900 ? 336 : 0;
  const availW = Math.max(300, width - sideOffset - 28);
  const availH = Math.max(280, height - 250);
  const centerLat = 59.918;
  const centerLon = 30.305;
  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  // Fit ~0.35 deg lat and ~0.53 deg lon (= 0.266 scaled deg) comfortably.
  const baseScale = Math.min(availW / 0.305, availH / 0.365) * 0.94;
  const cx = (sideOffset > 0 ? sideOffset + availW * 0.5 : width * 0.5) + panX;
  const cy = 196 + availH * 0.52 + panY;
  return {
    cx,
    cy,
    scalePxPerDegLat: baseScale * zoom,
    cosLat,
    centerLon,
    centerLat,
    zoom,
  };
}

export function projectLonLat(p: CityProjector, lon: number, lat: number): { x: number; y: number } {
  return {
    x: p.cx + (lon - p.centerLon) * p.cosLat * p.scalePxPerDegLat,
    y: p.cy - (lat - p.centerLat) * p.scalePxPerDegLat,
  };
}

export function screenToCityLonLat(p: CityProjector, sx: number, sy: number): { lat: number; lon: number } {
  const lon = p.centerLon + (sx - p.cx) / (p.cosLat * p.scalePxPerDegLat);
  const lat = p.centerLat - (sy - p.cy) / p.scalePxPerDegLat;
  return {
    lat: Math.round(lat * 10000) / 10000,
    lon: Math.round(lon * 10000) / 10000,
  };
}

function getCityPalette(theme: GlobeThemePalette): CityPalette {
  if (theme.id === 'realistic') {
    return {
      isRealistic: true,
      isDark: true,
      seaStops: ['#08182e', '#0d2545', '#061224'],
      seaGrid: 'rgba(148, 197, 255, 0.08)',
      seaWave: 'rgba(148, 210, 255, 0.14)',
      landShadow: 'rgba(2, 6, 18, 0.58)',
      landFill: ['#25364a', '#1b2839'],
      landCoastGlow: 'rgba(56, 189, 248, 0.25)',
      landOutline: 'rgba(125, 211, 252, 0.72)',
      parkTint: 'rgba(52, 140, 102, 0.24)',
      roadMinor: 'rgba(148, 163, 184, 0.26)',
      roadPrimary: 'rgba(251, 191, 36, 0.74)',
      waterFill: '#0e365e',
      waterHighlight: 'rgba(125, 211, 252, 0.22)',
      waterBank: 'rgba(186, 230, 253, 0.36)',
      bridgeDeck: '#fde68a',
      bridgeGlow: 'rgba(251, 191, 36, 0.5)',
      districtFill: 'rgba(245, 158, 11, 0.2)',
      districtHoverFill: 'rgba(250, 204, 21, 0.34)',
      districtStroke: '#fbbf24',
      ink: '#f8fafc',
      labelBg: 'rgba(8, 17, 36, 0.92)',
      labelInk: '#f8fafc',
    };
  }
  if (theme.id === 'night') {
    return {
      isRealistic: true,
      isDark: true,
      seaStops: ['#0c1530', '#12214a', '#0a1026'],
      seaGrid: 'rgba(125, 211, 252, 0.1)',
      seaWave: 'rgba(103, 232, 249, 0.2)',
      landShadow: 'rgba(3, 7, 24, 0.6)',
      landFill: ['#1f2d52', '#172242'],
      landCoastGlow: 'rgba(45, 212, 191, 0.28)',
      landOutline: '#5eead4',
      parkTint: 'rgba(16, 185, 129, 0.18)',
      roadMinor: 'rgba(148, 163, 184, 0.24)',
      roadPrimary: '#fde047',
      waterFill: '#133163',
      waterHighlight: 'rgba(94, 234, 212, 0.26)',
      waterBank: 'rgba(103, 232, 249, 0.42)',
      bridgeDeck: '#fef08a',
      bridgeGlow: 'rgba(253, 224, 71, 0.65)',
      districtFill: 'rgba(56, 189, 248, 0.22)',
      districtHoverFill: 'rgba(56, 189, 248, 0.36)',
      districtStroke: '#38bdf8',
      ink: '#f8fafc',
      labelBg: 'rgba(11, 17, 38, 0.92)',
      labelInk: '#f8fafc',
    };
  }
  if (theme.id === 'pastel') {
    return {
      isRealistic: false,
      isDark: false,
      seaStops: ['#bfeefb', '#a2dff4', '#8ccce8'],
      seaGrid: 'rgba(76, 109, 140, 0.1)',
      seaWave: 'rgba(255, 255, 255, 0.56)',
      landShadow: 'rgba(76, 109, 140, 0.2)',
      landFill: ['#f8f3e3', '#e8efd8'],
      landCoastGlow: 'rgba(255, 253, 248, 0.85)',
      landOutline: '#4c7566',
      parkTint: 'rgba(134, 217, 182, 0.38)',
      roadMinor: 'rgba(148, 163, 184, 0.34)',
      roadPrimary: '#f59e0b',
      waterFill: '#87d8f2',
      waterHighlight: 'rgba(255, 255, 255, 0.5)',
      waterBank: '#4c7566',
      bridgeDeck: '#fffdf7',
      bridgeGlow: 'rgba(251, 191, 36, 0.25)',
      districtFill: 'rgba(245, 158, 11, 0.22)',
      districtHoverFill: 'rgba(245, 158, 11, 0.36)',
      districtStroke: '#d97706',
      ink: '#2f2b45',
      labelBg: 'rgba(255, 253, 248, 0.95)',
      labelInk: '#2f2b45',
    };
  }
  return {
    isRealistic: false,
    isDark: false,
    seaStops: ['#79ddff', '#45b7ec', '#2c88cc'],
    seaGrid: 'rgba(255, 255, 255, 0.14)',
    seaWave: 'rgba(255, 255, 255, 0.44)',
    landShadow: 'rgba(17, 56, 94, 0.24)',
    landFill: ['#c8f0a4', '#9be29b'],
    landCoastGlow: 'rgba(255, 247, 209, 0.72)',
    landOutline: '#1c5c43',
    parkTint: 'rgba(52, 199, 121, 0.26)',
    roadMinor: 'rgba(255, 255, 255, 0.52)',
    roadPrimary: '#f59e0b',
    waterFill: '#42b8ee',
    waterHighlight: 'rgba(224, 247, 255, 0.45)',
    waterBank: '#1c5c43',
    bridgeDeck: '#fef3c7',
    bridgeGlow: 'rgba(245, 158, 11, 0.28)',
    districtFill: 'rgba(245, 158, 11, 0.26)',
    districtHoverFill: 'rgba(245, 158, 11, 0.42)',
    districtStroke: '#b45309',
    ink: '#173042',
    labelBg: 'rgba(255, 255, 255, 0.95)',
    labelInk: '#173042',
  };
}

function traceLonLatPoly(ctx: CanvasRenderingContext2D, p: CityProjector, pts: readonly CityLonLat[], close = false): void {
  if (pts.length === 0) return;
  const first = projectLonLat(p, pts[0][0], pts[0][1]);
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < pts.length; i++) {
    const pt = projectLonLat(p, pts[i][0], pts[i][1]);
    ctx.lineTo(pt.x, pt.y);
  }
  if (close) ctx.closePath();
}

/** 60 FPS Canvas2D renderer for City overview (Path A: SPb city contour + 1 district + landmarks). */
export class GlobeCityRenderer {
  render(ctx: CanvasRenderingContext2D, state: CityRenderState): CityRenderResult {
    const { width, height, dpr, now } = state;
    const pal = getCityPalette(state.theme);
    const p = computeCityProjector(width, height, state.panX, state.panY, state.zoom, state.sidebarOpen);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.drawSeaBackdrop(ctx, width, height, p, pal, now);
    this.drawCityContour(ctx, p, pal);
    if (state.showWaterways) {
      this.drawWaterwaysAndBridges(ctx, p, pal, now);
    }
    const districtCenter = this.drawCentralDistrict(ctx, p, pal, state, now);
    const landmarks = this.drawLandmarks(ctx, p, pal, state);
    this.drawArcs(ctx, p, state, now);
    const pins = this.drawPins(ctx, p, state, now);
    if (state.pickHover) {
      this.drawPickReticle(ctx, pal, state.pickHover.sx, state.pickHover.sy);
    }

    ctx.restore();
    return { pins, landmarks, districtCenter };
  }

  private drawSeaBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    p: CityProjector,
    pal: CityPalette,
    now: number,
  ): void {
    const grad = ctx.createRadialGradient(p.cx - w * 0.16, p.cy - h * 0.12, 40, p.cx, p.cy, Math.max(w, h) * 0.85);
    grad.addColorStop(0, pal.seaStops[0]);
    grad.addColorStop(0.55, pal.seaStops[1]);
    grad.addColorStop(1, pal.seaStops[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Latitude / longitude engineering grid for scale & coordinates context
    ctx.save();
    ctx.strokeStyle = pal.seaGrid;
    ctx.lineWidth = 1;
    for (let lon = 30.0; lon <= 30.65; lon += 0.08) {
      const a = projectLonLat(p, lon, 59.7);
      const b = projectLonLat(p, lon, 60.15);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (let lat = 59.74; lat <= 60.12; lat += 0.04) {
      const a = projectLonLat(p, 29.95, lat);
      const b = projectLonLat(p, 30.65, lat);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Playful wave glints in the Gulf of Finland
    ctx.strokeStyle = pal.seaWave;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const drift = ((now * 0.014) % 24) - 12;
    const waves: ReadonlyArray<readonly [number, number]> = [
      [30.09, 59.95], [30.12, 59.91], [30.07, 59.87], [30.15, 59.93], [30.14, 59.97],
    ];
    for (let i = 0; i < waves.length; i++) {
      const pt = projectLonLat(p, waves[i][0], waves[i][1]);
      const ox = pt.x + drift * (i % 2 === 0 ? 0.6 : -0.4);
      ctx.beginPath();
      ctx.moveTo(ox - 12, pt.y);
      ctx.quadraticCurveTo(ox - 4, pt.y - 3, ox + 4, pt.y);
      ctx.quadraticCurveTo(ox + 10, pt.y + 3, ox + 16, pt.y);
      ctx.stroke();
    }

    // Gulf watermark label
    const gulf = projectLonLat(p, 30.068, 59.918);
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    ctx.fillStyle = pal.isDark ? 'rgba(186, 230, 253, 0.45)' : 'rgba(255, 255, 255, 0.72)';
    ctx.textAlign = 'center';
    ctx.fillText('ФИНСКИЙ ЗАЛИВ', gulf.x, gulf.y);
    ctx.restore();
  }

  private drawCityContour(ctx: CanvasRenderingContext2D, p: CityProjector, pal: CityPalette): void {
    // Drop shadow under city plate
    ctx.save();
    ctx.translate(0, pal.isRealistic ? 6 : 9);
    ctx.beginPath();
    traceLonLatPoly(ctx, p, SPB_CITY_OUTLINE, true);
    ctx.fillStyle = pal.landShadow;
    ctx.fill();
    ctx.restore();

    // City landmass polygon
    ctx.save();
    ctx.beginPath();
    traceLonLatPoly(ctx, p, SPB_CITY_OUTLINE, true);
    const tl = projectLonLat(p, 30.08, 60.08);
    const br = projectLonLat(p, 30.52, 59.76);
    const landGrad = ctx.createLinearGradient(tl.x, tl.y, br.x, br.y);
    landGrad.addColorStop(0, pal.landFill[0]);
    landGrad.addColorStop(1, pal.landFill[1]);
    ctx.fillStyle = landGrad;
    ctx.fill();

    // Clip interior texture details cleanly inside the city contour
    ctx.save();
    ctx.clip();

    // Stylized park blobs (Krestovsky / Sosnovka / South) for visual depth
    const parks: ReadonlyArray<readonly [number, number, number]> = [
      [30.255, 59.972, 0.017], [30.345, 60.018, 0.022], [30.315, 59.865, 0.018], [30.445, 59.948, 0.02],
    ];
    ctx.fillStyle = pal.parkTint;
    for (const [lon, lat, rad] of parks) {
      const c = projectLonLat(p, lon, lat);
      const r = rad * p.scalePxPerDegLat;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, r * 0.9, r * 0.65, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Arterial roads (КАД/ЗСД + Невский)
    for (const road of SPB_ROADS) {
      ctx.beginPath();
      traceLonLatPoly(ctx, p, road.pts, false);
      ctx.strokeStyle = road.primary ? pal.roadPrimary : pal.roadMinor;
      ctx.lineWidth = road.primary ? Math.max(2.2, 2.8 * Math.sqrt(p.zoom)) : Math.max(1.2, 1.5 * Math.sqrt(p.zoom));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (!road.primary) ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Inner shoreline glow + crisp outer boundary contour
    ctx.beginPath();
    traceLonLatPoly(ctx, p, SPB_CITY_OUTLINE, true);
    ctx.strokeStyle = pal.landCoastGlow;
    ctx.lineWidth = pal.isRealistic ? 5 : 6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.strokeStyle = pal.landOutline;
    ctx.lineWidth = pal.isRealistic ? 1.8 : 2.6;
    ctx.stroke();

    // City contour corner caption
    const north = projectLonLat(p, 30.32, 60.068);
    ctx.font = '800 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.isDark ? 'rgba(226, 232, 240, 0.72)' : 'rgba(23, 48, 66, 0.65)';
    ctx.fillText('КОНТУР САНКТ-ПЕТЕРБУРГА (OSM)', north.x, north.y - 10);
    ctx.restore();
  }

  private drawWaterwaysAndBridges(
    ctx: CanvasRenderingContext2D,
    p: CityProjector,
    pal: CityPalette,
    now: number,
  ): void {
    const baseW = Math.max(6, (p.scalePxPerDegLat / 1400) * 10);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawChannel = (pts: readonly CityLonLat[], mult: number) => {
      ctx.beginPath();
      traceLonLatPoly(ctx, p, pts, false);
      ctx.strokeStyle = pal.waterBank;
      ctx.lineWidth = baseW * mult + 2.4;
      ctx.stroke();

      ctx.strokeStyle = pal.waterFill;
      ctx.lineWidth = baseW * mult;
      ctx.stroke();

      ctx.strokeStyle = pal.waterHighlight;
      ctx.lineWidth = Math.max(1.2, baseW * mult * 0.28);
      ctx.stroke();
    };

    for (const branch of SPB_WATER_BRANCHES) {
      drawChannel(branch.pts, branch.width);
    }
    drawChannel(SPB_NEVA_MAIN, 1.15);

    // Bridges (with drawbridge spans gently raised in realistic/night mode!)
    const lift = pal.isDark ? 0.55 + Math.sin(now * 0.0014) * 0.08 : 0;
    for (const br of SPB_BRIDGES) {
      const a = projectLonLat(p, br.a[0], br.a[1]);
      const b = projectLonLat(p, br.b[0], br.b[1]);
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      ctx.strokeStyle = pal.bridgeGlow;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = pal.bridgeDeck;
      ctx.lineWidth = 2.6;
      if (lift > 0.1 && br.drawbridge) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(a.x + dx * 0.42, a.y + dy * 0.42 - 6 * lift);
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - dx * 0.42, b.y - dy * 0.42 - 6 * lift);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      if (p.zoom >= 1.5) {
        ctx.font = '700 9px Inter, system-ui, sans-serif';
        ctx.fillStyle = pal.ink;
        ctx.textAlign = 'center';
        ctx.fillText(br.name, mx, my - 7);
      }
    }
    ctx.restore();
  }

  private drawCentralDistrict(
    ctx: CanvasRenderingContext2D,
    p: CityProjector,
    pal: CityPalette,
    state: CityRenderState,
    now: number,
  ): { x: number; y: number } {
    const c = projectLonLat(p, SPB_CENTRAL_ZONE.center.lon, SPB_CENTRAL_ZONE.center.lat);
    if (!state.showDistrictPolygon) return c;

    const highlighted = state.districtHovered || state.districtSelected;
    const pulse = highlighted ? 0.5 + 0.5 * Math.sin(now * 0.005) : 0;

    ctx.save();
    ctx.beginPath();
    traceLonLatPoly(ctx, p, SPB_CENTRAL_ZONE.ring, true);
    ctx.fillStyle = highlighted ? pal.districtHoverFill : pal.districtFill;
    ctx.fill();

    // Subtle glow border
    ctx.strokeStyle = pal.districtStroke;
    ctx.lineWidth = highlighted ? 3.2 + pulse * 0.8 : 2.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Dashed inner rim for "1 highlighted urban district" legibility
    ctx.strokeStyle = pal.isDark ? 'rgba(255, 255, 255, 0.55)' : 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    // District name pill right below center so landmarks around Neva remain clear
    const labelY = c.y + 16;
    const text = `🏛️ ${SPB_CENTRAL_ZONE.name}`;
    ctx.font = '800 10px Inter, system-ui, sans-serif';
    const tw = ctx.measureText(text).width + 14;
    ctx.fillStyle = pal.labelBg;
    ctx.strokeStyle = pal.districtStroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(c.x - tw * 0.5, labelY - 10, tw, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.labelInk;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, c.x, labelY - 0.5);

    ctx.restore();
    return c;
  }

  private drawLandmarks(
    ctx: CanvasRenderingContext2D,
    p: CityProjector,
    pal: CityPalette,
    state: CityRenderState,
  ): ProjectedCityLandmark[] {
    const out: ProjectedCityLandmark[] = [];
    for (const lm of state.district.landmarks) {
      const geo = SPB_LANDMARK_COORDS[lm.id] ?? { lat: state.district.center.lat, lon: state.district.center.lon };
      const pt = projectLonLat(p, geo.lon, geo.lat);
      const active = state.activeLandmarkId === lm.id || state.hoveredLandmarkId === lm.id;
      const radius = active ? 15 : 12;

      ctx.save();
      if (active) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius + 5, 0, Math.PI * 2);
        ctx.fillStyle = `${lm.accentColor}38`;
        ctx.fill();
      }
      // Small stylized base block/pin
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = pal.labelBg;
      ctx.fill();
      ctx.lineWidth = active ? 2.6 : 1.8;
      ctx.strokeStyle = lm.accentColor;
      ctx.stroke();

      ctx.font = `${active ? 14 : 12}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lm.emoji, pt.x, pt.y + 0.5);

      if (state.showLandmarkLabels || active || p.zoom >= 1.85) {
        ctx.font = '700 10px Inter, system-ui, sans-serif';
        const tw = ctx.measureText(lm.title).width + 12;
        const labelShift: Record<string, readonly [number, number]> = {
          'palace-bridge': [-tw * 0.48 - 10, -(radius + 14)],
          hermitage: [-tw * 0.42 - 6, radius + 11],
          'spas-na-krovi': [12, -(radius + 14)],
          smolny: [tw * 0.48 + 10, -4],
          'moskovsky-station': [tw * 0.2, radius + 13],
          lakhta: [0, radius + 12],
        };
        const shift = labelShift[lm.id] ?? [0, radius + 12];
        const lx = pt.x + shift[0];
        const ly = pt.y + shift[1];
        ctx.fillStyle = pal.labelBg;
        ctx.beginPath();
        ctx.roundRect(lx - tw * 0.5, ly - 8.5, tw, 17, 8);
        ctx.fill();
        ctx.strokeStyle = `${lm.accentColor}88`;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = pal.labelInk;
        ctx.fillText(lm.title, lx, ly + 0.5);
      }
      ctx.restore();

      out.push({ landmark: lm, x: pt.x, y: pt.y, radius: radius + 4, lat: geo.lat, lon: geo.lon });
    }
    return out;
  }

  private drawArcs(ctx: CanvasRenderingContext2D, p: CityProjector, state: CityRenderState, now: number): void {
    if (state.arcs.length === 0) return;
    ctx.save();
    for (let i = 0; i < state.arcs.length; i++) {
      const arc = state.arcs[i];
      const a = projectLonLat(p, arc.from.lon, arc.from.lat);
      const b = projectLonLat(p, arc.to.lon, arc.to.lat);
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5 - Math.min(72, Math.hypot(b.x - a.x, b.y - a.y) * 0.35 + 14);
      const isActiveArc = arc.from.id === state.activePinId || arc.to.id === state.activePinId;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.strokeStyle = isActiveArc ? '#f59e0b' : arc.color || state.theme.arcFallback;
      ctx.globalAlpha = isActiveArc ? 0.92 : (arc.weight ?? 0.65);
      ctx.lineWidth = isActiveArc ? 2.6 : 1.9;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -(now * 0.025 + i * 7);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPins(ctx: CanvasRenderingContext2D, p: CityProjector, state: CityRenderState, now: number): ProjectedCityPin[] {
    const out: ProjectedCityPin[] = [];
    for (let i = 0; i < state.pins.length; i++) {
      const pin = state.pins[i];
      const base = projectLonLat(p, pin.lon, pin.lat);
      const isSelected = state.activePinId === pin.id;
      const isHover = state.hoveredPinId === pin.id;
      const bob = Math.sin(now * 0.004 + i * 1.3) * (isSelected ? 3.4 : 1.8);
      const headY = base.y - 18 + bob;
      const steadyY = base.y - 18;
      const rad = isSelected || isHover ? 13 : 10.5;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(base.x, base.y + 1, 6, 3, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x, headY + rad * 0.6);
      ctx.strokeStyle = pin.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(base.x, headY, rad, 0, Math.PI * 2);
      ctx.fillStyle = pin.accentBg;
      ctx.fill();
      ctx.lineWidth = isSelected ? 2.8 : 2;
      ctx.strokeStyle = pin.color;
      ctx.stroke();

      ctx.font = `${isSelected ? 13 : 11}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pin.emoji, base.x, headY + 0.5);
      ctx.restore();

      out.push({
        pin,
        x: base.x,
        y: headY,
        steadyX: base.x,
        steadyY,
        baseX: base.x,
        baseY: base.y,
        radius: rad + 4,
      });
    }
    return out;
  }

  private drawPickReticle(ctx: CanvasRenderingContext2D, pal: CityPalette, sx: number, sy: number): void {
    ctx.save();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx - 18, sy);
    ctx.lineTo(sx + 18, sy);
    ctx.moveTo(sx, sy - 18);
    ctx.lineTo(sx, sy + 18);
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }
}
