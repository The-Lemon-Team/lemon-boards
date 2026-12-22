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
  ALEX_PARK_POLY,
  ALEX_PITCH_POLYS,
  ALEX_REAL_BUILDINGS,
  ALEX_REAL_ROADS,
  ALEX_TSAPLINO_POLY,
  ALEX_VILLAGE_OUTLINE,
  ALEX_WATER_POLYS,
  VillageLonLat,
  VillageRealBuilding,
} from './globe-alexeyevskaya-geometry';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import { GlobeThemePalette } from './globe-themes';
import {
  ExtrusionStyleContext,
  ScreenPt,
  drawExtrudedBuilding25D,
  drawRealTrafficSignal,
  drawWatercolorPierAndBoat,
  drawWatercolorTree,
} from './globe-village-buildings';
import {
  WatercolorVillagePalette,
  getWatercolorPaperPattern,
  getWatercolorVillagePalette,
} from './globe-village-watercolor';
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

export interface ProjectedRealBuilding {
  building: VillageRealBuilding;
  rooftop: readonly ScreenPt[];
  cx: number;
  cy: number;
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
  activeBuildingId: string | null;
  hoveredBuildingId: string | null;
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
  buildings: ProjectedRealBuilding[];
}

/** Deterministic lush park & garden tree placements inside the real central park & green yards. */
const PARK_AND_YARD_TREES: ReadonlyArray<readonly [number, number, boolean]> = [
  [42.1858, 50.2914, false],
  [42.1862, 50.2912, false],
  [42.1863, 50.2907, false],
  [42.1859, 50.2906, false],
  [42.1854, 50.2907, false],
  [42.1864, 50.2915, true],
  [42.1846, 50.2923, false],
  [42.1835, 50.2922, false],
  [42.1873, 50.2918, false],
  [42.1877, 50.2911, false],
  [42.1844, 50.2895, false],
  [42.1871, 50.2892, false],
  [42.1825, 50.2915, true],
  [42.1822, 50.2901, false],
  [42.1892, 50.2926, false],
  [42.1904, 50.2922, true],
];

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
  const centerLat = ALEX_VILLAGE_CENTER.lat + 0.0012;
  const centerLon = ALEX_VILLAGE_CENTER.lon + 0.0018;
  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  const baseScale = Math.min(availW / 0.044, availH / 0.044) * 0.96;
  const cx = (sideOffset > 0 ? sideOffset + availW * 0.5 : width * 0.5) + panX;
  const cy = 186 + availH * 0.52 + panY;
  return { cx, cy, scalePxPerDegLat: baseScale * zoom, cosLat, centerLon, centerLat, zoom };
}

export function projectVillageLonLat(p: VillageProjector, lon: number, lat: number): ScreenPt {
  return {
    x: p.cx + (lon - p.centerLon) * p.cosLat * p.scalePxPerDegLat,
    y: p.cy - (lat - p.centerLat) * p.scalePxPerDegLat,
  };
}

export function screenToVillageLonLat(p: VillageProjector, sx: number, sy: number): { lat: number; lon: number } {
  const lon = p.centerLon + (sx - p.cx) / (p.cosLat * p.scalePxPerDegLat);
  const lat = p.centerLat - (sy - p.cy) / p.scalePxPerDegLat;
  return { lat: Math.round(lat * 100000) / 100000, lon: Math.round(lon * 100000) / 100000 };
}

/** Snap Map × Storybook Watercolor hybrid 2.5D village renderer for Stanitsa Alexeyevskaya. */
export class GlobeVillageRenderer {
  private readonly weatherFx = new GlobeVillageWeatherFx();

