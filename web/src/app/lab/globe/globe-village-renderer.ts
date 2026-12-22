import {
  ALEX_ARCHETYPES,
  ALEX_LANDMARKS,
  ALEX_VILLAGE_CENTER,
  ALEX_ZONES,
  VillageArchetypeDef,
  VillageLandmarkDef,
} from './globe-alexeyevskaya-data';
import {
  ALEX_BUZULUK_RIVER,
  ALEX_CEMETERY_POLY,
  ALEX_FOREST_POLYS,
  ALEX_HOUSES,
  ALEX_PARK_POLY,
  ALEX_ROADS_MINOR,
  ALEX_ROADS_PRIMARY,
  ALEX_TSAPLINO_POLY,
  ALEX_VILLAGE_OUTLINE,
  ALEX_WATER_POLYS,
  VillageLonLat,
} from './globe-alexeyevskaya-geometry';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import { GlobeThemePalette } from './globe-themes';
import { GlobeVillageWeatherFx, getWeatherAtmosphereStyle } from './globe-village-weather-fx';
import { VillageWeatherSnapshot } from './globe-village-weather.service';

export interface VillageProjector {
  cx: number;
  cy: number;
  scalePxPerDegLat: number;
  cosLat: number;
  centerLon: number;
  centerLat: number;
  zoom: number;
}

export interface ProjectedVillagePin {
  pin: GlobePinItem;
  x: number;
  y: number;
  steadyX: number;
  steadyY: number;
  baseX: number;
  baseY: number;
  radius: number;
}

export interface ProjectedVillageLandmark {
  landmark: VillageLandmarkDef;
  x: number;
  y: number;
  radius: number;
}

export interface ProjectedVillageArchetype {
  archetype: VillageArchetypeDef;
  x: number;
  y: number;
  radius: number;
}

export interface VillageRenderState {
  width: number;
  height: number;
  dpr: number;
  panX: number;
  panY: number;
  zoom: number;
  sidebarOpen: boolean;
  now: number;
  theme: GlobeThemePalette;
  weather: VillageWeatherSnapshot;
  showZones: boolean;
  showArchetypes: boolean;
  showLandmarkLabels: boolean;
  foresterRevealed: boolean;
  pins: readonly GlobePinItem[];
  arcs: readonly GlobeArcPair[];
  activePinId: string | null;
  hoveredPinId: string | null;
  activeLandmarkId: string | null;
  hoveredLandmarkId: string | null;
  activeZoneId: string | null;
  hoveredZoneId: string | null;
  activeArchetypeId: string | null;
  hoveredArchetypeId: string | null;
  suppressActiveLabel?: boolean;
  pickHover: { sx: number; sy: number; lat: number; lon: number } | null;
}

export interface VillageRenderResult {
  pins: ProjectedVillagePin[];
  landmarks: ProjectedVillageLandmark[];
  archetypes: ProjectedVillageArchetype[];
}

interface VillagePalette {
  isDark: boolean;
  meadowBg: readonly [string, string];
  steppeFill: string;
  villageLand: string;
  villageBorder: string;
  forestPine: string;
  forestLeaf: string;
  forestStroke: string;
  waterFill: string;
  waterBank: string;
  waterHighlight: string;
  sandFill: string;
  roadPrimary: string;
  roadPrimaryEdge: string;
  roadMinor: string;
  houseWall: string;
  houseRoof: readonly [string, string, string];
  parkFill: string;
  cemeteryFill: string;
  ink: string;
  labelBg: string;
  labelInk: string;
}

