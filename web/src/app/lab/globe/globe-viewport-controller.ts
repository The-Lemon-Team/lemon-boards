import { GlobeCanvasRenderer, ProjectedGlobePin } from './globe-canvas-renderer';
import { CartoonCountry, findCountryAt } from './globe-countries-data';
import { GlobeDistrictDef, findDistrictBeaconAt } from './globe-districts-data';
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
  districts: readonly GlobeDistrictDef[];
}

export interface GlobePinAnchorPos {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  stageWidth: number;
  stageHeight: number;
}

/** Positions the pin-anchored news popup beside the bouncing pin without touching NgZone. */
export function positionPinPopupElement(
  el: HTMLElement | null | undefined,
  hostEl: HTMLElement,
  pos: GlobePinAnchorPos | null,
  sidebarOpen: boolean,
  chronicleVisible: boolean,
): void {
  if (!el) return;
  if (!pos) {
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    return;
  }
  const boxW = el.offsetWidth || 308;
  const boxH = el.offsetHeight || 180;
  const minLeft = sidebarOpen && pos.stageWidth >= 900 ? 332 : 14;
  const maxLeft = Math.max(minLeft, pos.stageWidth - boxW - 14);
  const gap = 26;

  let side: 'right' | 'left' = 'right';
  let left = pos.x + gap;
  if (left + boxW > pos.stageWidth - 14 && pos.x - gap - boxW >= minLeft) {
    side = 'left';
    left = pos.x - gap - boxW;
  }
  left = Math.max(minLeft, Math.min(maxLeft, left));

  const headerTop = Number.parseFloat(getComputedStyle(hostEl).getPropertyValue('--board-top-clear')) || 176;
  const minTop = headerTop + 56;
  const bottomReserve = chronicleVisible ? 186 : 86;
  const maxTop = Math.max(minTop, pos.stageHeight - bottomReserve - boxH);
  const top = Math.max(minTop, Math.min(maxTop, pos.y - boxH * 0.42));
  const arrowY = Math.max(18, Math.min(boxH - 22, pos.y - top));

  el.dataset['side'] = side;
  el.style.setProperty('--pin-arrow-y', `${Math.round(arrowY)}px`);
  el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  el.style.opacity = '1';
  el.style.pointerEvents = 'auto';
}

export interface GlobeViewportCallbacks {
  getSnapshot: () => GlobeViewportSnapshot;
  onHoverPin: (payload: { pin: GlobePinItem; x: number; y: number } | null) => void;
  onHoverCountry: (payload: { country: CartoonCountry; x: number; y: number } | null) => void;
  onHoverDistrict?: (payload: { district: GlobeDistrictDef; x: number; y: number } | null) => void;
  onActivePinPosition?: (pos: GlobePinAnchorPos | null) => void;
  onSelectPin: (pin: GlobePinItem) => void;
  onSelectDistrict?: (district: GlobeDistrictDef) => void;
  onPickGeo: (payload: { lat: number; lon: number; clientX: number; clientY: number }) => void;
  onCameraGeo?: (geo: { lat: number; lon: number }) => void;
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
  private hoveredDistrictId: string | null = null;
  private pickHover: { sx: number; sy: number; lat: number; lon: number } | null = null;
  private projectedPins: ProjectedGlobePin[] = [];
  private frameCount = 0;
  private lastFpsUpdate = performance.now();
  private lastReportedCamKey = '';
  private paused = false;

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