  render(ctx: CanvasRenderingContext2D, state: VillageRenderState): VillageRenderResult {
    const { width, height, dpr, now } = state;
    const atmo = getWeatherAtmosphereStyle(state.weather);
    const pal = getWatercolorVillagePalette(state.theme, atmo.isSnowy);
    const proj = computeVillageProjector(width, height, state.panX, state.panY, state.zoom, state.sidebarOpen);
    const bStyle: ExtrusionStyleContext = { isDark: pal.isDark, snowy: atmo.isSnowy, zoom: proj.zoom, now };

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Warm watercolor meadow backdrop + golden steppe pigment wash
    this.drawWatercolorBackdrop(ctx, width, height, proj, pal);

    // 2. Soft cream village contour + lush watercolor forests + park, stadium pitches & cemetery
    this.drawVillageBase(ctx, proj, pal);
    this.drawWatercolorForests(ctx, proj, pal, atmo.isSnowy);
    this.drawSpecialGrounds(ctx, proj, pal, atmo.isSnowy);

    // 3. Organic watercolor River Buzuluk, sandy beaches, Lake Tsaplino (with reeds + bobbing boat)
    this.drawWatercolorWater(ctx, proj, pal, atmo.iceSheenAlpha, atmo.isSnowy, now);

    // 4. Soft Snap Map cream roads + arched bridge + gentle sepia street names
    this.drawSoftRoads(ctx, proj, pal, width, height);

    // 5. Optional subtle zone fills beneath buildings
    if (state.showZones) {
      this.drawZonePolygons(ctx, proj, state);
    }

    // 6. All 393 real OSM building polygons in soft Snap Map × Watercolor 2.5D + park/yard greenery
    const buildings = this.drawRealBuildingsAndTrees(ctx, proj, state, pal, bStyle, atmo.isSnowy);

    // 7. Subtle watercolor cold-press paper texture unifying the entire illustrated map!
    this.drawWatercolorPaperGrain(ctx, width, height, pal);

    // 8. Atmospheric ground tint (rain/snow/fog)
    if (atmo.landTint) {
      ctx.fillStyle = atmo.landTint;
      ctx.fillRect(0, 0, width, height);
    }

    // 9. Restrained verified OSM landmarks, optional zone labels, arcs, archetypes & board pins
    const landmarks = this.drawVerifiedLandmarks(ctx, proj, state, pal, now);
    if (state.showZones) {
      this.drawZoneLabels(ctx, proj, state, pal);
    }
    this.drawArcs(ctx, proj, state);
    const archetypes = state.showArchetypes ? this.drawArchetypes(ctx, proj, state, pal, now) : [];
    const pins = this.drawPins(ctx, proj, state, pal, now);

    if (state.pickHover) {
      this.drawPickCrosshair(ctx, state.pickHover, pal);
    }
    this.weatherFx.render(ctx, width, height, now, state.weather, pal.isDark);

    ctx.restore();
    return { pins, landmarks, archetypes, buildings };
  }

