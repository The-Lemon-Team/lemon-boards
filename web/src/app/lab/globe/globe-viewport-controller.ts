import { GlobeCanvasRenderer, ProjectedGlobePin } from './globe-canvas-renderer';
import { CartoonCountry, findCountryAt } from './globe-countries-data';
import { clampNum, screenToLatLon, shortestAngleDelta } from './globe-math.utils';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import { GlobeThemePalette } from './globe-themes';

export interface GlobeViewportSnapshot {
  theme: GlobeThemePalette;
  showClouds: boolean;
  showGraticule: boolean;
  showCountries: boolean;
  autoRotate: boolean;
  sidebarOpen: boolean;
  isPickMode: boolean;
  pins: readonly GlobePinItem[];
  arcs: readonly GlobeArcPair[];
  activePinId: string | null;
  activeCountryId: string | null;
  noteCountryIds: ReadonlySet<string>;
}

export interface GlobeViewportCallbacks {
  getSnapshot: () => GlobeViewportSnapshot;
  onHoverPin: (payload: { pin: GlobePinItem; x: number; y: number } | null) => void;
  onHoverCountry: (payload: { country: CartoonCountry; x: number; y: number } | null) => void;
  onSelectPin: (pin: GlobePinItem) => void;
  onPickGeo: (payload: { lat: number; lon: number; clientX: number; clientY: number }) => void;
  onFps: (fps: number) => void;
}

/** Manages 60 FPS rAF rendering, drag inertia, wheel zoom and hit-testing outside Angular NgZone. */
export class GlobeViewportController {
  private readonly renderer = new GlobeCanvasRenderer();
  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private width = 800;
  private height = 600;
  private dpr = 1;
  private rafId = 0;

  private rotLon = (-37.6173 * Math.PI) / 180;
  private rotLat = (42 * Math.PI) / 180;
  private velLon = 0;
  private velLat = 0;
  private zoom = 1;
  private targetZoom = 1;
  private flyActive = false;
  private targetLon = this.rotLon;
  private targetLat = this.rotLat;

  private isDragging = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private hoveredId: string | null = null;
  private hoveredCountryId: string | null = null;
  private pickHover: { sx: number; sy: number; lat: number; lon: number } | null = null;
  private projectedPins: ProjectedGlobePin[] = [];
  private frameCount = 0;
  private lastFpsUpdate = performance.now();

  constructor(
    private readonly host: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: GlobeViewportCallbacks,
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

  flyTo(lat: number, lon: number): void {
    this.targetLon = (-lon * Math.PI) / 180;
    this.targetLat = (lat * Math.PI) / 180;
    this.flyActive = true;
    this.velLon = 0;
    this.velLat = 0;
  }

  resetCamera(): void {
    this.targetZoom = 1;
    this.pickHover = null;
    this.flyTo(35, 30);
  }

  clearPickHover(): void {
    this.pickHover = null;
  }

  private sphereLayout(sidebarOpen: boolean): { cx: number; cy: number; radius: number } {
    const offsetX = sidebarOpen && this.width >= 1024 ? 116 : 0;
    const cx = this.width / 2 + offsetX;
    const cy = this.height / 2 + 54;
    const baseRadius = Math.min(this.width, this.height) * 0.31;
    return { cx, cy, radius: Math.max(104, baseRadius * this.zoom) };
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
    this.velLon = 0;
    this.velLat = 0;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const pt = this.localCoords(e);
    if (this.isDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      const sens = 0.0045 / this.zoom;
      this.rotLon += dx * sens;
      this.rotLat = clampNum(this.rotLat + dy * sens, -Math.PI / 2.15, Math.PI / 2.15);
      this.velLon = dx * sens * 0.65;
      this.velLat = dy * sens * 0.65;
      if (this.hoveredId !== null) {
        this.hoveredId = null;
        this.callbacks.onHoverPin(null);
      }
      if (this.hoveredCountryId !== null) {
        this.hoveredCountryId = null;
        this.callbacks.onHoverCountry(null);
      }
      return;
    }

    const snap = this.callbacks.getSnapshot();
    const { cx, cy, radius } = this.sphereLayout(snap.sidebarOpen);
    if (snap.isPickMode) {
      const geo = screenToLatLon(pt.x, pt.y, cx, cy, radius, this.rotLon, this.rotLat);
      this.pickHover = geo ? { sx: pt.x, sy: pt.y, ...geo } : null;
      this.canvas.style.cursor = geo ? 'crosshair' : 'grab';
      const hoveredC = geo && snap.showCountries ? findCountryAt(geo.lat, geo.lon) : null;
      this.syncHoveredCountry(hoveredC, e.clientX, e.clientY);
      return;
    }

    this.pickHover = null;
    const hit = this.findPinAt(pt.x, pt.y);
    if (hit) {
      this.canvas.style.cursor = 'pointer';
      if (this.hoveredCountryId !== null) {
        this.hoveredCountryId = null;
        this.callbacks.onHoverCountry(null);
      }
      if (this.hoveredId !== hit.pin.id) {
        this.hoveredId = hit.pin.id;
        this.callbacks.onHoverPin({ pin: hit.pin, x: e.clientX, y: e.clientY });
      }
      return;
    }
    if (this.hoveredId !== null) {
      this.hoveredId = null;
      this.canvas.style.cursor = 'grab';
      this.callbacks.onHoverPin(null);
    }
    if (snap.showCountries) {
      const geo = screenToLatLon(pt.x, pt.y, cx, cy, radius, this.rotLon, this.rotLat);
      const hoveredC = geo ? findCountryAt(geo.lat, geo.lon) : null;
      this.syncHoveredCountry(hoveredC, e.clientX, e.clientY);
    } else if (this.hoveredCountryId !== null) {
      this.hoveredCountryId = null;
      this.callbacks.onHoverCountry(null);
    }
  };

  private syncHoveredCountry(country: CartoonCountry | null, clientX: number, clientY: number): void {
    const nextId = country?.id ?? null;
    if (nextId === this.hoveredCountryId && !country) return;
    this.hoveredCountryId = nextId;
    this.callbacks.onHoverCountry(country ? { country, x: clientX, y: clientY } : null);
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    this.isDragging = false;
    if (Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY) >= 6) return;

    const pt = this.localCoords(e);
    const snap = this.callbacks.getSnapshot();
    if (snap.isPickMode) {
      const { cx, cy, radius } = this.sphereLayout(snap.sidebarOpen);
      const geo = screenToLatLon(pt.x, pt.y, cx, cy, radius, this.rotLon, this.rotLat);
      if (geo) {
        this.callbacks.onPickGeo({ lat: geo.lat, lon: geo.lon, clientX: e.clientX, clientY: e.clientY });
      }
      return;
    }

    const hit = this.findPinAt(pt.x, pt.y);
    if (hit) this.callbacks.onSelectPin(hit.pin);
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.92 : 1.08;
    this.targetZoom = clampNum(this.targetZoom * factor, 0.65, 2.25);
  };

