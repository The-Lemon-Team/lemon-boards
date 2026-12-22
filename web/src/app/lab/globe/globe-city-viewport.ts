import { DistrictLandmark, GlobeDistrictDef } from './globe-districts-data';
import { clampNum } from './globe-math.utils';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import {
  CityRenderResult,
  GlobeCityRenderer,
  ProjectedCityLandmark,
  ProjectedCityPin,
  computeCityProjector,
  projectLonLat,
  screenToCityLonLat,
} from './globe-city-renderer';
import { SPB_CENTRAL_ZONE, SpbZoneDef, pointInLonLatRing } from './globe-spb-data';
import { GlobeThemePalette } from './globe-themes';
import { GlobePinAnchorPos } from './globe-viewport-controller';

export interface CityViewportSnapshot {
  theme: GlobeThemePalette;
  district: GlobeDistrictDef;
  showWaterways: boolean;
  showDistrictPolygon: boolean;
  showLandmarkLabels: boolean;
  sidebarOpen: boolean;
  isPickMode: boolean;
  pins: readonly GlobePinItem[];
  arcs: readonly GlobeArcPair[];
  activePinId: string | null;
  activeLandmarkId: string | null;
  districtSelected: boolean;
}

export interface CityViewportCallbacks {
  getSnapshot: () => CityViewportSnapshot;
  onHoverPin: (payload: { pin: GlobePinItem; x: number; y: number } | null) => void;
  onHoverLandmark: (payload: { landmark: DistrictLandmark; x: number; y: number } | null) => void;
  onHoverZone: (payload: { zone: SpbZoneDef; x: number; y: number } | null) => void;
  onSelectPin: (pin: GlobePinItem) => void;
  onSelectLandmark: (landmark: DistrictLandmark) => void;
  onSelectZone: (zone: SpbZoneDef) => void;
  onActivePinPosition?: (pos: GlobePinAnchorPos | null) => void;
  onPickGeo: (payload: { lat: number; lon: number; clientX: number; clientY: number }) => void;
  onCameraGeo?: (geo: { lat: number; lon: number }) => void;
  onFps: (fps: number) => void;
}

/** 60 FPS Canvas2D pan/zoom/hit-test controller for City view (Path A) outside NgZone. */
export class GlobeCityViewportController {
  private readonly renderer = new GlobeCityRenderer();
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
  private hoveredZone = false;
  private pickHover: { sx: number; sy: number; lat: number; lon: number } | null = null;
  private lastRender: CityRenderResult = { pins: [], landmarks: [], districtCenter: { x: 0, y: 0 } };
  private frameCount = 0;
  private lastFpsUpdate = performance.now();
  private lastCoordsUpdate = 0;