  private drawWatercolorBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    proj: VillageProjector,
    pal: WatercolorVillagePalette,
  ): void {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, pal.meadowStops[0]);
    grad.addColorStop(0.55, pal.meadowStops[1]);
    grad.addColorStop(1, pal.meadowStops[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Soft golden watercolor steppe wash to the east/south-east of the village
    const steppePt = projectVillageLonLat(proj, 42.212, 50.284);
    const r = Math.max(220, 340 * proj.zoom);
    const sg = ctx.createRadialGradient(steppePt.x, steppePt.y, r * 0.1, steppePt.x, steppePt.y, r);
    sg.addColorStop(0, pal.steppeWash);
    sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);
  }

  private drawVillageBase(ctx: CanvasRenderingContext2D, proj: VillageProjector, pal: WatercolorVillagePalette): void {
    if (ALEX_VILLAGE_OUTLINE.length < 3) return;
    ctx.save();
    this.traceRing(ctx, proj, ALEX_VILLAGE_OUTLINE);
    ctx.fillStyle = pal.villageLand;
    ctx.fill();
    ctx.strokeStyle = pal.villageBorder;
    ctx.lineWidth = Math.max(1.5, 2.2 * Math.sqrt(proj.zoom));
    ctx.setLineDash([7, 6]);
    ctx.stroke();
    ctx.restore();
  }

  private drawWatercolorForests(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    pal: WatercolorVillagePalette,
    snowy: boolean,
  ): void {
    ctx.save();
    for (const f of ALEX_FOREST_POLYS) {
      this.traceRing(ctx, proj, f.ring);
      ctx.fillStyle = f.pine ? pal.forestPineBase : pal.forestLeafBase;
      ctx.fill();

      // Soft inner sunlit watercolor glow
      const pts = f.ring.map(([lon, lat]) => projectVillageLonLat(proj, lon, lat));
      let cx = 0;
      let cy = 0;
      for (const p of pts) {
        cx += p.x;
        cy += p.y;
      }
      cx /= pts.length;
      cy /= pts.length;

      const treeS = Math.max(5.5, Math.min(14, 5.8 * Math.sqrt(proj.zoom)));
      const offsets: ReadonlyArray<[number, number]> = [
        [-treeS * 2.1, -treeS * 0.9],
        [treeS * 1.9, -treeS * 0.7],
        [-treeS * 0.6, -treeS * 0.3],
        [treeS * 0.5, treeS * 0.2],
        [-treeS * 1.4, treeS * 1.15],
        [treeS * 1.45, treeS * 1.1],
      ];
      for (const [ox, oy] of offsets) {
        drawWatercolorTree(ctx, cx + ox, cy + oy, treeS, f.pine, snowy, pal.isDark);
      }
    }
    ctx.restore();
  }

  private drawSpecialGrounds(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    pal: WatercolorVillagePalette,
    snowy: boolean,
  ): void {
    if (ALEX_PARK_POLY.length >= 3) {
      this.traceRing(ctx, proj, ALEX_PARK_POLY);
      ctx.fillStyle = pal.parkFill;
      ctx.fill();
      ctx.strokeStyle = pal.parkAccent;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    for (const pitch of ALEX_PITCH_POLYS) {
      if (pitch.length < 3) continue;
      // Soft running-track terracotta border + lush watercolor grass pitch
      this.traceRing(ctx, proj, pitch);
      ctx.strokeStyle = snowy ? '#cbd5e1' : pal.pitchTrack;
      ctx.lineWidth = Math.max(3, 5 * Math.sqrt(proj.zoom));
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.fillStyle = snowy ? '#ddeef8' : pal.pitchGrass;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    if (ALEX_CEMETERY_POLY.length >= 3) {
      this.traceRing(ctx, proj, ALEX_CEMETERY_POLY);
      ctx.fillStyle = pal.cemeteryFill;
      ctx.fill();
    }
  }

  private drawWatercolorWater(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    pal: WatercolorVillagePalette,
    iceSheenAlpha: number,
    snowy: boolean,
    now: number,
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const riverW = Math.max(6.5, 10 * Math.sqrt(proj.zoom));

    // Soft warm sandy watercolor shoreline around River Buzuluk
    for (const seg of ALEX_BUZULUK_RIVER) {
      this.traceLine(ctx, proj, seg);
      ctx.strokeStyle = pal.waterSandRim;
      ctx.lineWidth = riverW + 7 * Math.sqrt(proj.zoom);
      ctx.stroke();
      ctx.strokeStyle = pal.waterShallow;
      ctx.lineWidth = riverW + 2.5;
      ctx.stroke();
      ctx.strokeStyle = pal.waterDeep;
      ctx.lineWidth = riverW * 0.72;
      ctx.stroke();

      if (iceSheenAlpha > 0) {
        ctx.strokeStyle = `rgba(235, 248, 255, ${iceSheenAlpha})`;
        ctx.lineWidth = riverW * 0.72;
        ctx.stroke();
      } else {
        ctx.save();
        ctx.setLineDash([12, 16]);
        ctx.lineDashOffset = -(now * 0.011);
        ctx.strokeStyle = pal.waterGlint;
        ctx.lineWidth = Math.max(1.2, riverW * 0.18);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Lakes with soft watercolor shallow-to-deep wash & sandy bank
    const allWater = [
      ...(ALEX_TSAPLINO_POLY.length >= 3 ? [{ id: 'tsaplino', ring: ALEX_TSAPLINO_POLY }] : []),
      ...ALEX_WATER_POLYS,
    ];
    for (const w of allWater) {
      this.traceRing(ctx, proj, w.ring);
      ctx.strokeStyle = pal.waterSandRim;
      ctx.lineWidth = Math.max(4, 6 * Math.sqrt(proj.zoom));
      ctx.stroke();
      ctx.fillStyle = pal.waterShallow;
      ctx.fill();
      ctx.save();
      ctx.clip();
      const c = w.ring.reduce(
        (acc, [lon, lat]) => {
          const p = projectVillageLonLat(proj, lon, lat);
          return { x: acc.x + p.x / w.ring.length, y: acc.y + p.y / w.ring.length };
        },
        { x: 0, y: 0 },
      );
      const rg = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, 44 * Math.sqrt(proj.zoom));
      rg.addColorStop(0, pal.waterDeep);
      rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(c.x - 160, c.y - 160, 320, 320);
      if (iceSheenAlpha > 0) {
        ctx.fillStyle = `rgba(232, 246, 255, ${iceSheenAlpha})`;
        ctx.fill();
      }
      ctx.restore();
    }

    // Cozy storybook wooden pier + gently bobbing boat on Lake Tsaplino
    const pierPt = projectVillageLonLat(proj, 42.1932, 50.2881);
    drawWatercolorPierAndBoat(ctx, pierPt.x, pierPt.y, proj.zoom, now, snowy);
    ctx.restore();
  }

  private drawSoftRoads(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    pal: WatercolorVillagePalette,
    width: number,
    height: number,
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (proj.zoom >= 1.55) {
      ctx.strokeStyle = pal.roadService;
      ctx.lineWidth = Math.max(1.2, 1.8 * Math.sqrt(proj.zoom));
      for (const rd of ALEX_REAL_ROADS) {
        if (rd.tier !== 1) continue;
        this.traceLine(ctx, proj, rd.pts);
        ctx.stroke();
      }
    }

    const w2 = Math.max(2.0, 3.6 * Math.pow(proj.zoom, 0.72));
    for (const rd of ALEX_REAL_ROADS) {
      if (rd.tier !== 2) continue;
      this.traceLine(ctx, proj, rd.pts);
      ctx.strokeStyle = pal.roadSecondaryCasing;
      ctx.lineWidth = w2 + 1.8;
      ctx.stroke();
      ctx.strokeStyle = pal.roadSecondary;
      ctx.lineWidth = w2;
      ctx.stroke();
    }

    const w3 = Math.max(4.0, 6.2 * Math.pow(proj.zoom, 0.75));
    for (const rd of ALEX_REAL_ROADS) {
      if (rd.tier !== 3) continue;
      this.traceLine(ctx, proj, rd.pts);
      ctx.strokeStyle = rd.bridge ? '#9c6e44' : pal.roadPrimaryCasing;
      ctx.lineWidth = w3 + (rd.bridge ? 4.4 : 2.6);
      ctx.stroke();
      ctx.strokeStyle = pal.roadPrimary;
      ctx.lineWidth = w3;
      ctx.stroke();
    }

    // Gentle storybook sepia street labels when zoomed into streets
    if (proj.zoom >= 2.0) {
      const labeledStreets = new Set<string>();
      ctx.font = '700 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const rd of ALEX_REAL_ROADS) {
        if (!rd.name || rd.tier < 2 || labeledStreets.has(rd.name) || rd.pts.length < 2) continue;
        const midIdx = Math.floor(rd.pts.length / 2);
        const mid = rd.pts[midIdx];
        const next = rd.pts[Math.min(rd.pts.length - 1, midIdx + 1)];
        const p1 = projectVillageLonLat(proj, mid[0], mid[1]);
        const p2 = projectVillageLonLat(proj, next[0], next[1]);
        if (p1.x < 44 || p1.x > width - 44 || p1.y < 140 || p1.y > height - 90) continue;
        labeledStreets.add(rd.name);
        let angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        if (angle > Math.PI * 0.5 || angle < -Math.PI * 0.5) angle += Math.PI;
        ctx.save();
        ctx.translate(p1.x, p1.y);
        ctx.rotate(angle);
        ctx.strokeStyle = pal.streetHalo;
        ctx.lineWidth = 3.4;
        ctx.strokeText(rd.name, 0, 0);
        ctx.fillStyle = pal.streetInk;
        ctx.fillText(rd.name, 0, 0);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawRealBuildingsAndTrees(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: WatercolorVillagePalette,
    bStyle: ExtrusionStyleContext,
    snowy: boolean,
  ): ProjectedRealBuilding[] {
    const out: ProjectedRealBuilding[] = [];
    const labelQueue: Array<{ b: VillageRealBuilding; x: number; y: number; active: boolean }> = [];
    const pad = 48;

    // Interleave central park & yard watercolor trees with the 393 real OSM buildings by Y-depth
    const items: Array<
      | { y: number; kind: 'building'; b: VillageRealBuilding; idx: number }
      | { y: number; kind: 'tree'; x: number; pine: boolean }
    > = [];

    for (let i = 0; i < ALEX_REAL_BUILDINGS.length; i++) {
      const b = ALEX_REAL_BUILDINGS[i];
      const center = projectVillageLonLat(proj, b.cx, b.cy);
      if (center.x < -pad || center.x > state.width + pad || center.y < -pad || center.y > state.height + pad) {
        continue;
      }
      items.push({ y: center.y, kind: 'building', b, idx: i });
    }

    if (proj.zoom >= 1.25) {
      for (const [lon, lat, pine] of PARK_AND_YARD_TREES) {
        const p = projectVillageLonLat(proj, lon, lat);
        if (p.x < -pad || p.x > state.width + pad || p.y < -pad || p.y > state.height + pad) continue;
        items.push({ y: p.y, kind: 'tree', x: p.x, pine });
      }
    }
    items.sort((a, b) => a.y - b.y);

    const yardTreeSize = Math.max(4.6, Math.min(11.5, 4.2 * Math.sqrt(proj.zoom)));
    for (const it of items) {
      if (it.kind === 'tree') {
        drawWatercolorTree(ctx, it.x, it.y, yardTreeSize, it.pine, snowy, pal.isDark);
        continue;
      }
      const b = it.b;
      const basePts = b.ring.map(([lon, lat]) => projectVillageLonLat(proj, lon, lat));
      const active = state.activeBuildingId === b.id;
      const hovered = state.hoveredBuildingId === b.id;
      const rooftop = drawExtrudedBuilding25D(ctx, basePts, b, bStyle, { active, hovered, colorSeed: it.idx });

      let rcx = 0;
      let rcy = 0;
      for (const p of rooftop) {
        rcx += p.x;
        rcy += p.y;
      }
      rcx /= rooftop.length;
      rcy /= rooftop.length;
      out.push({ building: b, rooftop, cx: rcx, cy: rcy });

      if (b.name) {
        const showLabel =
          active ||
          hovered ||
          (state.showLandmarkLabels && proj.zoom >= 1.45) ||
          (proj.zoom >= 2.55 && b.role !== 'residential');
        if (showLabel) {
          labelQueue.push({ b, x: rcx, y: rcy - 11, active: active || hovered });
        }
      }
    }

    // Soft storybook pill labels above rooftops with collision avoidance
    labelQueue.sort((a, b) => Number(b.active) - Number(a.active) || b.b.area - a.b.area);
    const placed: Array<{ l: number; r: number; t: number; b: number }> = [];
    for (const lbl of labelQueue) {
      const shortName = lbl.b.name!.length > 26 ? `${lbl.b.name!.slice(0, 25)}…` : lbl.b.name!;
      ctx.font = `${lbl.active ? '800' : '700'} 10px system-ui, sans-serif`;
      const halfW = ctx.measureText(shortName).width * 0.5 + 9;
      const box = { l: lbl.x - halfW, r: lbl.x + halfW, t: lbl.y - 10, b: lbl.y + 10 };
      if (!lbl.active && placed.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t)) {
        continue;
      }
      placed.push(box);
      this.drawPillLabel(ctx, shortName, lbl.x, lbl.y, pal, lbl.active ? '#f59e0b' : 'rgba(130, 112, 86, 0.35)', lbl.active);
    }

    return out;
  }

  private drawWatercolorPaperGrain(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    pal: WatercolorVillagePalette,
  ): void {
    const pattern = getWatercolorPaperPattern(ctx);
    if (!pattern) return;
    ctx.save();
    ctx.globalAlpha = pal.paperAlpha;
    ctx.globalCompositeOperation = pal.isDark ? 'soft-light' : 'multiply';
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  private drawVerifiedLandmarks(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: WatercolorVillagePalette,
    now: number,
  ): ProjectedVillageLandmark[] {
    const out: ProjectedVillageLandmark[] = [];
    ctx.save();
    for (const lm of ALEX_LANDMARKS) {
      const active = state.activeLandmarkId === lm.id;
      const hovered = state.hoveredLandmarkId === lm.id;
      const minZ = lm.minZoom ?? 1.0;
      if (!active && !hovered && !state.showLandmarkLabels && proj.zoom < minZ) continue;
      const pt = projectVillageLonLat(proj, lm.lon, lm.lat);

      if (lm.id === 'traffic-light') {
        const { hitR } = drawRealTrafficSignal(ctx, pt.x, pt.y, proj.zoom, now, active || hovered);
        out.push({ landmark: lm, x: pt.x, y: pt.y - 10, radius: hitR });
        if (active || hovered || state.showLandmarkLabels || proj.zoom >= 2.2) {
          this.drawPillLabel(ctx, '🚦 Светофор', pt.x, pt.y - 29, pal, lm.accentColor, active || hovered);
        }
        continue;
      }

      const r = active ? 11.5 : hovered ? 10.5 : 9;
      out.push({ landmark: lm, x: pt.x, y: pt.y, radius: r + 4 });
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = pal.pillBg;
      ctx.fill();
      ctx.strokeStyle = lm.accentColor;
      ctx.lineWidth = active || hovered ? 2.2 : 1.4;
      ctx.stroke();
      ctx.font = '10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lm.emoji, pt.x, pt.y + 0.5);

      if (active || hovered || state.showLandmarkLabels) {
        this.drawPillLabel(ctx, lm.title, pt.x, pt.y + r + 10, pal, lm.accentColor, active || hovered);
      }
    }
    ctx.restore();
    return out;
  }

  private drawZonePolygons(ctx: CanvasRenderingContext2D, proj: VillageProjector, state: VillageRenderState): void {
    ctx.save();
    for (const zone of ALEX_ZONES) {
      const isSelected = state.activeZoneId === zone.id;
      const isHovered = state.hoveredZoneId === zone.id;
      this.traceRing(ctx, proj, zone.ring);
      ctx.fillStyle = zone.accentColor + (isSelected ? '26' : isHovered ? '1c' : '0c');
      ctx.fill();
      ctx.strokeStyle = zone.accentColor + (isSelected ? 'dd' : isHovered ? 'bb' : '55');
      ctx.lineWidth = isSelected ? 2.2 : isHovered ? 1.6 : 1;
      ctx.setLineDash(isSelected ? [] : [5, 4]);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawZoneLabels(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: WatercolorVillagePalette,
  ): void {
    ctx.save();
    for (const zone of ALEX_ZONES) {
      const isSelected = state.activeZoneId === zone.id;
      const isHovered = state.hoveredZoneId === zone.id;
      if (isSelected || isHovered || proj.zoom <= 1.35) {
        const c = projectVillageLonLat(proj, zone.center.lon, zone.center.lat);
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

  private drawArchetypes(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: WatercolorVillagePalette,
    now: number,
  ): ProjectedVillageArchetype[] {
    const out: ProjectedVillageArchetype[] = [];
    ctx.save();
    for (let i = 0; i < ALEX_ARCHETYPES.length; i++) {
      const arch = ALEX_ARCHETYPES[i];
      const active = state.activeArchetypeId === arch.id;
      const hovered = state.hoveredArchetypeId === arch.id;
      if (arch.stealth && !state.foresterRevealed && !active && !hovered) continue;
      const pt = projectVillageLonLat(proj, arch.lon, arch.lat);
      const bob = Math.sin(now * 0.0028 + i * 1.1) * 1.8;
      const y = pt.y - 14 + bob;
      const r = active ? 15 : hovered ? 14 : 12.5;
      out.push({ archetype: arch, x: pt.x, y, radius: r + 4 });

      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y + 1, 6.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(54, 72, 54, 0.2)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(pt.x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = pal.pillBg;
      ctx.fill();
      ctx.strokeStyle = arch.accentColor;
      ctx.lineWidth = active || hovered ? 2.6 : 2;
      ctx.stroke();

      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arch.emoji, pt.x, y + 0.5);

      if (active || hovered || proj.zoom <= 1.8) {
        this.drawPillLabel(ctx, arch.name, pt.x, y - r - 9, pal, arch.accentColor, active || hovered);
      }
    }
    ctx.restore();
    return out;
  }

  private drawPins(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: WatercolorVillagePalette,
    now: number,
  ): ProjectedVillagePin[] {
    const out: ProjectedVillagePin[] = [];
    ctx.save();
    for (let i = 0; i < state.pins.length; i++) {
      const pin = state.pins[i];
      const base = projectVillageLonLat(proj, pin.lon, pin.lat);
      const active = state.activePinId === pin.id;
      const hovered = state.hoveredPinId === pin.id;
      const bounce = active ? Math.abs(Math.sin(now * 0.0055)) * 6 : Math.sin(now * 0.0025 + i) * 1.2;
      const headY = base.y - 24 - bounce;
      const r = active ? 14 : hovered ? 13 : 11.5;
      out.push({
        pin,
        x: base.x,
        y: headY,
        steadyX: base.x,
        steadyY: base.y - 24,
        baseX: base.x,
        baseY: base.y,
        radius: r + 4,
      });

      ctx.beginPath();
      ctx.ellipse(base.x, base.y, 6, 2.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(54, 72, 54, 0.22)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x, headY + r * 0.7);
      ctx.strokeStyle = pin.color;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(base.x, headY, r, 0, Math.PI * 2);
      ctx.fillStyle = pin.accentBg;
      ctx.fill();
      ctx.strokeStyle = pin.color;
      ctx.lineWidth = active || hovered ? 2.8 : 2;
      ctx.stroke();

      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pin.emoji, base.x, headY + 0.5);

      if ((hovered || (active && !state.suppressActiveLabel)) && pin.placeLabel) {
        this.drawPillLabel(ctx, pin.placeLabel, base.x, headY - r - 10, pal, pin.color, true);
      }
    }
    ctx.restore();
    return out;
  }

  private drawPickCrosshair(
    ctx: CanvasRenderingContext2D,
    pick: { sx: number; sy: number; lat: number; lon: number },
    pal: WatercolorVillagePalette,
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
    this.drawPillLabel(ctx, `${pick.lat.toFixed(5)}°, ${pick.lon.toFixed(5)}°`, pick.sx, pick.sy - 20, pal, '#ef4444', true);
    ctx.restore();
  }

  private drawPillLabel(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    pal: WatercolorVillagePalette,
    border: string,
    bold: boolean,
  ): void {
    ctx.save();
    ctx.font = `${bold ? '800' : '700'} 10px system-ui, sans-serif`;
    const w = ctx.measureText(text).width + 13;
    const h = 18;
    const rx = x - w * 0.5;
    const ry = y - h * 0.5;
    ctx.beginPath();
    ctx.roundRect(rx, ry, w, h, 9);
    ctx.fillStyle = pal.pillBg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = bold ? 1.5 : 0.9;
    ctx.stroke();
    ctx.fillStyle = pal.pillInk;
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