  flyTo(lat: number, lon: number, zoomTarget?: number): void {
    this.targetLon = (-lon * Math.PI) / 180;
    this.targetLat = (lat * Math.PI) / 180;
    if (typeof zoomTarget === 'number') {
      this.targetZoom = clampNum(zoomTarget, 0.65, 2.25);
    }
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

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      this.isDragging = false;
      this.flyActive = false;
      this.velLon = 0;
      this.velLat = 0;
      this.pickHover = null;
      if (this.hoveredId !== null) {
        this.hoveredId = null;
        this.callbacks.onHoverPin(null);
      }
      if (this.hoveredCountryId !== null) {
        this.hoveredCountryId = null;
        this.callbacks.onHoverCountry(null);
      }
      if (this.hoveredDistrictId !== null) {
        this.hoveredDistrictId = null;
        this.callbacks.onHoverDistrict?.(null);
      }
    } else if (this.ctx) {
      this.lastFpsUpdate = performance.now();
      this.frameCount = 0;
      this.handleResize();
      this.rafId = requestAnimationFrame(this.renderLoop);
    }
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
    if (!this.paused) this.drawCurrentFrame(performance.now());
  };

  private localCoords(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.paused || e.button !== 0) return;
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
    if (this.paused) return;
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
      this.syncHoveredDistrict(null, e.clientX, e.clientY);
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
    const geo = screenToLatLon(pt.x, pt.y, cx, cy, radius, this.rotLon, this.rotLat);
    const hoveredD = geo ? findDistrictBeaconAt(geo.lat, geo.lon, 5.2 / this.zoom) : null;
    if (hoveredD) {
      this.canvas.style.cursor = 'pointer';
      this.syncHoveredDistrict(hoveredD, e.clientX, e.clientY);
      if (this.hoveredCountryId !== null) {
        this.hoveredCountryId = null;
        this.callbacks.onHoverCountry(null);
      }
      return;
    }
    this.syncHoveredDistrict(null, e.clientX, e.clientY);
    this.canvas.style.cursor = 'grab';
    if (snap.showCountries) {
      const hoveredC = geo ? findCountryAt(geo.lat, geo.lon) : null;
      this.syncHoveredCountry(hoveredC, e.clientX, e.clientY);
    } else if (this.hoveredCountryId !== null) {
      this.hoveredCountryId = null;
      this.callbacks.onHoverCountry(null);
    }
  };

  private syncHoveredDistrict(district: GlobeDistrictDef | null, clientX: number, clientY: number): void {
    const nextId = district?.id ?? null;
    if (nextId === this.hoveredDistrictId && !district) return;
    this.hoveredDistrictId = nextId;
    this.callbacks.onHoverDistrict?.(district ? { district, x: clientX, y: clientY } : null);
  }

  private syncHoveredCountry(country: CartoonCountry | null, clientX: number, clientY: number): void {
    const nextId = country?.id ?? null;
    if (nextId === this.hoveredCountryId && !country) return;
    this.hoveredCountryId = nextId;
    this.callbacks.onHoverCountry(country ? { country, x: clientX, y: clientY } : null);
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.paused || !this.isDragging) return;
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
    if (hit) {
      this.callbacks.onSelectPin(hit.pin);
      return;
    }
    const { cx, cy, radius } = this.sphereLayout(snap.sidebarOpen);
    const geo = screenToLatLon(pt.x, pt.y, cx, cy, radius, this.rotLon, this.rotLat);
    const hitDistrict = geo ? findDistrictBeaconAt(geo.lat, geo.lon, 5.2 / this.zoom) : null;
    if (hitDistrict) {
      this.callbacks.onSelectDistrict?.(hitDistrict);
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (this.paused) return;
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
      districts: snap.districts,
      hoveredDistrictId: this.hoveredDistrictId,
      suppressActiveLabel: Boolean(this.callbacks.onActivePinPosition),
      pickHover: this.pickHover,
    });

    if (this.callbacks.onActivePinPosition) {
      const active = snap.activePinId
        ? this.projectedPins.find((p) => p.pin.id === snap.activePinId) ?? null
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
    if (this.paused) return;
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
    this.emitCameraGeoIfChanged();
    this.rafId = requestAnimationFrame(this.renderLoop);
  };

  private emitCameraGeoIfChanged(): void {
    if (!this.callbacks.onCameraGeo) return;
    const lat = Math.round(((this.rotLat * 180) / Math.PI) * 10) / 10;
    let rawLon = (-this.rotLon * 180) / Math.PI;
    rawLon = ((((rawLon + 180) % 360) + 360) % 360) - 180;
    const lon = Math.round(rawLon * 10) / 10;
    const key = `${lat}:${lon}`;
    if (key === this.lastReportedCamKey) return;
    this.lastReportedCamKey = key;
    this.callbacks.onCameraGeo({ lat, lon });
  }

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
