import {
  AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, ElementRef,
  NgZone, effect, inject, input, output, signal, viewChild,
} from '@angular/core';
import { GeoJSONSource, Map as MaplibreMap, Marker } from 'maplibre-gl';
import {
  ALEX_ARCHETYPES, ALEX_LANDMARKS, ALEX_VILLAGE_CENTER, ALEX_ZONES,
  VillageArchetypeDef, VillageLandmarkDef, VillageZoneDef, appendAlexOverlayToStyle,
} from './globe-alexeyevskaya-data';
import { buildSpbArcsGeoJson, loadMaplibreBasemap } from './globe-city-maplibre-style';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import { GlobeThemePalette } from './globe-themes';
import { GlobeVillageWeatherFx } from './globe-village-weather-fx';
import { VillageWeatherSnapshot } from './globe-village-weather.service';
import { GlobePinAnchorPos } from './globe-viewport-controller';

@Component({
  selector: 'app-globe-village-maplibre',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './globe-village-maplibre.component.html',
})
export class GlobeVillageMaplibreComponent implements AfterViewInit {
  private readonly mapHostRef = viewChild.required<ElementRef<HTMLDivElement>>('mapHost');
  private readonly fxCanvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('weatherFxCanvas');
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);

  private map: MaplibreMap | null = null;
  private styleLoaded = false;
  private currentThemeId = '';
  private markers: Marker[] = [];
  private readonly weatherFx = new GlobeVillageWeatherFx();
  private fxRafId = 0;

  readonly theme = input.required<GlobeThemePalette>();
  readonly weather = input.required<VillageWeatherSnapshot>();
  readonly pins = input<readonly GlobePinItem[]>([]);
  readonly arcs = input<readonly GlobeArcPair[]>([]);
  readonly activePinId = input<string | null>(null);
  readonly activeLandmarkId = input<string | null>(null);
  readonly activeZoneId = input<string | null>(null);
  readonly activeArchetypeId = input<string | null>(null);
  readonly showZones = input(true);
  readonly showArchetypes = input(true);
  readonly showLandmarkLabels = input(false);
  readonly isPickMode = input(false);

  readonly selectPin = output<GlobePinItem>();
  readonly selectLandmark = output<VillageLandmarkDef>();
  readonly selectZone = output<VillageZoneDef>();
  readonly selectArchetype = output<VillageArchetypeDef>();
  readonly hoverPin = output<{ pin: GlobePinItem; x: number; y: number } | null>();
  readonly hoverLandmark = output<{ landmark: VillageLandmarkDef; x: number; y: number } | null>();
  readonly hoverArchetype = output<{ archetype: VillageArchetypeDef; x: number; y: number } | null>();
  readonly pickGeo = output<{ lat: number; lon: number; clientX: number; clientY: number }>();
  readonly activePinPosition = output<GlobePinAnchorPos | null>();
  readonly cameraGeo = output<{ lat: number; lon: number }>();
  readonly fallbackToCanvas = output<void>();

  readonly offlineNotice = signal(false);
  readonly webglUnavailable = signal(false);
  readonly mapLoading = signal(true);

  constructor() {
    effect(() => {
      const tId = this.theme().id;
      if (this.map && this.currentThemeId !== tId) {
        this.currentThemeId = tId;
        void this.applyThemeStyle(tId);
      }
    });
    effect(() => {
      this.pins();
      this.arcs();
      this.activePinId();
      this.activeLandmarkId();
      this.activeZoneId();
      this.activeArchetypeId();
      this.showZones();
      this.showArchetypes();
      this.showLandmarkLabels();
      if (this.map && this.styleLoaded) {
        this.syncOverlayLayers();
        this.syncMarkers();
        this.emitActivePinPos();
      }
    });
  }

  ngAfterViewInit(): void {
    void this.initMap();
    this.startWeatherFxOverlay();
    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(this.fxRafId);
      this.clearMarkers();
      this.map?.remove();
      this.map = null;
    });
  }

  resetCamera(): void {
    this.map?.flyTo({
      center: [ALEX_VILLAGE_CENTER.lon + 0.002, ALEX_VILLAGE_CENTER.lat + 0.001],
      zoom: 13.3,
      pitch: 18,
      bearing: 0,
      duration: 700,
    });
  }

  flyToLatLon(lat: number, lon: number, zoom = 15.0): void {
    this.map?.flyTo({ center: [lon, lat], zoom, pitch: 24, duration: 650 });
  }

  private async initMap(): Promise<void> {
    const tId = this.theme().id;
    this.currentThemeId = tId;
    const { style, offlineFallback } = await loadMaplibreBasemap(tId);
    this.offlineNotice.set(offlineFallback);
    appendAlexOverlayToStyle(style, {
      showZones: this.showZones(),
      arcsGeoJson: buildSpbArcsGeoJson(this.arcs(), this.activePinId()),
    });

    this.ngZone.runOutsideAngular(() => {
      let map: MaplibreMap;
      try {
        map = new MaplibreMap({
          container: this.mapHostRef().nativeElement,
          style,
          center: [ALEX_VILLAGE_CENTER.lon + 0.002, ALEX_VILLAGE_CENTER.lat + 0.001],
          zoom: 13.3,
          pitch: 18,
          attributionControl: false,
        });
      } catch {
        this.ngZone.run(() => {
          this.webglUnavailable.set(true);
          this.mapLoading.set(false);
        });
        return;
      }
      this.map = map;
      map.on('load', () => {
        this.styleLoaded = true;
        this.ngZone.run(() => this.mapLoading.set(false));
        this.syncMarkers();
        this.emitActivePinPos();
        this.emitCameraGeo();
      });
      map.on('move', () => {
        this.emitActivePinPos();
        this.emitCameraGeo();
      });
      map.on('click', (ev) => {
        if (this.isPickMode()) {
          const oe = ev.originalEvent;
          this.ngZone.run(() =>
            this.pickGeo.emit({
              lat: Math.round(ev.lngLat.lat * 100000) / 100000,
              lon: Math.round(ev.lngLat.lng * 100000) / 100000,
              clientX: oe.clientX,
              clientY: oe.clientY,
            }),
          );
          return;
        }
        const hit = map.queryRenderedFeatures(ev.point, { layers: ['alex-zones-fill'] });
        const zone = ALEX_ZONES.find((z) => z.id === (hit[0]?.properties?.['id'] as string | undefined));
        if (zone && this.showZones()) this.ngZone.run(() => this.selectZone.emit(zone));
      });
      map.on('mousemove', (ev) => {
        if (this.isPickMode()) {
          map.getCanvas().style.cursor = 'crosshair';
          return;
        }
        const hit = map.queryRenderedFeatures(ev.point, { layers: ['alex-zones-fill'] });
        map.getCanvas().style.cursor = hit.length > 0 && this.showZones() ? 'pointer' : 'grab';
      });
    });
  }

  private async applyThemeStyle(themeId: GlobeThemePalette['id']): Promise<void> {
    if (!this.map) return;
    this.styleLoaded = false;
    const { style, offlineFallback } = await loadMaplibreBasemap(themeId);
    this.offlineNotice.set(offlineFallback);
    appendAlexOverlayToStyle(style, {
      showZones: this.showZones(),
      arcsGeoJson: buildSpbArcsGeoJson(this.arcs(), this.activePinId()),
    });
    this.map.setStyle(style);
    this.map.once('style.load', () => {
      this.styleLoaded = true;
      this.syncOverlayLayers();
      this.syncMarkers();
    });
  }

  private syncOverlayLayers(): void {
    const map = this.map;
    if (!map || !this.styleLoaded) return;
    if (map.getLayer('alex-zones-fill')) {
      map.setPaintProperty('alex-zones-fill', 'fill-opacity', this.showZones() ? 0.18 : 0);
      map.setPaintProperty('alex-zones-line', 'line-width', this.showZones() ? 2 : 0);
    }
    const arcSrc = map.getSource('alex-arcs-src') as GeoJSONSource | undefined;
    arcSrc?.setData(buildSpbArcsGeoJson(this.arcs(), this.activePinId()) as Parameters<GeoJSONSource['setData']>[0]);
  }

  private addButtonMarker(
    map: MaplibreMap,
    lngLat: [number, number],
    anchor: 'center' | 'bottom',
    className: string,
    html: string,
    borderColor: string,
    bg: string | null,
    onClick: () => void,
    onHover: (el: HTMLButtonElement | null) => void,
  ): void {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.style.borderColor = borderColor;
    if (bg) btn.style.background = bg;
    btn.innerHTML = html;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.ngZone.run(onClick);
    });
    btn.addEventListener('mouseenter', () => this.ngZone.run(() => onHover(btn)));
    btn.addEventListener('mouseleave', () => this.ngZone.run(() => onHover(null)));
    this.markers.push(new Marker({ element: btn, anchor }).setLngLat(lngLat).addTo(map));
  }

  private syncMarkers(): void {
    const map = this.map;
    if (!map) return;
    this.clearMarkers();

    for (const lm of ALEX_LANDMARKS) {
      const lbl = this.showLandmarkLabels() ? `<span class="globe-ml-landmark__lbl">${lm.title}</span>` : '';
      this.addButtonMarker(
        map, [lm.lon, lm.lat], 'center',
        `globe-ml-landmark${this.activeLandmarkId() === lm.id ? ' is-active' : ''}`,
        `<span>${lm.emoji}</span>${lbl}`, lm.accentColor, null,
        () => this.selectLandmark.emit(lm),
        (el) => {
          if (!el) { this.hoverLandmark.emit(null); return; }
          const r = el.getBoundingClientRect();
          this.hoverLandmark.emit({ landmark: lm, x: r.left + r.width * 0.5, y: r.top });
        },
      );
    }

    if (this.showArchetypes()) {
      const activeZone = ALEX_ZONES.find((z) => z.id === this.activeZoneId());
      const showForester = activeZone?.kind === 'forest' || this.activeArchetypeId() === 'forester';
      for (const arch of ALEX_ARCHETYPES) {
        if (arch.stealth && !showForester) continue;
        this.addButtonMarker(
          map, [arch.lon, arch.lat], 'center',
          `globe-ml-archetype${this.activeArchetypeId() === arch.id ? ' is-active' : ''}`,
          `<span>${arch.emoji}</span><span class="globe-ml-landmark__lbl">${arch.name}</span>`,
          arch.accentColor, null,
          () => this.selectArchetype.emit(arch),
          (el) => {
            if (!el) { this.hoverArchetype.emit(null); return; }
            const r = el.getBoundingClientRect();
            this.hoverArchetype.emit({ archetype: arch, x: r.left + r.width * 0.5, y: r.top });
          },
        );
      }
    }

    for (const pin of this.pins()) {
      this.addButtonMarker(
        map, [pin.lon, pin.lat], 'bottom',
        `globe-ml-pin${this.activePinId() === pin.id ? ' is-active' : ''}`,
        pin.emoji, pin.color, pin.accentBg,
        () => this.selectPin.emit(pin),
        (el) => {
          if (!el) { this.hoverPin.emit(null); return; }
          const r = el.getBoundingClientRect();
          this.hoverPin.emit({ pin, x: r.left + r.width * 0.5, y: r.top });
        },
      );
    }
  }

  private clearMarkers(): void {
    for (const m of this.markers) m.remove();
    this.markers = [];
  }

  private startWeatherFxOverlay(): void {
    this.ngZone.runOutsideAngular(() => {
      const canvas = this.fxCanvasRef().nativeElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const loop = (now: number): void => {
        this.fxRafId = requestAnimationFrame(loop);
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        this.weatherFx.render(ctx, w, h, now, this.weather(), this.theme().isDark);
      };
      this.fxRafId = requestAnimationFrame(loop);
    });
  }

  private emitActivePinPos(): void {
    const map = this.map;
    const id = this.activePinId();
    const pin = id ? this.pins().find((p) => p.id === id) : null;
    if (!map || !pin) {
      this.activePinPosition.emit(null);
      return;
    }
    const pt = map.project([pin.lon, pin.lat]);
    const el = this.mapHostRef().nativeElement;
    this.activePinPosition.emit({
      x: pt.x, y: pt.y - 20, baseX: pt.x, baseY: pt.y,
      stageWidth: el.clientWidth || window.innerWidth,
      stageHeight: el.clientHeight || window.innerHeight,
    });
  }

  private emitCameraGeo(): void {
    if (!this.map) return;
    const c = this.map.getCenter();
    this.ngZone.run(() =>
      this.cameraGeo.emit({ lat: Math.round(c.lat * 1000) / 1000, lon: Math.round(c.lng * 1000) / 1000 }),
    );
  }
}
