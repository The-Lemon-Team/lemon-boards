import {
  DistrictLandmark,
  GlobeDistrictDef,
  geoToDistrictUV,
} from './globe-districts-data';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import { GlobeThemePalette } from './globe-themes';

export interface IsoProjector {
  cx: number;
  cy: number;
  tileHalfW: number;
  tileHalfH: number;
  elevScale: number;
  zoom: number;
}

export interface ProjectedDistrictPin {
  pin: GlobePinItem;
  x: number;
  y: number;
  steadyX: number;
  steadyY: number;
  baseX: number;
  baseY: number;
  radius: number;
}

export interface ProjectedDistrictLandmark {
  landmark: DistrictLandmark;
  x: number;
  y: number;
  radius: number;
}

export interface DistrictRenderState {
  width: number;
  height: number;
  dpr: number;
  panX: number;
  panY: number;
  zoom: number;
  sidebarOpen?: boolean;
  now: number;
  theme: GlobeThemePalette;
  district: GlobeDistrictDef;
  boardTitle: string;
  showSubwayCutaway: boolean;
  showTraffic: boolean;
  showLandmarkLabels: boolean;
  pins: readonly GlobePinItem[];
  arcs: readonly GlobeArcPair[];
  activePinId: string | null;
  hoveredPinId: string | null;
  activeLandmarkId: string | null;
  hoveredLandmarkId: string | null;
  suppressActiveLabel?: boolean;
  pickHover: { sx: number; sy: number; u: number; v: number; lat: number; lon: number } | null;
}

export interface DistrictRenderResult {
  pins: ProjectedDistrictPin[];
  landmarks: ProjectedDistrictLandmark[];
}

interface DistrictPalette {
  isNight: boolean;
  skyStops: readonly [string, string, string];
  ink: string;
  slabShadow: string;
  sidewalk: string;
  curb: string;
  asphalt: string;
  plaza: string;
  plazaAccent: string;
  laneYellow: string;
  crosswalk: string;
  earthTop: string;
  earthDeep: string;
  subwayWall: string;
  subwayFloor: string;
  subwayTrim: string;
  windowLit: string;
  windowDim: string;
  neonCyan: string;
  neonPink: string;
  neonGold: string;
  neonMint: string;
  tktsRed: string;
  tktsRedDark: string;
  taxiBody: string;
}

export function computeDistrictProjector(
  width: number,
  height: number,
  panX: number,
  panY: number,
  zoom: number,
  sidebarOpen = false,
): IsoProjector {
  const sideOffset = sidebarOpen && width >= 900 ? 336 : 0;
  const availW = Math.max(300, width - sideOffset - 24);
  const availH = Math.max(280, height - 290);
  const base = Math.min(availW * 0.56, availH * 0.76) * zoom;
  const defaultCx = sideOffset > 0 ? sideOffset + availW * 0.5 : width * 0.5;
  const defaultCy = 232 + availH * 0.55;
  return {
    cx: defaultCx + panX,
    cy: defaultCy + panY,
    tileHalfW: base * 0.42,
    tileHalfH: base * 0.225,
    elevScale: base * 0.34,
    zoom,
  };
}

export function isoProject(p: IsoProjector, u: number, v: number, h = 0): { x: number; y: number } {
  return {
    x: p.cx + (u - v) * p.tileHalfW,
    y: p.cy + (u + v) * p.tileHalfH - h * p.elevScale,
  };
}

export function screenToIsoUV(
  p: IsoProjector,
  sx: number,
  sy: number,
): { u: number; v: number } | null {
  if (p.tileHalfW <= 1 || p.tileHalfH <= 1) return null;
  const dx = (sx - p.cx) / p.tileHalfW;
  const dy = (sy - p.cy) / p.tileHalfH;
  const u = (dx + dy) * 0.5;
  const v = (dy - dx) * 0.5;
  if (Math.abs(u) > 1.02 || Math.abs(v) > 1.02) return null;
  return { u, v };
}

function getDistrictPalette(theme: GlobeThemePalette): DistrictPalette {
  if (theme.id === 'night' || theme.id === 'realistic') {
    return {
      isNight: true,
      skyStops: theme.id === 'night' ? ['#0b1026', '#161b42', '#1c1538'] : ['#060b1a', '#0c1833', '#071022'],
      ink: '#091124',
      slabShadow: 'rgba(2, 6, 23, 0.58)',
      sidewalk: '#384664',
      curb: '#4f6082',
      asphalt: '#1e263b',
      plaza: '#b84b44',
      plazaAccent: '#df6b57',
      laneYellow: '#facc15',
      crosswalk: 'rgba(241, 245, 249, 0.85)',
      earthTop: '#4c3638',
      earthDeep: '#2e2129',
      subwayWall: '#cbd5e1',
      subwayFloor: '#334155',
      subwayTrim: '#38bdf8',
      windowLit: '#fde047',
      windowDim: '#24304c',
      neonCyan: '#38bdf8',
      neonPink: '#fb7185',
      neonGold: '#fde047',
      neonMint: '#34d399',
      tktsRed: '#ef4444',
      tktsRedDark: '#991b1b',
      taxiBody: '#facc15',
    };
  }
  if (theme.id === 'pastel') {
    return {
      isNight: false,
      skyStops: ['#fff6e8', '#f5efff', '#e8fbf4'],
      ink: '#313d57',
      slabShadow: 'rgba(71, 85, 118, 0.2)',
      sidewalk: '#ede7df',
      curb: '#d6cdc2',
      asphalt: '#59657d',
      plaza: '#f28b7d',
      plazaAccent: '#f9ada0',
      laneYellow: '#fde047',
      crosswalk: '#fffdf8',
      earthTop: '#c29274',
      earthDeep: '#966b58',
      subwayWall: '#faf7f2',
      subwayFloor: '#64748b',
      subwayTrim: '#8b5cf6',
      windowLit: '#fef08a',
      windowDim: '#9eb1cc',
      neonCyan: '#67e8f9',
      neonPink: '#f9a8d4',
      neonGold: '#fde047',
      neonMint: '#6ee7b7',
      tktsRed: '#f45b69',
      tktsRedDark: '#be3447',
      taxiBody: '#fde047',
    };
  }
  return {
    isNight: false,
    skyStops: ['#cdeeff', '#ecf8ff', '#fff5d8'],
    ink: '#173042',
    slabShadow: 'rgba(17, 52, 84, 0.24)',
    sidewalk: '#e7e2d8',
    curb: '#cbc4b8',
    asphalt: '#3e4a61',
    plaza: '#eb6c57',
    plazaAccent: '#f7937d',
    laneYellow: '#fde047',
    crosswalk: '#ffffff',
    earthTop: '#a46b4c',
    earthDeep: '#744835',
    subwayWall: '#f1f5f9',
    subwayFloor: '#475569',
    subwayTrim: '#0ea5e9',
    windowLit: '#fef08a',
    windowDim: '#7a92b5',
    neonCyan: '#22d3ee',
    neonPink: '#fb7185',
    neonGold: '#fde047',
    neonMint: '#34d399',
    tktsRed: '#ef4444',
    tktsRedDark: '#b91c1c',
    taxiBody: '#facc15',
  };
}