  private findPinAt(x: number, y: number): ProjectedGlobePin | null {
    for (let i = this.projectedPins.length - 1; i >= 0; i--) {
      const p = this.projectedPins[i];
      if (Math.hypot(p.x - x, p.y - y) <= p.radius || Math.hypot(p.baseX - x, p.baseY - y) <= 12) {
        return p;
      }
    }
    return null;
  }

  private drawCurrentFrame(now: number): void {
    if (!this.ctx) return;
    const snap = this.callbacks.getSnapshot();
    const { cx, cy, radius } = this.sphereLayout(snap.sidebarOpen);
    this.projectedPins = this.renderer.draw(this.ctx, {
      width: this.width,
      height: this.height,
      dpr: this.dpr,
      cx,
      cy,
      radius,
      rotLon: this.rotLon,
      rotLat: this.rotLat,
      now,
      theme: snap.theme,
      showClouds: snap.showClouds,
      showGraticule: snap.showGraticule,
      showCountries: snap.showCountries,
      pins: snap.pins,
      arcs: snap.arcs,
      activePinId: snap.activePinId,
      hoveredPinId: this.hoveredId,
      hoveredCountryId: this.hoveredCountryId,
      activeCountryId: snap.activeCountryId,
      noteCountryIds: snap.noteCountryIds,
      pickHover: this.pickHover,
    });
  }

  private readonly renderLoop = (now: number): void => {
    const snap = this.callbacks.getSnapshot();
    this.updatePhysics(snap);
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

  private updatePhysics(snap: GlobeViewportSnapshot): void {
    this.zoom += (this.targetZoom - this.zoom) * 0.12;
    if (this.flyActive) {
      const dLon = shortestAngleDelta(this.targetLon, this.rotLon);
      const dLat = this.targetLat - this.rotLat;
      this.rotLon += dLon * 0.1;
      this.rotLat += dLat * 0.1;
      if (Math.abs(dLon) < 0.002 && Math.abs(dLat) < 0.002) this.flyActive = false;
      return;
    }
    if (!this.isDragging) {
      this.rotLon += this.velLon;
      this.rotLat = clampNum(this.rotLat + this.velLat, -Math.PI / 2.15, Math.PI / 2.15);
      this.velLon *= 0.93;
      this.velLat *= 0.93;
      if (snap.autoRotate && !snap.activePinId && !snap.isPickMode) {
        this.rotLon += 0.0018;
      }
    }
  }
}
