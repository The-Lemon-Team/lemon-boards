import {
  ALEX_ZONES,
  VillageArchetypeDef,
  VillageLandmarkDef,
  VillageZoneDef,
} from './globe-alexeyevskaya-data';
import { clampNum } from './globe-math.utils';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import { pointInLonLatRing } from './globe-spb-data';
import { GlobeThemePalette } from './globe-themes';
import {
  GlobeVillageRenderer,
  VillageRenderResult,
  computeVillageProjector,
  projectVillageLonLat,
  screenToVillageLonLat,
} from './globe-village-renderer';
import { VillageWeatherSnapshot } from './globe-village-weather.service';
import { GlobePinAnchorPos } from './globe-viewport-controller';

export interface VillageViewportSnapshot {
  theme: GlobeThemePalette;
  weather: VillageWeatherSnapshot;
  showZones: boolean;
  showArchetypes: boolean;
  showLandmarkLabels: boolean;
  sidebarOpen: boolean;
  isPickMode: boolean;
  pins: readonly GlobePinItem[];
  arcs: readonly GlobeArcPair[];
  activePinId: string | null;
  activeLandmarkId: string | null;
  activeZoneId: string | null;
  activeArchetypeId: string | null;
}

export interface VillageViewportCallbacks {
  getSnapshot: () => VillageViewportSnapshot;
  onHoverPin: (payload: { pin: GlobePinItem; x: number; y: number } | null) => void;
  onHoverLandmark: (payload: { landmark: VillageLandmarkDef; x: number; y: number } | null) => void;
  onHoverZone: (payload: { zone: VillageZoneDef; x: number; y: number } | null) => void;
  onHoverArchetype: (payload: { archetype: VillageArchetypeDef; x: number; y: number } | null) => void;
  onForesterState?: (revealed: boolean) => void;
  onSelectPin: (pin: GlobePinItem) => void;
  onSelectLandmark: (landmark: VillageLandmarkDef) => void;
  onSelectZone: (zone: VillageZoneDef) => void;
  onSelectArchetype: (archetype: VillageArchetypeDef) => void;
  onActivePinPosition?: (pos: GlobePinAnchorPos | null) => void;
  onPickGeo: (payload: { lat: number; lon: number; clientX: number; clientY: number }) => void;
  onCameraGeo?: (geo: { lat: number; lon: number }) => void;
  onFps: (fps: number) => void;
}

/** 60 FPS Canvas2D pan/zoom/hit-test controller for Stanitsa Alexeyevskaya village map outside NgZone. */
export class GlobeVillageViewportController {
  private readonly renderer = new GlobeVillageRenderer();
  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private width = 800;
  private height = 600;
  private dpr = 1;
  private rafId = 0;

  private panX = 0;
  private panY = 0;
  private velX = 0;
  private velY = 0;
  private zoom = 1;
  private targetZoom = 1;
  private flyActive = false;
  private targetPanX = 0;
  private targetPanY = 0;

  private isDragging = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private hoveredPinId: string | null = null;
  private hoveredLandmarkId: string | null = null;
  private hoveredZoneId: string | null = null;
  private hoveredArchetypeId: string | null = null;
  private foresterRevealed = false;
  private pickHover: { sx: number; sy: number; lat: number; lon: number } | null = null;
  private lastRender: VillageRenderResult = { pins: [], landmarks: [], archetypes: [] };
  private frameCount = 0;
  private lastFpsUpdate = performance.now();
  private lastCoordsUpdate = 0;

  constructor(
    private readonly host: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: VillageViewportCallbacks,
  ) {}