  constructor(
    private readonly host: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: CityViewportCallbacks,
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

  flyToLatLon(lat: number, lon: number, targetZoom = 2.0): void {
    const snap = this.callbacks.getSnapshot();
    const baseProj = computeCityProjector(this.width, this.height, 0, 0, targetZoom, snap.sidebarOpen);
    const pt = projectLonLat(baseProj, lon, lat);
    const neutral = computeCityProjector(this.width, this.height, 0, 0, 1, snap.sidebarOpen);
    this.targetPanX = neutral.cx - pt.x;
    this.targetPanY = neutral.cy - pt.y;
    this.targetZoom = clampNum(targetZoom, 0.7, 4.2);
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
    this.canvas.setPointerCapture?.(e.pointerId);
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (this.isDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.panX = clampNum(this.panX + dx, -760, 760);
      this.panY = clampNum(this.panY + dy, -560, 560);
      this.velX = dx * 0.45;
      this.velY = dy * 0.45;
      this.clearAllHovers();
      return;
    }

    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
      this.clearAllHovers();
      this.pickHover = null;
      return;
    }

    const snap = this.callbacks.getSnapshot();
    const proj = computeCityProjector(this.width, this.height, this.panX, this.panY, this.zoom, snap.sidebarOpen);
    const geo = screenToCityLonLat(proj, sx, sy);

    if (snap.isPickMode) {
      this.pickHover = { sx, sy, lat: geo.lat, lon: geo.lon };
      this.canvas.style.cursor = 'crosshair';
      return;
    }
    this.pickHover = null;

    const pinHit = this.findPinHit(sx, sy);
    if (pinHit) {
      this.canvas.style.cursor = 'pointer';
      if (this.hoveredPinId !== pinHit.pin.id) {
        this.hoveredPinId = pinHit.pin.id;
        this.callbacks.onHoverPin({ pin: pinHit.pin, x: e.clientX, y: rect.top + pinHit.y });
      }
      this.setHoveredLandmark(null, e.clientX, rect.top);
      this.setHoveredZone(false, e.clientX, e.clientY);
      return;
    }
    this.setHoveredPin(null);

    const lmHit = this.findLandmarkHit(sx, sy);
    if (lmHit) {
      this.canvas.style.cursor = 'pointer';
      this.setHoveredLandmark(lmHit, rect.left + lmHit.x, rect.top + lmHit.y);
      this.setHoveredZone(false, e.clientX, e.clientY);
      return;
    }
    this.setHoveredLandmark(null, e.clientX, rect.top);

    const inCentral = snap.showDistrictPolygon && pointInLonLatRing(geo.lon, geo.lat, SPB_CENTRAL_ZONE.ring);
    this.setHoveredZone(inCentral, e.clientX, e.clientY);
    this.canvas.style.cursor = inCentral ? 'pointer' : 'grab';
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    this.isDragging = false;
    try { this.canvas.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
    if (Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY) >= 6) return;

    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const snap = this.callbacks.getSnapshot();
    const proj = computeCityProjector(this.width, this.height, this.panX, this.panY, this.zoom, snap.sidebarOpen);
    const geo = screenToCityLonLat(proj, sx, sy);

    if (snap.isPickMode) {
      this.callbacks.onPickGeo({ lat: geo.lat, lon: geo.lon, clientX: e.clientX, clientY: e.clientY });
      return;
    }

    const pinHit = this.findPinHit(sx, sy);
    if (pinHit) {
      this.callbacks.onSelectPin(pinHit.pin);
      return;
    }
    const lmHit = this.findLandmarkHit(sx, sy);
    if (lmHit) {
      this.callbacks.onSelectLandmark(lmHit.landmark);
      return;
    }
    if (snap.showDistrictPolygon && pointInLonLatRing(geo.lon, geo.lat, SPB_CENTRAL_ZONE.ring)) {
      this.callbacks.onSelectZone(SPB_CENTRAL_ZONE);
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.flyActive = false;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    this.targetZoom = clampNum(this.targetZoom * factor, 0.7, 4.4);
  };

  private findPinHit(sx: number, sy: number): ProjectedCityPin | null {
    for (let i = this.lastRender.pins.length - 1; i >= 0; i--) {
      const p = this.lastRender.pins[i];
      if (Math.hypot(sx - p.x, sy - p.y) <= p.radius + 4) return p;
    }
    return null;
  }

  private findLandmarkHit(sx: number, sy: number): ProjectedCityLandmark | null {
    for (let i = this.lastRender.landmarks.length - 1; i >= 0; i--) {
      const l = this.lastRender.landmarks[i];
      if (Math.hypot(sx - l.x, sy - l.y) <= l.radius + 5) return l;
    }
    return null;
  }

  private clearAllHovers(): void {
    this.setHoveredPin(null);
    this.setHoveredLandmark(null, 0, 0);
    this.setHoveredZone(false, 0, 0);
  }

  private setHoveredPin(pin: ProjectedCityPin | null): void {
    const id = pin?.pin.id ?? null;
    if (id === this.hoveredPinId) return;
    this.hoveredPinId = id;
    if (!id) this.callbacks.onHoverPin(null);
  }

  private setHoveredLandmark(hit: ProjectedCityLandmark | null, x: number, y: number): void {
    const id = hit?.landmark.id ?? null;
    if (id === this.hoveredLandmarkId && !id) return;
    this.hoveredLandmarkId = id;
    this.callbacks.onHoverLandmark(hit ? { landmark: hit.landmark, x, y } : null);
  }

  private setHoveredZone(inZone: boolean, x: number, y: number): void {
    if (!inZone && !this.hoveredZone) return;
    this.hoveredZone = inZone;
    this.callbacks.onHoverZone(inZone ? { zone: SPB_CENTRAL_ZONE, x, y } : null);
  }

  private readonly renderLoop = (now: number): void => {
    if (!this.isDragging) {
      if (this.flyActive) {
        this.panX += (this.targetPanX - this.panX) * 0.14;
        this.panY += (this.targetPanY - this.panY) * 0.14;
        this.zoom += (this.targetZoom - this.zoom) * 0.14;
        if (Math.hypot(this.targetPanX - this.panX, this.targetPanY - this.panY) < 0.8 && Math.abs(this.targetZoom - this.zoom) < 0.01) {
          this.flyActive = false;
        }
      } else {
        this.panX = clampNum(this.panX + this.velX, -760, 760);
        this.panY = clampNum(this.panY + this.velY, -560, 560);
        this.velX *= 0.88;
        this.velY *= 0.88;
        this.zoom += (this.targetZoom - this.zoom) * 0.18;
      }
    }

    const snap = this.callbacks.getSnapshot();
    if (this.ctx) {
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
        district: snap.district,
        showWaterways: snap.showWaterways,
        showDistrictPolygon: snap.showDistrictPolygon,
        showLandmarkLabels: snap.showLandmarkLabels,
        pins: snap.pins,
        arcs: snap.arcs,
        activePinId: snap.activePinId,
        hoveredPinId: this.hoveredPinId,
        activeLandmarkId: snap.activeLandmarkId,
        hoveredLandmarkId: this.hoveredLandmarkId,
        districtHovered: this.hoveredZone,
        districtSelected: snap.districtSelected,
        suppressActiveLabel: Boolean(snap.activePinId),
        pickHover: this.pickHover,
      });
    }

    if (this.callbacks.onActivePinPosition) {
      const active = snap.activePinId ? this.lastRender.pins.find((p) => p.pin.id === snap.activePinId) : null;
      this.callbacks.onActivePinPosition(
        active
          ? {
              x: active.steadyX,
              y: active.steadyY,
              baseX: active.baseX,
              baseY: active.baseY,
              stageWidth: this.width,
              stageHeight: this.height,
            }
          : null,
      );
    }

    if (this.callbacks.onCameraGeo && now - this.lastCoordsUpdate >= 140) {
      this.lastCoordsUpdate = now;
      const p = computeCityProjector(this.width, this.height, this.panX, this.panY, this.zoom, snap.sidebarOpen);
      const centerSx = snap.sidebarOpen && this.width >= 900 ? 336 + (this.width - 364) * 0.5 : this.width * 0.5;
      const centerSy = this.height * 0.52;
      this.callbacks.onCameraGeo(screenToCityLonLat(p, centerSx, centerSy));
    }

    this.frameCount++;
    if (now - this.lastFpsUpdate >= 500) {
      const fps = Math.round((this.frameCount * 1000) / (now - this.lastFpsUpdate));
      this.frameCount = 0;
      this.lastFpsUpdate = now;
      this.callbacks.onFps(fps);
    }

    this.rafId = requestAnimationFrame(this.renderLoop);
  };
}
