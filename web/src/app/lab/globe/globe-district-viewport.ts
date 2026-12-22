import {
  DistrictRenderResult,
  GlobeDistrictRenderer,
  ProjectedDistrictLandmark,
  ProjectedDistrictPin,
  computeDistrictProjector,
  screenToIsoUV,
} from './globe-district-renderer';
import {
  DistrictLandmark,
  GlobeDistrictDef,
  districtUVToGeo,
  geoToDistrictUV,
} from './globe-districts-data';
import { clampNum } from './globe-math.utils';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import { GlobeThemePalette } from './globe-themes';
import { GlobePinAnchorPos } from './globe-viewport-controller';

export interface DistrictViewportSnapshot {
  theme: GlobeThemePalette;
  district: GlobeDistrictDef;
  boardTitle: string;
  showSubwayCutaway: boolean;
  showTraffic: boolean;
  showLandmarkLabels: boolean;
  sidebarOpen: boolean;
  isPickMode: boolean;
  pins: readonly GlobePinItem[];
  arcs: readonly GlobeArcPair[];
  activePinId: string | null;
  activeLandmarkId: string | null;
}

export interface DistrictViewportCallbacks {
  getSnapshot: () => DistrictViewportSnapshot;
  onHoverPin: (payload: { pin: GlobePinItem; x: number; y: number } | null) => void;
  onHoverLandmark: (payload: { landmark: DistrictLandmark; x: number; y: number } | null) => void;
  onSelectPin: (pin: GlobePinItem) => void;
  onSelectLandmark: (landmark: DistrictLandmark) => void;
  onActivePinPosition?: (pos: GlobePinAnchorPos | null) => void;
  onPickGeo: (payload: { lat: number; lon: number; clientX: number; clientY: number }) => void;
  onFps: (fps: number) => void;
}

/** 60 FPS isometric pan/zoom/hit-test controller for detailed cartoon districts. */
export class GlobeDistrictViewportController {
  private readonly renderer = new GlobeDistrictRenderer();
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
  private pickHover: { sx: number; sy: number; u: number; v: number; lat: number; lon: number } | null = null;
  private lastRender: DistrictRenderResult = { pins: [], landmarks: [] };
  private frameCount = 0;
  private lastFpsUpdate = performance.now();

  constructor(
    private readonly host: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: DistrictViewportCallbacks,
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
  }

  flyToLatLon(lat: number, lon: number): void {
    const snap = this.callbacks.getSnapshot();
    const uv = geoToDistrictUV(lat, lon, snap.district);
    this.flyToUV(uv.u, uv.v);
  }

  flyToUV(u: number, v: number): void {
    const snap = this.callbacks.getSnapshot();
    const proj = computeDistrictProjector(this.width, this.height, 0, 0, this.targetZoom, snap.sidebarOpen);
    this.targetPanX = -(u - v) * proj.tileHalfW;
    this.targetPanY = -(u + v) * proj.tileHalfH;
    this.flyActive = true;
    this.velX = 0;
    this.velY = 0;
  }

  resetCamera(instant = false): void {
    this.targetZoom = 1;
    this.targetPanX = 0;
    this.targetPanY = 0;
    this.pickHover = null;
    if (instant) {
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.flyActive = false;
    } else {
      this.flyActive = true;
    }
  }

  clearPickHover(): void {
    this.pickHover = null;
  }

  private readonly handleResize = (): void => {
    const rect = this.host.getBoundingClientRect();
    this.width = Math.max(320, Math.round(rect.width || window.innerWidth));
    this.height = Math.max(320, Math.round(rect.height || window.innerHeight));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.drawCurrentFrame(performance.now());
  };

  private localCoords(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.isDragging = true;
    this.flyActive = false;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.velX = 0;
    this.velY = 0;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const pt = this.localCoords(e);
    if (this.isDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      const maxPanX = this.width * 0.55;
      const maxPanY = this.height * 0.55;
      this.panX = clampNum(this.panX + dx, -maxPanX, maxPanX);
      this.panY = clampNum(this.panY + dy, -maxPanY, maxPanY);
      this.velX = dx * 0.55;
      this.velY = dy * 0.55;
      this.clearHovers();
      return;
    }

    const snap = this.callbacks.getSnapshot();
    const proj = computeDistrictProjector(this.width, this.height, this.panX, this.panY, this.zoom, snap.sidebarOpen);

    if (snap.isPickMode) {
      const uv = screenToIsoUV(proj, pt.x, pt.y);
      if (uv) {
        const geo = districtUVToGeo(uv.u, uv.v, snap.district);
        this.pickHover = { sx: pt.x, sy: pt.y, u: uv.u, v: uv.v, ...geo };
        this.canvas.style.cursor = 'crosshair';
      } else {
        this.pickHover = null;
        this.canvas.style.cursor = 'grab';
      }
      return;
    }

    this.pickHover = null;
    const hitPin = this.findPinAt(pt.x, pt.y);
    if (hitPin) {
      this.canvas.style.cursor = 'pointer';
      this.syncHoverLandmark(null, e.clientX, e.clientY);
      if (this.hoveredPinId !== hitPin.pin.id) {
        this.hoveredPinId = hitPin.pin.id;
        this.callbacks.onHoverPin({ pin: hitPin.pin, x: e.clientX, y: e.clientY });
      }
      return;
    }
    this.syncHoverPin(null, e.clientX, e.clientY);

    const hitLm = this.findLandmarkAt(pt.x, pt.y);
    if (hitLm) {
      this.canvas.style.cursor = 'pointer';
      this.syncHoverLandmark(hitLm.landmark, e.clientX, e.clientY);
      return;
    }
    this.syncHoverLandmark(null, e.clientX, e.clientY);
    this.canvas.style.cursor = 'grab';
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    this.isDragging = false;
    if (Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY) >= 6) return;