function bwayCenterU(v: number): number {
  return 0.22 * v;
}

function seventhCenterU(v: number): number {
  return 0.02 - 0.18 * v;
}

/** Pure Canvas2D 60 FPS cartoon cutaway diorama renderer for detailed globe districts. */
export class GlobeDistrictRenderer {
  draw(ctx: CanvasRenderingContext2D, state: DistrictRenderState): DistrictRenderResult {
    const { width, height, dpr, panX, panY, zoom, sidebarOpen, now, theme } = state;
    const pal = getDistrictPalette(theme);
    const proj = computeDistrictProjector(width, height, panX, panY, zoom, Boolean(sidebarOpen));

    ctx.save();
    ctx.scale(dpr, dpr);

    this.drawSkyBackdrop(ctx, width, height, now, pal, theme);
    this.drawFloatingShadow(ctx, proj, pal);

    // Cutaway underground faces (subway tunnel + pipes) + top sidewalk slab
    this.drawSlabAndCutaway(ctx, proj, now, pal, state.showSubwayCutaway);

    // Street bowtie (Broadway x 7th Ave + cross streets + Duffy Square plaza)
    this.drawBowtieStreets(ctx, proj, now, pal);

    // Surface vehicles, steam vents & pedestrians
    if (state.showTraffic) {
      this.drawTrafficAndStreetLife(ctx, proj, now, pal);
    }

    // Painter's sorted 2.5D buildings, TKTS stairs, One Times Square, Nasdaq & animated neon billboards
    this.drawTimesSquareArchitecture(ctx, proj, now, pal, state);

    // Great-arc links between pins inside the district
    if (state.arcs.length > 0) {
      this.drawDistrictArcs(ctx, proj, state, now, pal);
    }

    // Interactive landmarks & board note pins
    const landmarks = this.drawLandmarkBadges(ctx, proj, state, now, pal);
    if (state.pickHover) {
      this.drawPickPreview(ctx, proj, state.pickHover, theme, now);
    }
    const pins = this.drawPins(ctx, proj, state, now, pal);

    ctx.restore();
    return { pins, landmarks };
  }