export function computeVillageProjector(
  width: number,
  height: number,
  panX: number,
  panY: number,
  zoom: number,
  sidebarOpen: boolean,
): VillageProjector {
  const sideOffset = sidebarOpen && width >= 900 ? 336 : 0;
  const availW = Math.max(300, width - sideOffset - 28);
  const availH = Math.max(280, height - 230);
  const centerLat = ALEX_VILLAGE_CENTER.lat + 0.001;
  const centerLon = ALEX_VILLAGE_CENTER.lon + 0.003;
  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  // Fit ~0.052 deg lat and ~0.078 deg lon (= 0.050 scaled deg) comfortably
  const baseScale = Math.min(availW / 0.054, availH / 0.054) * 0.94;
  const cx = (sideOffset > 0 ? sideOffset + availW * 0.5 : width * 0.5) + panX;
  const cy = 186 + availH * 0.52 + panY;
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

export function projectVillageLonLat(p: VillageProjector, lon: number, lat: number): { x: number; y: number } {
  return {
    x: p.cx + (lon - p.centerLon) * p.cosLat * p.scalePxPerDegLat,
    y: p.cy - (lat - p.centerLat) * p.scalePxPerDegLat,
  };
}

export function screenToVillageLonLat(p: VillageProjector, sx: number, sy: number): { lat: number; lon: number } {
  const lon = p.centerLon + (sx - p.cx) / (p.cosLat * p.scalePxPerDegLat);
  const lat = p.centerLat - (sy - p.cy) / p.scalePxPerDegLat;
  return {
    lat: Math.round(lat * 100000) / 100000,
    lon: Math.round(lon * 100000) / 100000,
  };
}

function getVillagePalette(theme: GlobeThemePalette, snowy: boolean): VillagePalette {
  if (theme.id === 'night' || theme.id === 'realistic') {
    return {
      isDark: true,
      meadowBg: snowy ? ['#1a2a3f', '#132033'] : ['#182924', '#101d1c'],
      steppeFill: snowy ? 'rgba(186, 214, 240, 0.16)' : 'rgba(161, 140, 68, 0.22)',
      villageLand: snowy ? '#253850' : '#243a2e',
      villageBorder: '#5eead4',
      forestPine: snowy ? '#264a47' : '#144432',
      forestLeaf: snowy ? '#2e5446' : '#1d563c',
      forestStroke: 'rgba(110, 231, 183, 0.28)',
      waterFill: snowy ? '#25537a' : '#124a72',
      waterBank: '#38bdf8',
      waterHighlight: 'rgba(186, 230, 253, 0.35)',
      sandFill: 'rgba(234, 198, 128, 0.45)',
      roadPrimary: '#94a3b8',
      roadPrimaryEdge: '#334155',
      roadMinor: 'rgba(148, 163, 184, 0.35)',
      houseWall: '#cbd5e1',
      houseRoof: ['#d97706', '#dc2626', '#0284c7'],
      parkFill: 'rgba(34, 197, 94, 0.28)',
      cemeteryFill: 'rgba(100, 116, 139, 0.35)',
      ink: '#e2e8f0',
      labelBg: 'rgba(8, 17, 36, 0.92)',
      labelInk: '#f8fafc',
    };
  }
  if (theme.id === 'pastel') {
    return {
      isDark: false,
      meadowBg: snowy ? ['#e8f3fb', '#dcebf7'] : ['#e3f4d7', '#d2ecc6'],
      steppeFill: snowy ? 'rgba(236, 244, 252, 0.7)' : 'rgba(245, 224, 158, 0.65)',
      villageLand: snowy ? '#f1f7fc' : '#f2f7e1',
      villageBorder: '#4c956c',
      forestPine: snowy ? '#7da99d' : '#65b887',
      forestLeaf: snowy ? '#93bdab' : '#85cc95',
      forestStroke: '#3b7d5b',
      waterFill: snowy ? '#9dd4f2' : '#7dd3fc',
      waterBank: '#38bdf8',
      waterHighlight: 'rgba(255, 255, 255, 0.65)',
      sandFill: '#fde68a',
      roadPrimary: '#fffbeb',
      roadPrimaryEdge: '#d4b483',
      roadMinor: 'rgba(255, 252, 240, 0.85)',
      houseWall: '#fff7ed',
      houseRoof: ['#f59e0b', '#fb7185', '#60a5fa'],
      parkFill: '#a7f3d0',
      cemeteryFill: '#cbd5e1',
      ink: '#1e293b',
      labelBg: 'rgba(255, 255, 255, 0.94)',
      labelInk: '#0f172a',
    };
  }
  // Cartoon default (warm illustrated Russian village map)
  return {
    isDark: false,
    meadowBg: snowy ? ['#e4f1fb', '#d0e6f7'] : ['#c7ecad', '#a7de91'],
    steppeFill: snowy ? 'rgba(232, 243, 252, 0.65)' : 'rgba(244, 217, 130, 0.58)',
    villageLand: snowy ? '#f0f7fc' : '#eef5d6',
    villageBorder: '#2f7a4f',
    forestPine: snowy ? '#5d8e82' : '#2f855a',
    forestLeaf: snowy ? '#74a18c' : '#4ca66b',
    forestStroke: '#1e5a3c',
    waterFill: snowy ? '#7ec5eb' : '#38bdf8',
    waterBank: '#0284c7',
    waterHighlight: 'rgba(255, 255, 255, 0.6)',
    sandFill: '#fcd34d',
    roadPrimary: '#fef3c7',
    roadPrimaryEdge: '#b48a4e',
    roadMinor: 'rgba(255, 250, 232, 0.86)',
    houseWall: '#fffbeb',
    houseRoof: ['#e05a47', '#d97706', '#2b7de9'],
    parkFill: '#86efac',
    cemeteryFill: '#b8c4cf',
    ink: '#1e293b',
    labelBg: 'rgba(255, 255, 255, 0.95)',
    labelInk: '#0f172a',
  };
}

/** 2D Cartoon Canvas renderer for Stanitsa Alexeyevskaya with live weather FX & stealth archetypes. */
export class GlobeVillageRenderer {
  private readonly weatherFx = new GlobeVillageWeatherFx();

  render(ctx: CanvasRenderingContext2D, state: VillageRenderState): VillageRenderResult {
    const { width, height, dpr, now } = state;
    const atmo = getWeatherAtmosphereStyle(state.weather);
    const pal = getVillagePalette(state.theme, atmo.isSnowy);
    const proj = computeVillageProjector(width, height, state.panX, state.panY, state.zoom, state.sidebarOpen);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Meadow & steppe backdrop
    this.drawBackdrop(ctx, width, height, pal);

    // 2. Steppe grazing zone ground tint
    const steppe = ALEX_ZONES.find((z) => z.id === 'steppe-pasture');
    if (steppe) {
      this.traceRing(ctx, proj, steppe.ring);
      ctx.fillStyle = pal.steppeFill;
      ctx.fill();
    }

    // 3. Village administrative boundary (warm village patch)
    this.drawVillageBase(ctx, proj, pal);

    // 4. Forests & woods (with cartoon pine/leaf tree crowns + snow dusting in winter)
    this.drawForests(ctx, proj, pal, atmo.isSnowy);

    // 5. Park & Cemetery
    this.drawSpecialGrounds(ctx, proj, pal);

    // 6. River Buzuluk, beaches, Lake Tsaplino, Lake Chiganak & floodplain lakes
    this.drawWaterAndBeaches(ctx, proj, pal, atmo.iceSheenAlpha, now);

    // 7. Roads & Poklonovsky Bridge
    this.drawRoadsAndBridge(ctx, proj, pal);

    // 8. Cozy village houses along real OSM footprints
    this.drawHouses(ctx, proj, pal, atmo.isSnowy);

    // 9. Atmospheric ground tint (rain/snow/fog) before interactive overlays
    if (atmo.landTint) {
      ctx.fillStyle = atmo.landTint;
      ctx.fillRect(0, 0, width, height);
    }

    // 10. Interactive Zones (clickable areas: lakes, forests, beaches, steppe, exits, Severny)
    if (state.showZones) {
      this.drawInteractiveZones(ctx, proj, state, pal);
    }

    // 11. Note connection arcs
    this.drawArcs(ctx, proj, state);

    // 12. Landmarks (progressive reveal by zoom so overview stays clean)
    const landmarks = this.drawLandmarks(ctx, proj, state, pal);

    // 13. Archetypes (7 characters, with Forester hidden in stealth until forest is entered)
    const archetypes = state.showArchetypes ? this.drawArchetypes(ctx, proj, state, pal, now) : [];

    // 14. Board notes (pins)
    const pins = this.drawPins(ctx, proj, state, pal, now);

    // 15. Pick-mode crosshair
    if (state.pickHover) {
      this.drawPickCrosshair(ctx, state.pickHover, pal);
    }

    // 16. Live Weather FX (snowflakes, rain streaks + ripples, fog bands, clouds, sun rays)
    this.weatherFx.render(ctx, width, height, now, state.weather, pal.isDark);

    ctx.restore();
    return { pins, landmarks, archetypes };
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, pal: VillagePalette): void {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, pal.meadowBg[0]);
    grad.addColorStop(1, pal.meadowBg[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  private drawVillageBase(ctx: CanvasRenderingContext2D, proj: VillageProjector, pal: VillagePalette): void {
    if (ALEX_VILLAGE_OUTLINE.length < 3) return;
    ctx.save();
    this.traceRing(ctx, proj, ALEX_VILLAGE_OUTLINE);
    ctx.fillStyle = pal.villageLand;
    ctx.fill();
    ctx.strokeStyle = pal.villageBorder;
    ctx.lineWidth = Math.max(1.5, 2.2 * Math.sqrt(proj.zoom));
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.restore();
  }

  private drawForests(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    pal: VillagePalette,
    snowy: boolean,
  ): void {
    ctx.save();
    for (const f of ALEX_FOREST_POLYS) {
      this.traceRing(ctx, proj, f.ring);
      ctx.fillStyle = f.pine ? pal.forestPine : pal.forestLeaf;
      ctx.fill();
      ctx.strokeStyle = pal.forestStroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Scatter stylized miniature trees inside polygon bounding center
      const pts = f.ring.map(([lon, lat]) => projectVillageLonLat(proj, lon, lat));
      let cx = 0;
      let cy = 0;
      for (const p of pts) {
        cx += p.x;
        cy += p.y;
      }
      cx /= pts.length;
      cy /= pts.length;
      const treeR = Math.max(3.5, Math.min(10, 4.5 * Math.sqrt(proj.zoom)));
      const offsets = [
        [0, 0],
        [-treeR * 1.9, -treeR * 0.9],
        [treeR * 1.8, -treeR * 0.7],
        [-treeR * 1.2, treeR * 1.4],
        [treeR * 1.4, treeR * 1.2],
      ];
      for (const [ox, oy] of offsets) {
        const tx = cx + ox;
        const ty = cy + oy;
        if (f.pine) {
          ctx.beginPath();
          ctx.moveTo(tx, ty - treeR * 1.4);
          ctx.lineTo(tx - treeR * 0.85, ty + treeR * 0.6);
          ctx.lineTo(tx + treeR * 0.85, ty + treeR * 0.6);
          ctx.closePath();
          ctx.fillStyle = snowy ? '#3b6d63' : '#1b5e3c';
          ctx.fill();
          if (snowy) {
            ctx.beginPath();
            ctx.moveTo(tx, ty - treeR * 1.4);
            ctx.lineTo(tx - treeR * 0.48, ty - treeR * 0.3);
            ctx.lineTo(tx + treeR * 0.48, ty - treeR * 0.3);
            ctx.closePath();
            ctx.fillStyle = 'rgba(241, 249, 255, 0.88)';
            ctx.fill();
          }
        } else {
          ctx.beginPath();
          ctx.arc(tx, ty, treeR * 0.82, 0, Math.PI * 2);
          ctx.fillStyle = snowy ? '#5b8a78' : '#2d7a47';
          ctx.fill();
          if (snowy) {
            ctx.beginPath();
            ctx.arc(tx, ty - treeR * 0.25, treeR * 0.55, Math.PI, Math.PI * 2);
            ctx.fillStyle = 'rgba(241, 249, 255, 0.82)';
            ctx.fill();
          }
        }
      }
    }
    ctx.restore();
  }

  private drawSpecialGrounds(ctx: CanvasRenderingContext2D, proj: VillageProjector, pal: VillagePalette): void {
    if (ALEX_PARK_POLY.length >= 3) {
      this.traceRing(ctx, proj, ALEX_PARK_POLY);
      ctx.fillStyle = pal.parkFill;
      ctx.fill();
    }
    if (ALEX_CEMETERY_POLY.length >= 3) {
      this.traceRing(ctx, proj, ALEX_CEMETERY_POLY);
      ctx.fillStyle = pal.cemeteryFill;
      ctx.fill();
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  private drawWaterAndBeaches(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    pal: VillagePalette,
    iceSheenAlpha: number,
    now: number,
  ): void {
    ctx.save();
    // Sandy beach patches near bridge (Beach 1, Ostroluchka, Ostroluchka 2)
    const beaches: ReadonlyArray<[number, number, number]> = [
      [42.1753, 50.2878, 9],
      [42.1754, 50.2928, 10],
      [42.1731, 50.2966, 9],
    ];
    for (const [lon, lat, r] of beaches) {
      const p = projectVillageLonLat(proj, lon, lat);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * Math.sqrt(proj.zoom), r * 0.6 * Math.sqrt(proj.zoom), 0.35, 0, Math.PI * 2);
      ctx.fillStyle = pal.sandFill;
      ctx.fill();
    }

    // River Buzuluk wide bank + shimmering core
    const riverW = Math.max(5.5, 8.5 * Math.sqrt(proj.zoom));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const seg of ALEX_BUZULUK_RIVER) {
      this.traceLine(ctx, proj, seg);
      ctx.strokeStyle = pal.waterBank;
      ctx.lineWidth = riverW + 2.4;
      ctx.stroke();
      ctx.strokeStyle = pal.waterFill;
      ctx.lineWidth = riverW;
      ctx.stroke();
      if (iceSheenAlpha > 0) {
        ctx.strokeStyle = `rgba(230, 246, 255, ${iceSheenAlpha})`;
        ctx.lineWidth = riverW * 0.72;
        ctx.stroke();
      } else {
        ctx.save();
        ctx.setLineDash([10, 14]);
        ctx.lineDashOffset = -(now * 0.014);
        ctx.strokeStyle = pal.waterHighlight;
        ctx.lineWidth = Math.max(1.2, riverW * 0.22);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Lakes (Lake Tsaplino + floodplain lakes including Chiganak)
    const allWater = [
      ...(ALEX_TSAPLINO_POLY.length >= 3 ? [{ id: 'tsaplino', ring: ALEX_TSAPLINO_POLY }] : []),
      ...ALEX_WATER_POLYS,
    ];
    for (const w of allWater) {
      this.traceRing(ctx, proj, w.ring);
      ctx.fillStyle = pal.waterFill;
      ctx.fill();
      if (iceSheenAlpha > 0) {
        ctx.fillStyle = `rgba(226, 244, 255, ${iceSheenAlpha})`;
        ctx.fill();
      }
      ctx.strokeStyle = pal.waterBank;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawRoadsAndBridge(ctx: CanvasRenderingContext2D, proj: VillageProjector, pal: VillagePalette): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Minor village streets
    ctx.strokeStyle = pal.roadMinor;
    ctx.lineWidth = Math.max(1.2, 2.0 * Math.sqrt(proj.zoom));
    for (const rd of ALEX_ROADS_MINOR) {
      this.traceLine(ctx, proj, rd);
      ctx.stroke();
    }

    // Primary roads (towards Ust-Buzuluk, Yaminsky, Poklonovsky)
    const pw = Math.max(3.4, 5.2 * Math.sqrt(proj.zoom));
    for (const rd of ALEX_ROADS_PRIMARY) {
      this.traceLine(ctx, proj, rd);
      ctx.strokeStyle = pal.roadPrimaryEdge;
      ctx.lineWidth = pw + 2.2;
      ctx.stroke();
      ctx.strokeStyle = pal.roadPrimary;
      ctx.lineWidth = pw;
      ctx.stroke();
    }

    // Poklonovsky Bridge highlight
    const bp = projectVillageLonLat(proj, 42.17587, 50.28956);
    const bw = Math.max(9, 13 * Math.sqrt(proj.zoom));
    ctx.save();
    ctx.translate(bp.x, bp.y);
    ctx.rotate(-0.22);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-bw * 0.65, -4, bw * 1.3, 8);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(-bw * 0.58, -2.2, bw * 1.16, 4.4);
    ctx.restore();
    ctx.restore();
  }

  private drawHouses(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    pal: VillagePalette,
    snowy: boolean,
  ): void {
    const s = Math.max(2.6, Math.min(7.5, 3.2 * Math.sqrt(proj.zoom)));
    ctx.save();
    for (let i = 0; i < ALEX_HOUSES.length; i++) {
      const [lon, lat] = ALEX_HOUSES[i];
      const p = projectVillageLonLat(proj, lon, lat);
      ctx.fillStyle = pal.houseWall;
      ctx.fillRect(p.x - s * 0.7, p.y - s * 0.4, s * 1.4, s * 0.95);
      ctx.beginPath();
      ctx.moveTo(p.x - s * 0.9, p.y - s * 0.35);
      ctx.lineTo(p.x, p.y - s * 1.15);
      ctx.lineTo(p.x + s * 0.9, p.y - s * 0.35);
      ctx.closePath();
      ctx.fillStyle = snowy ? '#e2f1fc' : pal.houseRoof[i % pal.houseRoof.length];
      ctx.fill();
    }
    ctx.restore();
  }

  private drawInteractiveZones(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: VillagePalette,
  ): void {
    ctx.save();
    for (const zone of ALEX_ZONES) {
      const isSelected = state.activeZoneId === zone.id;
      const isHovered = state.hoveredZoneId === zone.id;
      this.traceRing(ctx, proj, zone.ring);
      ctx.fillStyle = zone.accentColor + (isSelected ? '38' : isHovered ? '28' : '14');
      ctx.fill();
      ctx.strokeStyle = zone.accentColor + (isSelected ? 'ee' : isHovered ? 'cc' : '77');
      ctx.lineWidth = isSelected ? 2.8 : isHovered ? 2.1 : 1.3;
      ctx.setLineDash(isSelected ? [] : [5, 4]);
      ctx.stroke();

      const c = projectVillageLonLat(proj, zone.center.lon, zone.center.lat);
      if (isSelected || isHovered || proj.zoom <= 1.55) {
        this.drawPillLabel(ctx, `${zone.emoji} ${zone.name}`, c.x, c.y, pal, zone.accentColor, isSelected || isHovered);
      }
    }
    ctx.restore();
  }

  private drawArcs(ctx: CanvasRenderingContext2D, proj: VillageProjector, state: VillageRenderState): void {
    if (!state.arcs.length) return;
    ctx.save();
    for (const arc of state.arcs) {
      const a = projectVillageLonLat(proj, arc.from.lon, arc.from.lat);
      const b = projectVillageLonLat(proj, arc.to.lon, arc.to.lat);
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5 - Math.min(48, Math.hypot(b.x - a.x, b.y - a.y) * 0.22);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = arc.from.id === state.activePinId || arc.to.id === state.activePinId ? 2.8 : 1.8;
      ctx.setLineDash(arc.dashed ? [5, 5] : []);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLandmarks(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: VillagePalette,
  ): ProjectedVillageLandmark[] {
    const out: ProjectedVillageLandmark[] = [];
    ctx.save();
    for (const lm of ALEX_LANDMARKS) {
      const active = state.activeLandmarkId === lm.id;
      const hovered = state.hoveredLandmarkId === lm.id;
      const minZ = lm.minZoom ?? 1.0;
      if (!active && !hovered && !state.showLandmarkLabels && proj.zoom < minZ) {
        continue;
      }
      const pt = projectVillageLonLat(proj, lm.lon, lm.lat);
      const r = active ? 15 : hovered ? 14 : 11.5;
      out.push({ landmark: lm, x: pt.x, y: pt.y, radius: r + 4 });

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = pal.labelBg;
      ctx.fill();
      ctx.strokeStyle = lm.accentColor;
      ctx.lineWidth = active || hovered ? 2.6 : 1.8;
      ctx.stroke();

      ctx.font = `${active ? 14 : 12}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lm.emoji, pt.x, pt.y + 0.5);

      if (active || hovered || (state.showLandmarkLabels && proj.zoom >= minZ)) {
        this.drawPillLabel(ctx, lm.title, pt.x, pt.y + r + 11, pal, lm.accentColor, active || hovered);
      }
    }
    ctx.restore();
    return out;
  }

  private drawArchetypes(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: VillagePalette,
    now: number,
  ): ProjectedVillageArchetype[] {
    const out: ProjectedVillageArchetype[] = [];
    ctx.save();
    for (let i = 0; i < ALEX_ARCHETYPES.length; i++) {
      const arch = ALEX_ARCHETYPES[i];
      const active = state.activeArchetypeId === arch.id;
      const hovered = state.hoveredArchetypeId === arch.id;
      if (arch.stealth && !state.foresterRevealed && !active && !hovered) {
        continue;
      }
      const pt = projectVillageLonLat(proj, arch.lon, arch.lat);
      const bob = Math.sin(now * 0.003 + i * 1.1) * 2.4;
      const y = pt.y + bob;
      const r = active ? 18 : hovered ? 17 : 15;
      out.push({ archetype: arch, x: pt.x, y, radius: r + 5 });

      // Soft aura ring
      ctx.beginPath();
      ctx.arc(pt.x, y, r + 4.5, 0, Math.PI * 2);
      ctx.fillStyle = arch.accentColor + (active ? '44' : '26');
      ctx.fill();

      // Avatar medallion
      ctx.beginPath();
      ctx.arc(pt.x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = pal.isDark ? '#0f172a' : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = arch.accentColor;
      ctx.lineWidth = active || hovered ? 3.2 : 2.4;
      ctx.stroke();

      ctx.font = `${active ? 18 : 15}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arch.emoji, pt.x, y + 0.5);

      this.drawPillLabel(ctx, arch.name, pt.x, y - r - 10, pal, arch.accentColor, active || hovered);
    }
    ctx.restore();
    return out;
  }

  private drawPins(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: VillagePalette,
    now: number,
  ): ProjectedVillagePin[] {
    const out: ProjectedVillagePin[] = [];
    ctx.save();
    for (let i = 0; i < state.pins.length; i++) {
      const pin = state.pins[i];
      const base = projectVillageLonLat(proj, pin.lon, pin.lat);
      const active = state.activePinId === pin.id;
      const hovered = state.hoveredPinId === pin.id;
      const bounce = active ? Math.abs(Math.sin(now * 0.0055)) * 7 : Math.sin(now * 0.0025 + i) * 1.5;
      const headY = base.y - 22 - bounce;
      const r = active ? 15 : hovered ? 14 : 12.5;
      out.push({
        pin,
        x: base.x,
        y: headY,
        steadyX: base.x,
        steadyY: base.y - 22,
        baseX: base.x,
        baseY: base.y,
        radius: r + 4,
      });

      // Pin shadow
      ctx.beginPath();
      ctx.ellipse(base.x, base.y, 7, 3.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.fill();

      // Pin stem
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x, headY + r * 0.7);
      ctx.strokeStyle = pin.color;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Pin circle
      ctx.beginPath();
      ctx.arc(base.x, headY, r, 0, Math.PI * 2);
      ctx.fillStyle = pin.accentBg;
      ctx.fill();
      ctx.strokeStyle = pin.color;
      ctx.lineWidth = active || hovered ? 3 : 2.2;
      ctx.stroke();

      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pin.emoji, base.x, headY + 0.5);

      if ((hovered || (active && !state.suppressActiveLabel)) && pin.placeLabel) {
        this.drawPillLabel(ctx, pin.placeLabel, base.x, headY - r - 11, pal, pin.color, true);
      }
    }
    ctx.restore();
    return out;
  }

  private drawPickCrosshair(
    ctx: CanvasRenderingContext2D,
    pick: { sx: number; sy: number; lat: number; lon: number },
    pal: VillagePalette,
  ): void {
    ctx.save();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pick.sx, pick.sy, 11, 0, Math.PI * 2);
    ctx.moveTo(pick.sx - 16, pick.sy);
    ctx.lineTo(pick.sx + 16, pick.sy);
    ctx.moveTo(pick.sx, pick.sy - 16);
    ctx.lineTo(pick.sx, pick.sy + 16);
    ctx.stroke();
    this.drawPillLabel(ctx, `${pick.lat.toFixed(4)}°, ${pick.lon.toFixed(4)}°`, pick.sx, pick.sy - 20, pal, '#ef4444', true);
    ctx.restore();
  }

  private drawPillLabel(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    pal: VillagePalette,
    border: string,
    bold: boolean,
  ): void {
    ctx.save();
    ctx.font = `${bold ? '800' : '700'} 10.5px system-ui, sans-serif`;
    const w = ctx.measureText(text).width + 12;
    const h = 18;
    const rx = x - w * 0.5;
    const ry = y - h * 0.5;
    ctx.beginPath();
    ctx.roundRect(rx, ry, w, h, 9);
    ctx.fillStyle = pal.labelBg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = bold ? 1.5 : 1;
    ctx.stroke();
    ctx.fillStyle = pal.labelInk;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  private traceRing(ctx: CanvasRenderingContext2D, proj: VillageProjector, ring: readonly VillageLonLat[]): void {
    ctx.beginPath();
    for (let i = 0; i < ring.length; i++) {
      const pt = projectVillageLonLat(proj, ring[i][0], ring[i][1]);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
  }

  private traceLine(ctx: CanvasRenderingContext2D, proj: VillageProjector, pts: readonly VillageLonLat[]): void {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const pt = projectVillageLonLat(proj, pts[i][0], pts[i][1]);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
  }
}