  start(): void {
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.handleResize();
    this.resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(this.handleResize);
    this.resizeObserver?.observe(this.host);
    window.addEventListener('resize', this.handleResize, { passive: true });
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.rafId = requestAnimationFrame(this.renderLoop);
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.handleResize);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.callbacks.onActivePinPosition?.(null);
  }

  resetCamera(immediate = false): void {
    this.velX = 0;
    this.velY = 0;
    if (immediate) {
      this.panX = 0;
      this.panY = 0;
      this.zoom = 1;
      this.targetZoom = 1;
      this.flyActive = false;
      return;
    }
    this.targetPanX = 0;
    this.targetPanY = 0;
    this.targetZoom = 1;
    this.flyActive = true;
  }

  flyToLatLon(lat: number, lon: number, targetZoom = 2.2): void {
    const snap = this.callbacks.getSnapshot();
    const baseProj = computeVillageProjector(this.width, this.height, 0, 0, targetZoom, snap.sidebarOpen);
    const pt = projectVillageLonLat(baseProj, lon, lat);
    const neutral = computeVillageProjector(this.width, this.height, 0, 0, 1, snap.sidebarOpen);
    this.targetPanX = neutral.cx - pt.x;
    this.targetPanY = neutral.cy - pt.y;
    this.targetZoom = clampNum(targetZoom, 0.75, 5.5);
    this.flyActive = true;
  }

  clearPickHover(): void {
    this.pickHover = null;
  }

  private readonly handleResize = (): void => {
    const rect = this.host.getBoundingClientRect();
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(320, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.isDragging = true;
    this.flyActive = false;
    this.velX = 0;
    this.velY = 0;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const inside = sx >= 0 && sy >= 0 && sx <= this.width && sy <= this.height;
    const snap = this.callbacks.getSnapshot();

    if (this.isDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.panX += dx;
      this.panY += dy;
      this.velX = dx * 0.7;
      this.velY = dy * 0.7;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.canvas.style.cursor = 'grabbing';
      return;
    }

    if (!inside) {
      this.clearHover();
      return;
    }

    const proj = computeVillageProjector(this.width, this.height, this.panX, this.panY, this.zoom, snap.sidebarOpen);
    const geo = screenToVillageLonLat(proj, sx, sy);

    // Reveal stealth Forester whenever cursor is inside a forest zone (or selected zone is forest)
    const hoveredZone = snap.showZones ? this.findZoneAt(geo.lon, geo.lat) : null;
    const activeZone = ALEX_ZONES.find((z) => z.id === snap.activeZoneId) ?? null;
    const inForest = hoveredZone?.kind === 'forest' || activeZone?.kind === 'forest';
    if (inForest !== this.foresterRevealed) {
      this.foresterRevealed = inForest;
      this.callbacks.onForesterState?.(inForest);
    }

    if (snap.isPickMode) {
      this.pickHover = { sx, sy, lat: geo.lat, lon: geo.lon };
      this.canvas.style.cursor = 'crosshair';
      this.clearHover();
      return;
    }
    this.pickHover = null;

    // 1. Pins
    const hitPin = this.lastRender.pins.find((p) => Math.hypot(p.x - sx, p.y - sy) <= p.radius);
    if (hitPin) {
      this.setHovered(hitPin.pin.id, null, null, null);
      this.callbacks.onHoverPin({ pin: hitPin.pin, x: e.clientX, y: e.clientY });
      this.callbacks.onHoverArchetype(null);
      this.callbacks.onHoverLandmark(null);
      this.callbacks.onHoverZone(null);
      this.canvas.style.cursor = 'pointer';
      return;
    }

    // 2. Archetypes
    const hitArch = this.lastRender.archetypes.find((a) => Math.hypot(a.x - sx, a.y - sy) <= a.radius);
    if (hitArch) {
      this.setHovered(null, hitArch.archetype.id, null, null);
      this.callbacks.onHoverArchetype({ archetype: hitArch.archetype, x: e.clientX, y: e.clientY });
      this.callbacks.onHoverPin(null);
      this.callbacks.onHoverLandmark(null);
      this.callbacks.onHoverZone(null);
      this.canvas.style.cursor = 'pointer';
      return;
    }

    // 3. Landmarks
    const hitLm = this.lastRender.landmarks.find((l) => Math.hypot(l.x - sx, l.y - sy) <= l.radius);
    if (hitLm) {
      this.setHovered(null, null, hitLm.landmark.id, null);
      this.callbacks.onHoverLandmark({ landmark: hitLm.landmark, x: e.clientX, y: e.clientY });
      this.callbacks.onHoverPin(null);
      this.callbacks.onHoverArchetype(null);
      this.callbacks.onHoverZone(null);
      this.canvas.style.cursor = 'pointer';
      return;
    }

    // 4. Interactive Zones
    if (hoveredZone) {
      this.setHovered(null, null, null, hoveredZone.id);
      this.callbacks.onHoverZone({ zone: hoveredZone, x: e.clientX, y: e.clientY });
      this.callbacks.onHoverPin(null);
      this.callbacks.onHoverArchetype(null);
      this.callbacks.onHoverLandmark(null);
      this.canvas.style.cursor = 'pointer';
      return;
    }

    this.clearHover();
    this.canvas.style.cursor = 'grab';
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    this.isDragging = false;
    const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    if (moved > 6) return;

    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    if (sx < 0 || sy < 0 || sx > this.width || sy > this.height) return;

    const snap = this.callbacks.getSnapshot();
    const proj = computeVillageProjector(this.width, this.height, this.panX, this.panY, this.zoom, snap.sidebarOpen);
    const geo = screenToVillageLonLat(proj, sx, sy);

    if (snap.isPickMode) {
      this.callbacks.onPickGeo({ lat: geo.lat, lon: geo.lon, clientX: e.clientX, clientY: e.clientY });
      return;
    }

    const hitPin = this.lastRender.pins.find((p) => Math.hypot(p.x - sx, p.y - sy) <= p.radius);
    if (hitPin) {
      this.callbacks.onSelectPin(hitPin.pin);
      return;
    }
    const hitArch = this.lastRender.archetypes.find((a) => Math.hypot(a.x - sx, a.y - sy) <= a.radius);
    if (hitArch) {
      this.callbacks.onSelectArchetype(hitArch.archetype);
      return;
    }
    const hitLm = this.lastRender.landmarks.find((l) => Math.hypot(l.x - sx, l.y - sy) <= l.radius);
    if (hitLm) {
      this.callbacks.onSelectLandmark(hitLm.landmark);
      return;
    }
    if (snap.showZones) {
      const zone = this.findZoneAt(geo.lon, geo.lat);
      if (zone) {
        this.callbacks.onSelectZone(zone);
      }
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.flyActive = false;
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    const nextZoom = clampNum(this.targetZoom * factor, 0.75, 5.5);
    const ratio = nextZoom / this.targetZoom;
    const rect = this.canvas.getBoundingClientRect();
    const snap = this.callbacks.getSnapshot();
    const proj = computeVillageProjector(this.width, this.height, this.panX, this.panY, this.zoom, snap.sidebarOpen);
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    this.panX -= (mx - proj.cx) * (ratio - 1);
    this.panY -= (my - proj.cy) * (ratio - 1);
    this.targetZoom = nextZoom;
  };

  private readonly renderLoop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.renderLoop);
    if (!this.ctx) return;

    if (this.flyActive) {
      this.panX += (this.targetPanX - this.panX) * 0.14;
      this.panY += (this.targetPanY - this.panY) * 0.14;
      this.zoom += (this.targetZoom - this.zoom) * 0.14;
      if (
        Math.abs(this.targetPanX - this.panX) < 0.6 &&
        Math.abs(this.targetPanY - this.panY) < 0.6 &&
        Math.abs(this.targetZoom - this.zoom) < 0.01
      ) {
        this.flyActive = false;
      }
    } else {
      this.zoom += (this.targetZoom - this.zoom) * 0.22;
      if (!this.isDragging) {
        this.panX += this.velX;
        this.panY += this.velY;
        this.velX *= 0.88;
        this.velY *= 0.88;
      }
    }

    const snap = this.callbacks.getSnapshot();
    const activeZone = ALEX_ZONES.find((z) => z.id === snap.activeZoneId) ?? null;
    const revealForester = this.foresterRevealed || activeZone?.kind === 'forest' || snap.activeArchetypeId === 'forester';

    this.lastRender = this.renderer.render(this.ctx, {
      width: this.width,
      height: this.height,
      dpr: this.dpr,
      panX: this.panX,
      panY: this.panY,
      zoom: this.zoom,
      sidebarOpen: snap.sidebarOpen,
      now,
      theme: snap.theme,
      weather: snap.weather,
      showZones: snap.showZones,
      showArchetypes: snap.showArchetypes,
      showLandmarkLabels: snap.showLandmarkLabels,
      foresterRevealed: revealForester,
      pins: snap.pins,
      arcs: snap.arcs,
      activePinId: snap.activePinId,
      hoveredPinId: this.hoveredPinId,
      activeLandmarkId: snap.activeLandmarkId,
      hoveredLandmarkId: this.hoveredLandmarkId,
      activeZoneId: snap.activeZoneId,
      hoveredZoneId: this.hoveredZoneId,
      activeArchetypeId: snap.activeArchetypeId,
      hoveredArchetypeId: this.hoveredArchetypeId,
      suppressActiveLabel: true,
      pickHover: this.pickHover,
    });

    this.emitActivePinAnchor(snap.activePinId);

    if (now - this.lastCoordsUpdate > 160) {
      this.lastCoordsUpdate = now;
      const proj = computeVillageProjector(this.width, this.height, this.panX, this.panY, this.zoom, snap.sidebarOpen);
      const centerGeo = screenToVillageLonLat(proj, this.width * 0.5, this.height * 0.5);
      this.callbacks.onCameraGeo?.({
        lat: Math.round(centerGeo.lat * 1000) / 1000,
        lon: Math.round(centerGeo.lon * 1000) / 1000,
      });
    }

    this.frameCount++;
    if (now - this.lastFpsUpdate >= 500) {
      const fps = Math.round((this.frameCount * 1000) / (now - this.lastFpsUpdate));
      this.frameCount = 0;
      this.lastFpsUpdate = now;
      this.callbacks.onFps(fps);
    }
  };

  private emitActivePinAnchor(activePinId: string | null): void {
    if (!activePinId) {
      this.callbacks.onActivePinPosition?.(null);
      return;
    }
    const found = this.lastRender.pins.find((p) => p.pin.id === activePinId);
    if (!found) {
      this.callbacks.onActivePinPosition?.(null);
      return;
    }
    this.callbacks.onActivePinPosition?.({
      x: found.steadyX,
      y: found.steadyY,
      baseX: found.baseX,
      baseY: found.baseY,
      stageWidth: this.width,
      stageHeight: this.height,
    });
  }

  private findZoneAt(lon: number, lat: number): VillageZoneDef | null {
    for (const z of ALEX_ZONES) {
      if (z.ring.length >= 3 && pointInLonLatRing(lon, lat, z.ring)) {
        return z;
      }
    }
    return null;
  }

  private setHovered(
    pinId: string | null,
    archId: string | null,
    lmId: string | null,
    zoneId: string | null,
  ): void {
    this.hoveredPinId = pinId;
    this.hoveredArchetypeId = archId;
    this.hoveredLandmarkId = lmId;
    this.hoveredZoneId = zoneId;
  }

  private clearHover(): void {
    if (this.hoveredPinId || this.hoveredArchetypeId || this.hoveredLandmarkId || this.hoveredZoneId) {
      this.setHovered(null, null, null, null);
      this.callbacks.onHoverPin(null);
      this.callbacks.onHoverArchetype(null);
      this.callbacks.onHoverLandmark(null);
      this.callbacks.onHoverZone(null);
    }
  }
}