  private drawSkyBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    now: number,
    pal: DistrictPalette,
    theme: GlobeThemePalette,
  ): void {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, pal.skyStops[0]);
    grad.addColorStop(0.55, pal.skyStops[1]);
    grad.addColorStop(1, pal.skyStops[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (pal.isNight) {
      // Sweeping Broadway spotlight beams + stars
      ctx.save();
      for (let i = 0; i < 2; i++) {
        const angle = -Math.PI * 0.5 + Math.sin(now * 0.0008 + i * 2.1) * 0.32;
        const ox = w * (0.36 + i * 0.28);
        const oy = h * 0.72;
        const beamGrad = ctx.createLinearGradient(ox, oy, ox + Math.cos(angle) * h, oy + Math.sin(angle) * h);
        beamGrad.addColorStop(0, 'rgba(253, 224, 71, 0.16)');
        beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(ox - 16, oy);
        ctx.lineTo(ox + Math.cos(angle - 0.09) * h * 1.1, oy + Math.sin(angle - 0.09) * h * 1.1);
        ctx.lineTo(ox + Math.cos(angle + 0.09) * h * 1.1, oy + Math.sin(angle + 0.09) * h * 1.1);
        ctx.lineTo(ox + 16, oy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = theme.starColor;
      for (let i = 0; i < 28; i++) {
        const sx = ((i * 197 + 43) % 100) * 0.01 * w;
        const sy = ((i * 131 + 19) % 55) * 0.01 * h;
        ctx.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(now * 0.0018 + i));
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 3) * 0.6 + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    // Soft floating cartoon sky clouds behind the diorama
    ctx.save();
    ctx.fillStyle = theme.cloudFill;
    for (let i = 0; i < 4; i++) {
      const cx = (((now * 0.014 + i * 280) % (w + 260)) - 130);
      const cy = h * (0.14 + (i % 3) * 0.11);
      const s = 0.8 + (i % 2) * 0.35;
      ctx.beginPath();
      ctx.arc(cx, cy, 20 * s, 0, Math.PI * 2);
      ctx.arc(cx + 18 * s, cy - 8 * s, 24 * s, 0, Math.PI * 2);
      ctx.arc(cx + 38 * s, cy, 18 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFloatingShadow(ctx: CanvasRenderingContext2D, p: IsoProjector, pal: DistrictPalette): void {
    const a = isoProject(p, -1, -1, -0.46);
    const b = isoProject(p, 1, -1, -0.46);
    const c = isoProject(p, 1, 1, -0.46);
    const d = isoProject(p, -1, 1, -0.46);
    ctx.save();
    ctx.fillStyle = pal.slabShadow;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawSlabAndCutaway(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    now: number,
    pal: DistrictPalette,
    showSubwayCutaway: boolean,
  ): void {
    const depth = -0.34;
    const nw = isoProject(p, -1, -1, 0);
    const ne = isoProject(p, 1, -1, 0);
    const se = isoProject(p, 1, 1, 0);
    const sw = isoProject(p, -1, 1, 0);
    const swB = isoProject(p, -1, 1, depth);
    const seB = isoProject(p, 1, 1, depth);
    const neB = isoProject(p, 1, -1, depth);

    ctx.save();
    ctx.lineJoin = 'round';

    // Top sidewalk base
    ctx.fillStyle = pal.sidewalk;
    ctx.beginPath();
    ctx.moveTo(nw.x, nw.y);
    ctx.lineTo(ne.x, ne.y);
    ctx.lineTo(se.x, se.y);
    ctx.lineTo(sw.x, sw.y);
    ctx.closePath();
    ctx.fill();

    // Front-left cutaway wall (v = +1, u: -1 -> +1)
    ctx.fillStyle = pal.earthTop;
    ctx.beginPath();
    ctx.moveTo(sw.x, sw.y);
    ctx.lineTo(se.x, se.y);
    ctx.lineTo(seB.x, seB.y);
    ctx.lineTo(swB.x, swB.y);
    ctx.closePath();
    ctx.fill();

    // Lower earth rock layer
    const swMid = isoProject(p, -1, 1, -0.11);
    const seMid = isoProject(p, 1, 1, -0.11);
    ctx.fillStyle = pal.earthDeep;
    ctx.beginPath();
    ctx.moveTo(swMid.x, swMid.y);
    ctx.lineTo(seMid.x, seMid.y);
    ctx.lineTo(seB.x, seB.y);
    ctx.lineTo(swB.x, swB.y);
    ctx.closePath();
    ctx.fill();

    // Front-right cutaway wall (u = +1, v: -1 -> +1)
    ctx.fillStyle = pal.earthTop;
    ctx.beginPath();
    ctx.moveTo(se.x, se.y);
    ctx.lineTo(ne.x, ne.y);
    ctx.lineTo(neB.x, neB.y);
    ctx.lineTo(seB.x, seB.y);
    ctx.closePath();
    ctx.fill();

    const neMid = isoProject(p, 1, -1, -0.11);
    ctx.fillStyle = pal.earthDeep;
    ctx.beginPath();
    ctx.moveTo(seMid.x, seMid.y);
    ctx.lineTo(neMid.x, neMid.y);
    ctx.lineTo(neB.x, neB.y);
    ctx.lineTo(seB.x, seB.y);
    ctx.closePath();
    ctx.fill();

    // Curb top lip on cutaway edges
    const swC = isoProject(p, -1, 1, -0.032);
    const seC = isoProject(p, 1, 1, -0.032);
    const neC = isoProject(p, 1, -1, -0.032);
    ctx.fillStyle = pal.curb;
    ctx.beginPath();
    ctx.moveTo(sw.x, sw.y);
    ctx.lineTo(se.x, se.y);
    ctx.lineTo(seC.x, seC.y);
    ctx.lineTo(swC.x, swC.y);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(se.x, se.y);
    ctx.lineTo(ne.x, ne.y);
    ctx.lineTo(neC.x, neC.y);
    ctx.lineTo(seC.x, seC.y);
    ctx.closePath();
    ctx.fill();

    if (showSubwayCutaway) {
      this.drawSubwayStationCutaway(ctx, p, now, pal);
      this.drawUtilityPipesCutaway(ctx, p, pal);
    }

    // Crisp comic ink outline around the whole cutaway block
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = Math.max(1.8, 2.2 * p.zoom);
    ctx.beginPath();
    ctx.moveTo(nw.x, nw.y);
    ctx.lineTo(ne.x, ne.y);
    ctx.lineTo(neB.x, neB.y);
    ctx.lineTo(seB.x, seB.y);
    ctx.lineTo(swB.x, swB.y);
    ctx.lineTo(sw.x, sw.y);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(sw.x, sw.y);
    ctx.lineTo(se.x, se.y);
    ctx.lineTo(ne.x, ne.y);
    ctx.moveTo(se.x, se.y);
    ctx.lineTo(seB.x, seB.y);
    ctx.stroke();
    ctx.restore();
  }

  private drawSubwayStationCutaway(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    now: number,
    pal: DistrictPalette,
  ): void {
    // Subway chamber recessed inside front-left wall (v = +1, u: -0.78 -> +0.78, h: -0.07 -> -0.29)
    const u0 = -0.82;
    const u1 = 0.82;
    const hTop = -0.075;
    const hBot = -0.295;
    const tl = isoProject(p, u0, 1, hTop);
    const tr = isoProject(p, u1, 1, hTop);
    const br = isoProject(p, u1, 1, hBot);
    const bl = isoProject(p, u0, 1, hBot);

    ctx.save();
    // Dark tunnel cavity + clip
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.save();
    ctx.clip();

    // Tiled upper station wall
    const midL = isoProject(p, u0, 1, -0.22);
    const midR = isoProject(p, u1, 1, -0.22);
    ctx.fillStyle = pal.subwayWall;
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(midR.x, midR.y);
    ctx.lineTo(midL.x, midL.y);
    ctx.closePath();
    ctx.fill();

    // Blue NYC subway mosaic trim stripe
    const stL1 = isoProject(p, u0, 1, -0.105);
    const stR1 = isoProject(p, u1, 1, -0.105);
    const stL2 = isoProject(p, u0, 1, -0.125);
    const stR2 = isoProject(p, u1, 1, -0.125);
    ctx.fillStyle = pal.subwayTrim;
    ctx.beginPath();
    ctx.moveTo(stL1.x, stL1.y);
    ctx.lineTo(stR1.x, stR1.y);
    ctx.lineTo(stR2.x, stR2.y);
    ctx.lineTo(stL2.x, stL2.y);
    ctx.closePath();
    ctx.fill();

    // Yellow platform edge & track bed
    const trL = isoProject(p, u0, 1, -0.238);
    const trR = isoProject(p, u1, 1, -0.238);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(midL.x, midL.y);
    ctx.lineTo(midR.x, midR.y);
    ctx.lineTo(trR.x, trR.y);
    ctx.lineTo(trL.x, trL.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.subwayFloor;
    ctx.beginPath();
    ctx.moveTo(trL.x, trL.y);
    ctx.lineTo(trR.x, trR.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fill();

    // Waiting cartoon passengers on the platform
    for (const pu of [-0.52, -0.24, 0.36]) {
      const foot = isoProject(p, pu, 1, -0.215);
      const head = isoProject(p, pu, 1, -0.155);
      ctx.fillStyle = pu > 0 ? '#f43f5e' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(foot.x, (foot.y + head.y) * 0.52, Math.max(2.2, 3.2 * p.zoom), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(head.x, head.y, Math.max(1.8, 2.4 * p.zoom), 0, Math.PI * 2);
      ctx.fill();
    }

    // Animated 3-car NYC Subway Train rolling through the cutaway!
    const cycle = (now * 0.00022) % 1;
    // Smooth glide with brief station stop in the middle
    const eased =
      cycle < 0.35
        ? (cycle / 0.35) * 0.5
        : cycle < 0.62
          ? 0.5
          : 0.5 + ((cycle - 0.62) / 0.38) * 0.5;
    const trainHeadU = -1.15 + eased * 2.95;
    for (let car = 0; car < 3; car++) {
      const c1 = trainHeadU - car * 0.34;
      const c0 = c1 - 0.30;
      const ct0 = isoProject(p, c0, 1, -0.15);
      const ct1 = isoProject(p, c1, 1, -0.15);
      const cb1 = isoProject(p, c1, 1, -0.265);
      const cb0 = isoProject(p, c0, 1, -0.265);

      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = Math.max(1, 1.3 * p.zoom);
      ctx.beginPath();
      ctx.moveTo(ct0.x, ct0.y);
      ctx.lineTo(ct1.x, ct1.y);
      ctx.lineTo(cb1.x, cb1.y);
      ctx.lineTo(cb0.x, cb0.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Blue/yellow transit stripe + glowing train windows
      const s0 = isoProject(p, c0, 1, -0.232);
      const s1 = isoProject(p, c1, 1, -0.232);
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = Math.max(1.8, 2.6 * p.zoom);
      ctx.beginPath();
      ctx.moveTo(s0.x, s0.y);
      ctx.lineTo(s1.x, s1.y);
      ctx.stroke();

      for (let w = 0; w < 3; w++) {
        const wu0 = c0 + 0.04 + w * 0.085;
        const wu1 = wu0 + 0.055;
        const wt0 = isoProject(p, wu0, 1, -0.172);
        const wt1 = isoProject(p, wu1, 1, -0.172);
        const wb1 = isoProject(p, wu1, 1, -0.212);
        const wb0 = isoProject(p, wu0, 1, -0.212);
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(wt0.x, wt0.y);
        ctx.lineTo(wt1.x, wt1.y);
        ctx.lineTo(wb1.x, wb1.y);
        ctx.lineTo(wb0.x, wb0.y);
        ctx.closePath();
        ctx.fill();
      }
      if (car === 0) {
        const lamp = isoProject(p, c1, 1, -0.24);
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(lamp.x, lamp.y, Math.max(2, 2.8 * p.zoom), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Steel support pillars in front of the train
    for (const colU of [-0.45, 0.0, 0.45]) {
      const top = isoProject(p, colU, 1, hTop);
      const bot = isoProject(p, colU, 1, hBot);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(2, 3 * p.zoom);
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.stroke();
    }

    ctx.restore();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = Math.max(1.4, 1.8 * p.zoom);
    ctx.stroke();

    // Small "42 ST · TIMES SQ" badge over tunnel frame
    const signPt = isoProject(p, 0, 1, -0.055);
    if (p.zoom >= 0.72) {
      ctx.font = `800 ${Math.round(8.5 * Math.min(1.25, p.zoom))}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0f172a';
      const tw = ctx.measureText('METRO · 42 ST').width + 10;
      ctx.beginPath();
      ctx.roundRect(signPt.x - tw / 2, signPt.y - 7, tw, 14, 999);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('METRO · 42 ST', signPt.x, signPt.y + 0.5);
    }
    ctx.restore();
  }

  private drawUtilityPipesCutaway(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    pal: DistrictPalette,
  ): void {
    ctx.save();
    const pipes = [
      { h: -0.15, color: '#38bdf8' },
      { h: -0.23, color: '#f97316' },
    ];
    for (const pipe of pipes) {
      const a = isoProject(p, 1, -0.85, pipe.h);
      const b = isoProject(p, 1, 0.85, pipe.h);
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = Math.max(4, 6.5 * p.zoom);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = pipe.color;
      ctx.lineWidth = Math.max(2.2, 3.6 * p.zoom);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private fillIsoQuad(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    coords: readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]],
    fill: string,
    h = 0,
  ): void {
    ctx.fillStyle = fill;
    ctx.beginPath();
    coords.forEach(([u, v], idx) => {
      const pt = isoProject(p, u, v, h);
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.fill();
  }

  private drawBowtieStreets(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    now: number,
    pal: DistrictPalette,
  ): void {
    ctx.save();

    // 1. Cross streets (47th, 45th, 43rd, 42nd)
    const crossStreets = [
      { v0: -0.88, v1: -0.75 },
      { v0: -0.22, v1: -0.09 },
      { v0: 0.39, v1: 0.51 },
      { v0: 0.86, v1: 0.96 },
    ];
    for (const cs of crossStreets) {
      this.fillIsoQuad(
        ctx,
        p,
        [
          [-0.98, cs.v0],
          [0.98, cs.v0],
          [0.98, cs.v1],
          [-0.98, cs.v1],
        ],
        pal.asphalt,
      );
    }

    // 2. 7th Avenue & Broadway diagonal ribbons forming the Bowtie X
    const roadHalfW = 0.105;
    this.fillIsoQuad(
      ctx,
      p,
      [
        [seventhCenterU(-0.98) - roadHalfW, -0.98],
        [seventhCenterU(-0.98) + roadHalfW, -0.98],
        [seventhCenterU(0.98) + roadHalfW, 0.98],
        [seventhCenterU(0.98) - roadHalfW, 0.98],
      ],
      pal.asphalt,
    );
    this.fillIsoQuad(
      ctx,
      p,
      [
        [bwayCenterU(-0.98) - roadHalfW, -0.98],
        [bwayCenterU(-0.98) + roadHalfW, -0.98],
        [bwayCenterU(0.98) + roadHalfW, 0.98],
        [bwayCenterU(0.98) - roadHalfW, 0.98],
      ],
      pal.asphalt,
    );

    // 3. Terracotta Pedestrian Bowtie Plazas (Duffy Square North & Southern Plaza)
    this.fillIsoQuad(
      ctx,
      p,
      [
        [bwayCenterU(-0.76) + 0.09, -0.76],
        [seventhCenterU(-0.76) - 0.09, -0.76],
        [seventhCenterU(-0.22) - 0.09, -0.22],
        [bwayCenterU(-0.22) + 0.09, -0.22],
      ],
      pal.plaza,
    );
    // Subtle lighter plaza apron strip
    this.fillIsoQuad(
      ctx,
      p,
      [
        [-0.08, -0.44],
        [0.08, -0.44],
        [0.05, -0.24],
        [-0.05, -0.24],
      ],
      pal.plazaAccent,
    );

    // South Pedestrian Plaza around One Times Square
    this.fillIsoQuad(
      ctx,
      p,
      [
        [seventhCenterU(0.50) + 0.09, 0.50],
        [bwayCenterU(0.50) - 0.09, 0.50],
        [bwayCenterU(0.86) - 0.09, 0.86],
        [seventhCenterU(0.86) + 0.09, 0.86],
      ],
      pal.plaza,
    );

    // 4. Double yellow centerlines along 7th Ave & Broadway
    ctx.strokeStyle = pal.laneYellow;
    ctx.lineWidth = Math.max(1.2, 1.5 * p.zoom);
    for (const offset of [-0.012, 0.012]) {
      const a1 = isoProject(p, seventhCenterU(-0.96) + offset, -0.96, 0);
      const a2 = isoProject(p, seventhCenterU(0.96) + offset, 0.96, 0);
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(a2.x, a2.y);
      ctx.stroke();

      const b1 = isoProject(p, bwayCenterU(-0.96) + offset, -0.96, 0);
      const b2 = isoProject(p, bwayCenterU(0.96) + offset, 0.96, 0);
      ctx.beginPath();
      ctx.moveTo(b1.x, b1.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.stroke();
    }

    // 5. Crisp zebra crosswalks at key intersections
    ctx.strokeStyle = pal.crosswalk;
    ctx.lineWidth = Math.max(1.6, 2.2 * p.zoom);
    const crosswalks = [
      { v: -0.23, uMin: -0.18, uMax: 0.18 },
      { v: 0.37, uMin: -0.22, uMax: 0.22 },
      { v: 0.84, uMin: -0.28, uMax: 0.32 },
    ];
    for (const cw of crosswalks) {
      for (let u = cw.uMin; u <= cw.uMax; u += 0.045) {
        const s1 = isoProject(p, u, cw.v, 0);
        const s2 = isoProject(p, u, cw.v + 0.035, 0);
        ctx.beginPath();
        ctx.moveTo(s1.x, s1.y);
        ctx.lineTo(s2.x, s2.y);
        ctx.stroke();
      }
    }

    // Tiny café umbrellas on Duffy Square plaza
    for (const [uu, vv, col] of [
      [-0.08, -0.34, '#38bdf8'],
      [0.09, -0.33, '#facc15'],
    ] as const) {
      const pt = isoProject(p, uu, vv, 0.03);
      ctx.fillStyle = col;
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(4, 6 * p.zoom), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Cartoon steam vents rising from two street grates
    for (const [su, sv, phase] of [
      [-0.25, 0.22, 0],
      [0.24, 0.62, 1.9],
    ] as const) {
      for (let k = 0; k < 3; k++) {
        const t = ((now * 0.0007 + phase + k * 0.33) % 1);
        const sp = isoProject(p, su + Math.sin(t * 5) * 0.015, sv, 0.02 + t * 0.14);
        ctx.fillStyle = pal.isNight ? 'rgba(226, 232, 240, 0.45)' : 'rgba(255, 255, 255, 0.72)';
        ctx.globalAlpha = (1 - t) * 0.75;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, (3 + t * 6.5) * p.zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawTrafficAndStreetLife(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    now: number,
    pal: DistrictPalette,
  ): void {
    ctx.save();
    // Yellow NYC Cabs along 7th Ave & Broadway
    const cabs = [
      { route: '7th' as const, speed: 0.00018, phase: 0.08, dir: 1, lane: 0.048, isBus: false },
      { route: '7th' as const, speed: 0.00018, phase: 0.62, dir: 1, lane: 0.048, isBus: false },
      { route: '7th' as const, speed: 0.00016, phase: 0.34, dir: -1, lane: -0.048, isBus: false },
      { route: 'bway' as const, speed: 0.00015, phase: 0.21, dir: 1, lane: 0.048, isBus: false },
      { route: 'bway' as const, speed: 0.00014, phase: 0.74, dir: -1, lane: -0.048, isBus: true },
      { route: 'cross' as const, speed: 0.00017, phase: 0.4, dir: 1, lane: -0.15, isBus: false },
    ];

    for (const c of cabs) {
      const raw = (now * c.speed + c.phase) % 1;
      const t = c.dir > 0 ? raw : 1 - raw;
      const span = -0.92 + t * 1.84;
      let u = 0;
      let v = 0;
      if (c.route === '7th') {
        v = span;
        u = seventhCenterU(v) + c.lane;
      } else if (c.route === 'bway') {
        v = span;
        u = bwayCenterU(v) + c.lane;
      } else {
        u = span;
        v = c.lane;
      }

      if (c.isBus) {
        this.drawCartoonVehicle(ctx, p, u, v, 0.048, 0.082, 0.056, '#ef4444', '#ffffff', pal);
      } else {
        this.drawCartoonVehicle(ctx, p, u, v, 0.032, 0.052, 0.032, pal.taxiBody, '#fef9c3', pal);
      }
    }

    // Tiny cartoon pedestrians strolling on plazas & sidewalks
    const walkers = [
      { u0: -0.06, v0: -0.34, du: 0.06, dv: 0.03, color: '#fb7185', ph: 0.2 },
      { u0: 0.04, v0: -0.30, du: 0.05, dv: -0.04, color: '#38bdf8', ph: 1.4 },
      { u0: -0.02, v0: -0.26, du: 0.07, dv: 0.02, color: '#a78bfa', ph: 2.8 },
      { u0: -0.34, v0: 0.14, du: 0.01, dv: 0.14, color: '#34d399', ph: 0.9 },
      { u0: 0.34, v0: 0.18, du: 0.01, dv: 0.12, color: '#f59e0b', ph: 3.7 },
      { u0: 0.02, v0: 0.56, du: 0.05, dv: 0.02, color: '#ec4899', ph: 4.1 },
    ];
    for (const w of walkers) {
      const s = Math.sin(now * 0.0014 + w.ph);
      const bob = Math.abs(Math.sin(now * 0.008 + w.ph)) * 0.008;
      const foot = isoProject(p, w.u0 + s * w.du, w.v0 + s * w.dv, bob);
      const r = Math.max(2.1, 2.8 * p.zoom);
      ctx.fillStyle = w.color;
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(foot.x, foot.y - r, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(foot.x, foot.y - r * 2.2, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCartoonVehicle(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    u: number,
    v: number,
    hw: number,
    hd: number,
    h: number,
    bodyColor: string,
    roofColor: string,
    pal: DistrictPalette,
  ): void {
    this.drawIsoBox(ctx, p, u - hw, u + hw, v - hd, v + hd, 0.004, h, {
      top: roofColor,
      left: bodyColor,
      right: bodyColor,
      ink: pal.ink,
      lineWidth: 1.2,
    });
    if (pal.isNight) {
      const glow = isoProject(p, u, v + hd * 0.9, h * 0.4);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.45)';
      ctx.beginPath();
      ctx.arc(glow.x, glow.y, 6 * p.zoom, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawTimesSquareArchitecture(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    now: number,
    pal: DistrictPalette,
    state: DistrictRenderState,
  ): void {
    // Painter's order by isometric depth (u + v ascending = back-to-front)
    const items: Array<{ depth: number; draw: () => void }> = [
      {
        depth: -0.66 - 0.56,
        draw: () => this.drawNWArtDecoTower(ctx, p, now, pal),
      },
      {
        depth: 0.66 - 0.56,
        draw: () => this.drawNELemonScreenTower(ctx, p, now, pal, state),
      },
      {
        depth: 0.0 - 0.58,
        draw: () => this.drawTKTSRedStairs(ctx, p, pal),
      },
      {
        depth: -0.65 + 0.14,
        draw: () => this.drawBroadwayTheater(ctx, p, now, pal),
      },
      {
        depth: 0.65 + 0.14,
        draw: () => this.drawNasdaqTower(ctx, p, now, pal),
      },
      {
        depth: -0.64 + 0.70,
        draw: () => this.drawSubwayCornerAndDiner(ctx, p, pal),
      },
      {
        depth: 0.03 + 0.68,
        draw: () => this.drawOneTimesSquare(ctx, p, now, pal),
      },
      {
        depth: 0.66 + 0.70,
        draw: () => this.drawSECornerTower(ctx, p, now, pal),
      },
    ];

    items.sort((a, b) => a.depth - b.depth);
    for (const item of items) {
      item.draw();
    }
  }

  private drawNWArtDecoTower(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    now: number,
    pal: DistrictPalette,
  ): void {
    this.drawIsoBox(ctx, p, -0.90, -0.44, -0.90, -0.32, 0, 0.52, {
      top: '#94a3b8',
      left: '#c2785c',
      right: '#a86048',
      ink: pal.ink,
    });
    this.drawIsoBox(ctx, p, -0.82, -0.52, -0.82, -0.40, 0.52, 0.72, {
      top: '#cbd5e1',
      left: '#d48c6e',
      right: '#b96f55',
      ink: pal.ink,
    });
    this.drawIsoWindowGrid(ctx, p, 'u', -0.44, -0.84, -0.38, 0.08, 0.46, 3, 4, pal);
    this.drawIsoWindowGrid(ctx, p, 'v', -0.32, -0.84, -0.50, 0.08, 0.46, 3, 4, pal);

    // Classic NYC wooden rooftop water tower
    this.drawIsoBox(ctx, p, -0.74, -0.62, -0.72, -0.60, 0.72, 0.82, {
      top: '#78350f',
      left: '#b45309',
      right: '#92400e',
      ink: pal.ink,
    });

    // Vertical glowing NYC sign on right wall
    this.drawIsoBillboard(ctx, p, 'u', -0.435, -0.50, -0.36, 0.14, 0.46, '#1e293b', pal.neonPink, (bx, by, bw, bh) => {
      const pulse = 0.75 + 0.25 * Math.sin(now * 0.005);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = pal.neonPink;
      ctx.font = `900 ${Math.max(7, Math.round(bw * 0.55))}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', bx, by - bh * 0.26);
      ctx.fillText('Y', bx, by);
      ctx.fillText('C', bx, by + bh * 0.26);
      ctx.globalAlpha = 1;
    });
  }

  private drawNELemonScreenTower(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    now: number,
    pal: DistrictPalette,
    state: DistrictRenderState,
  ): void {
    this.drawIsoBox(ctx, p, 0.42, 0.90, -0.90, -0.30, 0, 0.74, {
      top: '#475569',
      left: '#334155',
      right: '#1e293b',
      ink: pal.ink,
    });

    // Giant animated billboard on front-left face (v = -0.30) facing Times Square!
    const marqueeText = state.pins.find((pin) => pin.id === state.activePinId)?.title
      || `${state.boardTitle} ★ TIMES SQUARE ★`;
    this.drawIsoBillboard(ctx, p, 'v', -0.296, 0.46, 0.86, 0.16, 0.64, '#0f172a', pal.neonGold, (bx, by, bw, bh) => {
      // Animated audio equalizer bars + Lemon icon + scrolling text
      const bars = 6;
      const barW = (bw * 0.68) / bars;
      for (let i = 0; i < bars; i++) {
        const amp = 0.25 + 0.65 * Math.abs(Math.sin(now * 0.0055 + i * 0.9));
        ctx.fillStyle = i % 2 === 0 ? pal.neonCyan : pal.neonPink;
        const hBar = bh * 0.36 * amp;
        ctx.fillRect(bx - bw * 0.34 + i * barW + 1, by + bh * 0.12 - hBar, Math.max(2, barW - 2), hBar);
      }
      ctx.font = `${Math.max(9, Math.round(bw * 0.26))}px "Segoe UI Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🍋', bx, by - bh * 0.24);

      // Ticker bar
      const scroll = Math.floor(now * 0.012) % Math.max(1, marqueeText.length + 6);
      const padded = `${marqueeText}   ★   ${marqueeText}`;
      const snippet = padded.slice(scroll, scroll + 12);
      ctx.fillStyle = pal.neonGold;
      ctx.font = `800 ${Math.max(6, Math.round(bw * 0.12))}px ui-monospace, monospace`;
      ctx.fillText(snippet, bx, by + bh * 0.28);
    });
  }

  private drawTKTSRedStairs(ctx: CanvasRenderingContext2D, p: IsoProjector, pal: DistrictPalette): void {
    // 7 stepped crimson tiers rising toward the north (-v), drawn back-to-front
    const steps = 7;
    for (let i = steps - 1; i >= 0; i--) {
      const frac = i / steps;
      const vStart = -0.44 - frac * 0.24;
      const vEnd = vStart - 0.036;
      const h0 = frac * 0.21;
      const h1 = h0 + 0.032;
      const halfU = 0.12 + frac * 0.03;
      this.drawIsoBox(ctx, p, -halfU, halfU, vEnd, vStart, h0, h1, {
        top: pal.tktsRed,
        left: pal.tktsRedDark,
        right: pal.tktsRedDark,
        ink: pal.ink,
        lineWidth: 1,
      });
    }
    // Tiny spectators sitting on the red stairs
    for (const [su, sv, sh, col] of [
      [-0.06, -0.52, 0.09, '#fde047'],
      [0.04, -0.56, 0.12, '#38bdf8'],
      [-0.01, -0.62, 0.16, '#f472b6'],
    ] as const) {
      const pt = isoProject(p, su, sv, sh);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - 3 * p.zoom, Math.max(2, 2.6 * p.zoom), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawBroadwayTheater(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    now: number,
    pal: DistrictPalette,
  ): void {
    this.drawIsoBox(ctx, p, -0.90, -0.42, -0.05, 0.36, 0, 0.40, {
      top: '#7f1d1d',
      left: '#9f1239',
      right: '#be123c',
      ink: pal.ink,
    });
    this.drawIsoWindowGrid(ctx, p, 'v', 0.36, -0.84, -0.48, 0.08, 0.34, 2, 3, pal);
    // Protruding theater marquee canopy over the sidewalk
    this.drawIsoBox(ctx, p, -0.44, -0.34, 0.02, 0.28, 0.12, 0.20, {
      top: '#fbbf24',
      left: '#e11d48',
      right: '#f43f5e',
      ink: pal.ink,
    });
    // Chasing marquee bulbs along the front edge
    const activeBulb = Math.floor(now * 0.008) % 4;
    for (let i = 0; i < 4; i++) {
      const pt = isoProject(p, -0.34, 0.05 + i * 0.065, 0.16);
      ctx.fillStyle = i === activeBulb ? '#ffffff' : '#fde047';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(1.8, 2.3 * p.zoom), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawNasdaqTower(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    now: number,
    pal: DistrictPalette,
  ): void {
    this.drawIsoBox(ctx, p, 0.42, 0.90, -0.06, 0.36, 0, 0.62, {
      top: '#38bdf8',
      left: '#0369a1',
      right: '#0c4a6e',
      ink: pal.ink,
    });
    // Curved cyan LED screen on v = 0.36 face & u = 0.90 face
    this.drawIsoBillboard(ctx, p, 'v', 0.364, 0.46, 0.86, 0.12, 0.54, '#082f49', pal.neonCyan, (bx, by, bw, bh) => {
      ctx.strokeStyle = pal.neonMint;
      ctx.lineWidth = Math.max(1.6, 2.2 * p.zoom);
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const px = bx - bw * 0.38 + (i / 8) * bw * 0.76;
        const py = by + Math.sin(now * 0.004 + i * 0.8) * bh * 0.18;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = `900 ${Math.max(6, Math.round(bw * 0.112))}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('NASDAQ', bx, by - bh * 0.24);
    });
  }

  private drawSubwayCornerAndDiner(ctx: CanvasRenderingContext2D, p: IsoProjector, pal: DistrictPalette): void {
    // Low cozy corner diner / kiosk on SW block
    this.drawIsoBox(ctx, p, -0.90, -0.58, 0.54, 0.84, 0, 0.22, {
      top: '#f59e0b',
      left: '#fef3c7',
      right: '#fde68a',
      ink: pal.ink,
    });
    // Classic NYC Subway iron entrance hood + emerald globe lamps at [-0.50, 0.72]
    this.drawIsoBox(ctx, p, -0.54, -0.38, 0.64, 0.80, 0, 0.08, {
      top: '#065f46',
      left: '#047857',
      right: '#064e3b',
      ink: pal.ink,
    });
    for (const [lu, lv] of [
      [-0.38, 0.64],
      [-0.38, 0.80],
    ] as const) {
      const pole = isoProject(p, lu, lv, 0.13);
      ctx.fillStyle = '#34d399';
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(pole.x, pole.y, Math.max(2.6, 3.6 * p.zoom), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawOneTimesSquare(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    now: number,
    pal: DistrictPalette,
  ): void {
    // Stepped iconic One Times Square tower inside the southern triangle
    this.drawIsoBox(ctx, p, -0.06, 0.12, 0.54, 0.82, 0, 0.52, {
      top: '#475569',
      left: '#1e293b',
      right: '#334155',
      ink: pal.ink,
    });
    this.drawIsoBox(ctx, p, -0.03, 0.09, 0.58, 0.78, 0.52, 0.74, {
      top: '#64748b',
      left: '#0f172a',
      right: '#1e293b',
      ink: pal.ink,
    });
    // Stacked glowing billboards on front face (v = 0.82)
    this.drawIsoBillboard(ctx, p, 'v', 0.824, -0.04, 0.10, 0.10, 0.46, '#1e1b4b', pal.neonPink, (bx, by, bw, bh) => {
      ctx.fillStyle = pal.neonGold;
      ctx.font = `900 ${Math.max(7, Math.round(bw * 0.24))}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★ TSQ ★', bx, by - bh * 0.18);
      ctx.fillStyle = pal.neonCyan;
      ctx.fillText('2026', bx, by + bh * 0.18);
    });

    // Rooftop spire + pulsing sparkling NYE Crystal Ball!
    const mastBot = isoProject(p, 0.03, 0.68, 0.74);
    const mastTop = isoProject(p, 0.03, 0.68, 0.94);
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = Math.max(2, 2.5 * p.zoom);
    ctx.beginPath();
    ctx.moveTo(mastBot.x, mastBot.y);
    ctx.lineTo(mastTop.x, mastTop.y);
    ctx.stroke();

    const ballDrop = 0.85 + Math.sin(now * 0.0022) * 0.04;
    const ballPt = isoProject(p, 0.03, 0.68, ballDrop);
    const pulse = 0.75 + 0.25 * Math.sin(now * 0.006);
    ctx.save();
    ctx.fillStyle = `rgba(253, 224, 71, ${0.32 * pulse})`;
    ctx.beginPath();
    ctx.arc(ballPt.x, ballPt.y, Math.max(8, 12 * p.zoom), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(ballPt.x, ballPt.y, Math.max(4.5, 6.2 * p.zoom), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawSECornerTower(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    now: number,
    pal: DistrictPalette,
  ): void {
    this.drawIsoBox(ctx, p, 0.44, 0.90, 0.54, 0.86, 0, 0.46, {
      top: '#64748b',
      left: '#7c3aed',
      right: '#5b21b6',
      ink: pal.ink,
    });
    this.drawIsoWindowGrid(ctx, p, 'v', 0.86, 0.48, 0.86, 0.08, 0.40, 2, 3, pal);
    // Neon rooftop sign
    this.drawIsoBillboard(ctx, p, 'v', 0.84, 0.52, 0.82, 0.47, 0.60, '#1e1b4b', pal.neonMint, (bx, by, bw) => {
      ctx.fillStyle = (Math.floor(now * 0.003) % 2 === 0) ? pal.neonMint : pal.neonGold;
      ctx.font = `900 ${Math.max(7, Math.round(bw * 0.22))}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('42 ST', bx, by);
    });
  }

  private drawIsoBox(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    h0: number,
    h1: number,
    style: { top: string; left: string; right: string; ink: string; lineWidth?: number },
  ): void {
    const tNW = isoProject(p, u0, v0, h1);
    const tNE = isoProject(p, u1, v0, h1);
    const tSE = isoProject(p, u1, v1, h1);
    const tSW = isoProject(p, u0, v1, h1);
    const bSE = isoProject(p, u1, v1, h0);
    const bSW = isoProject(p, u0, v1, h0);
    const bNE = isoProject(p, u1, v0, h0);

    ctx.save();
    ctx.lineJoin = 'round';
    // Front-left face (v = v1)
    ctx.fillStyle = style.left;
    ctx.beginPath();
    ctx.moveTo(tSW.x, tSW.y);
    ctx.lineTo(tSE.x, tSE.y);
    ctx.lineTo(bSE.x, bSE.y);
    ctx.lineTo(bSW.x, bSW.y);
    ctx.closePath();
    ctx.fill();

    // Front-right face (u = u1)
    ctx.fillStyle = style.right;
    ctx.beginPath();
    ctx.moveTo(tSE.x, tSE.y);
    ctx.lineTo(tNE.x, tNE.y);
    ctx.lineTo(bNE.x, bNE.y);
    ctx.lineTo(bSE.x, bSE.y);
    ctx.closePath();
    ctx.fill();

    // Top roof face
    ctx.fillStyle = style.top;
    ctx.beginPath();
    ctx.moveTo(tNW.x, tNW.y);
    ctx.lineTo(tNE.x, tNE.y);
    ctx.lineTo(tSE.x, tSE.y);
    ctx.lineTo(tSW.x, tSW.y);
    ctx.closePath();
    ctx.fill();

    // Comic ink edges
    ctx.strokeStyle = style.ink;
    ctx.lineWidth = style.lineWidth ?? Math.max(1.3, 1.7 * p.zoom);
    ctx.beginPath();
    ctx.moveTo(tNW.x, tNW.y);
    ctx.lineTo(tNE.x, tNE.y);
    ctx.lineTo(bNE.x, bNE.y);
    ctx.lineTo(bSE.x, bSE.y);
    ctx.lineTo(bSW.x, bSW.y);
    ctx.lineTo(tSW.x, tSW.y);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(tSW.x, tSW.y);
    ctx.lineTo(tSE.x, tSE.y);
    ctx.lineTo(tNE.x, tNE.y);
    ctx.moveTo(tSE.x, tSE.y);
    ctx.lineTo(bSE.x, bSE.y);
    ctx.stroke();
    ctx.restore();
  }

  private drawIsoWindowGrid(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    face: 'u' | 'v',
    fixedCoord: number,
    span0: number,
    span1: number,
    h0: number,
    h1: number,
    cols: number,
    rows: number,
    pal: DistrictPalette,
  ): void {
    ctx.save();
    for (let r = 0; r < rows; r++) {
      const ha = h0 + ((r + 0.2) / rows) * (h1 - h0);
      const hb = h0 + ((r + 0.72) / rows) * (h1 - h0);
      for (let c = 0; c < cols; c++) {
        const sa = span0 + ((c + 0.18) / cols) * (span1 - span0);
        const sb = span0 + ((c + 0.78) / cols) * (span1 - span0);
        const lit = (r + c * 2) % 3 !== 0;
        ctx.fillStyle = lit ? pal.windowLit : pal.windowDim;
        const p1 = face === 'v' ? isoProject(p, sa, fixedCoord, hb) : isoProject(p, fixedCoord, sa, hb);
        const p2 = face === 'v' ? isoProject(p, sb, fixedCoord, hb) : isoProject(p, fixedCoord, sb, hb);
        const p3 = face === 'v' ? isoProject(p, sb, fixedCoord, ha) : isoProject(p, fixedCoord, sb, ha);
        const p4 = face === 'v' ? isoProject(p, sa, fixedCoord, ha) : isoProject(p, fixedCoord, sa, ha);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawIsoBillboard(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    face: 'u' | 'v',
    fixedCoord: number,
    span0: number,
    span1: number,
    h0: number,
    h1: number,
    bgColor: string,
    borderColor: string,
    drawContent: (cx: number, cy: number, bw: number, bh: number) => void,
  ): void {
    const p1 = face === 'v' ? isoProject(p, span0, fixedCoord, h1) : isoProject(p, fixedCoord, span0, h1);
    const p2 = face === 'v' ? isoProject(p, span1, fixedCoord, h1) : isoProject(p, fixedCoord, span1, h1);
    const p3 = face === 'v' ? isoProject(p, span1, fixedCoord, h0) : isoProject(p, fixedCoord, span1, h0);
    const p4 = face === 'v' ? isoProject(p, span0, fixedCoord, h0) : isoProject(p, fixedCoord, span0, h0);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = Math.max(1.6, 2.2 * p.zoom);
    ctx.stroke();

    ctx.clip();
    const cx = (p1.x + p2.x + p3.x + p4.x) * 0.25;
    const cy = (p1.y + p2.y + p3.y + p4.y) * 0.25;
    const bw = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const bh = Math.hypot(p4.x - p1.x, p4.y - p1.y);
    drawContent(cx, cy, bw, bh);
    ctx.restore();
  }

  private drawDistrictArcs(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    state: DistrictRenderState,
    now: number,
    pal: DistrictPalette,
  ): void {
    const pulse = (now * 0.00045) % 1;
    ctx.save();
    ctx.lineCap = 'round';
    for (const arc of state.arcs) {
      const uv1 = geoToDistrictUV(arc.from.lat, arc.from.lon, state.district);
      const uv2 = geoToDistrictUV(arc.to.lat, arc.to.lon, state.district);
      const a = isoProject(p, uv1.u, uv1.v, 0.08);
      const b = isoProject(p, uv2.u, uv2.v, 0.08);
      const midU = (uv1.u + uv2.u) * 0.5;
      const midV = (uv1.v + uv2.v) * 0.5;
      const ctrl = isoProject(p, midU, midV, 0.42);

      ctx.strokeStyle = arc.color || pal.neonCyan;
      ctx.globalAlpha = 0.72 * (arc.weight ?? 1);
      ctx.lineWidth = 2.2;
      ctx.setLineDash(arc.dashed ? [6, 5] : []);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, b.x, b.y);
      ctx.stroke();

      const t = pulse;
      const omt = 1 - t;
      const px = omt * omt * a.x + 2 * omt * t * ctrl.x + t * t * b.x;
      const py = omt * omt * a.y + 2 * omt * t * ctrl.y + t * t * b.y;
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLandmarkBadges(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    state: DistrictRenderState,
    now: number,
    pal: DistrictPalette,
  ): ProjectedDistrictLandmark[] {
    const out: ProjectedDistrictLandmark[] = [];
    ctx.save();
    for (const lm of state.district.landmarks) {
      const anchor = isoProject(p, lm.u, lm.v, lm.height + 0.08);
      const isFocused = lm.id === state.activeLandmarkId || lm.id === state.hoveredLandmarkId;
      const bob = Math.sin(now * 0.003 + lm.u * 4) * 2.5;
      const r = isFocused ? 14 : 11.5;
      const y = anchor.y + bob;
      out.push({ landmark: lm, x: anchor.x, y, radius: r + 5 });

      ctx.fillStyle = isFocused ? '#ffffff' : 'rgba(255, 255, 255, 0.9)';
      ctx.strokeStyle = isFocused ? lm.accentColor : pal.ink;
      ctx.lineWidth = isFocused ? 2.6 : 1.6;
      ctx.beginPath();
      ctx.arc(anchor.x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = `${isFocused ? 13 : 11}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lm.emoji, anchor.x, y + 0.5);

      if (state.showLandmarkLabels || isFocused) {
        this.drawPillLabel(ctx, anchor.x, y - r - 12, lm.title, state.theme);
      }
    }
    ctx.restore();
    return out;
  }

  private drawPickPreview(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    pick: { sx: number; sy: number; u: number; v: number },
    theme: GlobeThemePalette,
    now: number,
  ): void {
    const pt = isoProject(p, pick.u, pick.v, 0);
    const pulse = (now * 0.0025) % 1;
    ctx.save();
    ctx.strokeStyle = theme.arcFallback;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.9 - pulse * 0.6;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 7 + pulse * 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawPins(
    ctx: CanvasRenderingContext2D,
    p: IsoProjector,
    state: DistrictRenderState,
    now: number,
    pal: DistrictPalette,
  ): ProjectedDistrictPin[] {
    const sorted = state.pins
      .map((pin) => {
        const uv = geoToDistrictUV(pin.lat, pin.lon, state.district);
        const base = isoProject(p, uv.u, uv.v, 0);
        return { pin, uv, base, depth: uv.u + uv.v };
      })
      .sort((a, b) => {
        const aAct = a.pin.id === state.activePinId ? 1 : 0;
        const bAct = b.pin.id === state.activePinId ? 1 : 0;
        if (aAct !== bAct) return aAct - bAct;
        return a.depth - b.depth;
      });

    const out: ProjectedDistrictPin[] = [];
    const pulse = (now * 0.002) % 1;
    ctx.save();
    for (const item of sorted) {
      const { pin, base } = item;
      const isActive = pin.id === state.activePinId;
      const isHovered = pin.id === state.hoveredPinId;
      const bounce = isActive ? Math.abs(Math.sin(now * 0.0045)) * 5 : isHovered ? 3 : 0;
      const stem = isActive ? 28 : isHovered ? 24 : 20;
      const steadyX = base.x;
      const steadyY = base.y - stem;
      const headX = base.x;
      const headY = base.y - stem - bounce;
      const headR = isActive ? 15 : isHovered ? 13.5 : 11.5;

      out.push({
        pin,
        x: headX,
        y: headY,
        steadyX,
        steadyY,
        baseX: base.x,
        baseY: base.y,
        radius: headR + 6,
      });

      if (isActive || isHovered) {
        ctx.strokeStyle = pin.color;
        ctx.lineWidth = 2;
        ctx.globalAlpha = (1 - pulse) * 0.85;
        ctx.beginPath();
        ctx.arc(base.x, base.y, 4 + pulse * 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
      ctx.beginPath();
      ctx.ellipse(base.x, base.y, 5.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(headX, headY);
      ctx.stroke();

      ctx.fillStyle = isActive ? '#ffffff' : pin.accentBg;
      ctx.strokeStyle = pin.color;
      ctx.lineWidth = isActive ? 3.2 : 2.5;
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(headX, headY, headR + 1.4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = `${isActive ? 14 : 12}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pin.emoji, headX, headY + 0.5);

      if (isHovered || (isActive && !state.suppressActiveLabel)) {
        this.drawPillLabel(ctx, headX, headY - headR - 14, pin.placeLabel, state.theme);
      }
    }
    ctx.restore();
    return out;
  }

  private drawPillLabel(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    theme: GlobeThemePalette,
  ): void {
    ctx.save();
    ctx.font = '700 10.5px Inter, system-ui, sans-serif';
    const label = text.length > 24 ? `${text.slice(0, 23)}…` : text;
    const tw = ctx.measureText(label).width;
    const boxW = tw + 14;
    const boxH = 20;
    ctx.fillStyle = theme.labelBg;
    ctx.strokeStyle = theme.labelBorder;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x - boxW / 2, y - boxH / 2, boxW, boxH, 999);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme.labelInk;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 0.5);
    ctx.restore();
  }
}