    const pt = this.localCoords(e);
    const snap = this.callbacks.getSnapshot();
    if (snap.isPickMode) {
      const proj = computeDistrictProjector(this.width, this.height, this.panX, this.panY, this.zoom, snap.sidebarOpen);
      const uv = screenToIsoUV(proj, pt.x, pt.y);
      if (uv) {
        const geo = districtUVToGeo(uv.u, uv.v, snap.district);
        this.callbacks.onPickGeo({ ...geo, clientX: e.clientX, clientY: e.clientY });
      }
      return;
    }

    const hitPin = this.findPinAt(pt.x, pt.y);
    if (hitPin) {
      this.callbacks.onSelectPin(hitPin.pin);
      return;
    }
    const hitLm = this.findLandmarkAt(pt.x, pt.y);
    if (hitLm) {
      this.callbacks.onSelectLandmark(hitLm.landmark);
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.92 : 1.08;
    this.targetZoom = clampNum(this.targetZoom * factor, 0.72, 2.25);
  };

  private clearHovers(): void {
    if (this.hoveredPinId !== null) {
      this.hoveredPinId = null;
      this.callbacks.onHoverPin(null);
    }
    if (this.hoveredLandmarkId !== null) {
      this.hoveredLandmarkId = null;
      this.callbacks.onHoverLandmark(null);
    }
  }

  private syncHoverPin(pin: GlobePinItem | null, clientX: number, clientY: number): void {
    const nextId = pin?.id ?? null;
    if (nextId === this.hoveredPinId && !pin) return;
    this.hoveredPinId = nextId;
    this.callbacks.onHoverPin(pin ? { pin, x: clientX, y: clientY } : null);
  }

  private syncHoverLandmark(landmark: DistrictLandmark | null, clientX: number, clientY: number): void {
    const nextId = landmark?.id ?? null;
    if (nextId === this.hoveredLandmarkId && !landmark) return;
    this.hoveredLandmarkId = nextId;
    this.callbacks.onHoverLandmark(landmark ? { landmark, x: clientX, y: clientY } : null);
  }

  private findPinAt(x: number, y: number): ProjectedDistrictPin | null {
    for (let i = this.lastRender.pins.length - 1; i >= 0; i--) {
      const p = this.lastRender.pins[i];
      if (Math.hypot(p.x - x, p.y - y) <= p.radius || Math.hypot(p.baseX - x, p.baseY - y) <= 12) {
        return p;
      }
    }
    return null;
  }

  private findLandmarkAt(x: number, y: number): ProjectedDistrictLandmark | null {
    for (let i = this.lastRender.landmarks.length - 1; i >= 0; i--) {
      const lm = this.lastRender.landmarks[i];
      if (Math.hypot(lm.x - x, lm.y - y) <= lm.radius) {
        return lm;
      }
    }
    return null;
  }

  private drawCurrentFrame(now: number): void {
    if (!this.ctx) return;
    const snap = this.callbacks.getSnapshot();
    this.lastRender = this.renderer.draw(this.ctx, {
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
      boardTitle: snap.boardTitle,
      showSubwayCutaway: snap.showSubwayCutaway,
      showTraffic: snap.showTraffic,
      showLandmarkLabels: snap.showLandmarkLabels,
      pins: snap.pins,
      arcs: snap.arcs,
      activePinId: snap.activePinId,
      hoveredPinId: this.hoveredPinId,
      activeLandmarkId: snap.activeLandmarkId,
      hoveredLandmarkId: this.hoveredLandmarkId,
      suppressActiveLabel: Boolean(this.callbacks.onActivePinPosition),
      pickHover: this.pickHover,
    });

    if (this.callbacks.onActivePinPosition) {
      const active = snap.activePinId
        ? this.lastRender.pins.find((p) => p.pin.id === snap.activePinId) ?? null
        : null;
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
  }

  private readonly renderLoop = (now: number): void => {
    this.updatePhysics();
    this.drawCurrentFrame(now);
    this.frameCount++;
    if (now - this.lastFpsUpdate >= 500) {
      const currentFps = Math.min(120, Math.round((this.frameCount * 1000) / (now - this.lastFpsUpdate)));
      this.frameCount = 0;
      this.lastFpsUpdate = now;
      this.callbacks.onFps(currentFps);
    }
    this.rafId = requestAnimationFrame(this.renderLoop);
  };

  private updatePhysics(): void {
    this.zoom += (this.targetZoom - this.zoom) * 0.14;
    if (this.flyActive) {
      const dx = this.targetPanX - this.panX;
      const dy = this.targetPanY - this.panY;
      this.panX += dx * 0.12;
      this.panY += dy * 0.12;
      if (Math.abs(dx) < 0.6 && Math.abs(dy) < 0.6) {
        this.flyActive = false;
      }
      return;
    }
    if (!this.isDragging) {
      const maxPanX = this.width * 0.55;
      const maxPanY = this.height * 0.55;
      this.panX = clampNum(this.panX + this.velX, -maxPanX, maxPanX);
      this.panY = clampNum(this.panY + this.velY, -maxPanY, maxPanY);
      this.velX *= 0.91;
      this.velY *= 0.91;
    }
  }
}
