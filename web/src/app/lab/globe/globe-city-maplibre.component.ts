import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { GeoJSONSource, Map as MaplibreMap, Marker } from 'maplibre-gl';
import {
  appendSpbOverlayToStyle,
  buildSpbArcsGeoJson,
  loadMaplibreBasemap,
} from './globe-city-maplibre-style';
import { DistrictLandmark, GlobeDistrictDef } from './globe-districts-data';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import { SPB_CENTRAL_ZONE, SPB_LANDMARK_COORDS, SpbZoneDef } from './globe-spb-data';
import { GlobeThemePalette } from './globe-themes';
import { GlobePinAnchorPos } from './globe-viewport-controller';

@Component({
  selector: 'app-globe-city-maplibre',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './globe-city-maplibre.component.html',
})
export class GlobeCityMaplibreComponent implements AfterViewInit {
  private readonly mapHostRef = viewChild.required<ElementRef<HTMLDivElement>>('mapHost');
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);

  private map: MaplibreMap | null = null;
  private styleLoaded = false;
  private currentThemeId = '';
  private landmarkMarkers = new Map<string, Marker>();
  private pinMarkers = new Map<string, Marker>();
  private zoneMarker: Marker | null = null;

  readonly district = input.required<GlobeDistrictDef>();
  readonly theme = input.required<GlobeThemePalette>();
  readonly pins = input<readonly GlobePinItem[]>([]);
  readonly arcs = input<readonly GlobeArcPair[]>([]);
  readonly activePinId = input<string | null>(null);
  readonly activeLandmarkId = input<string | null>(null);
  readonly zoneSelected = input(false);
  readonly showDistrictPolygon = input(true);
  readonly showLandmarkLabels = input(false);
  readonly isPickMode = input(false);

  readonly selectPin = output<GlobePinItem>();
  readonly selectLandmark = output<DistrictLandmark>();
  readonly selectZone = output<SpbZoneDef>();
  readonly hoverPin = output<{ pin: GlobePinItem; x: number; y: number } | null>();
  readonly hoverLandmark = output<{ landmark: DistrictLandmark; x: number; y: number } | null>();
  readonly pickGeo = output<{ lat: number; lon: number; clientX: number; clientY: number }>();
  readonly activePinPosition = output<GlobePinAnchorPos | null>();
  readonly cameraGeo = output<{ lat: number; lon: number }>();

  readonly offlineNotice = signal(false);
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
      this.zoneSelected();
      this.showDistrictPolygon();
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
    this.destroyRef.onDestroy(() => {
      this.clearMarkers();
      this.map?.remove();
      this.map = null;
      this.activePinPosition.emit(null);
    });
  }

  resetCamera(): void {
    this.map?.flyTo({ center: [30.31, 59.92], zoom: 9.9, pitch: 20, bearing: 0, duration: 750 });
  }

  flyToLatLon(lat: number, lon: number, zoom = 13.2): void {
    this.map?.flyTo({ center: [lon, lat], zoom, pitch: 32, duration: 700 });
  }

  private async initMap(): Promise<void> {
    const tId = this.theme().id;
    this.currentThemeId = tId;
    const { style, offlineFallback } = await loadMaplibreBasemap(tId);
    this.offlineNotice.set(offlineFallback);
    appendSpbOverlayToStyle(style, {
      themeId: tId,
      showDistrictPolygon: this.showDistrictPolygon(),
      districtHighlighted: this.zoneSelected(),
      arcs: this.arcs(),
      activePinId: this.activePinId(),
    });

    this.ngZone.runOutsideAngular(() => {
      const container = this.mapHostRef().nativeElement;
      const map = new MaplibreMap({
        container,
        style,
        center: [30.31, 59.92],
        zoom: 9.9,
        pitch: 20,
        attributionControl: false,
      });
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
              lat: Math.round(ev.lngLat.lat * 10000) / 10000,
              lon: Math.round(ev.lngLat.lng * 10000) / 10000,
              clientX: oe.clientX,
              clientY: oe.clientY,
            }),
          );
          return;
        }
        const hit = map.queryRenderedFeatures(ev.point, { layers: ['spb-central-fill'] });
        if (hit.length > 0 && this.showDistrictPolygon()) {
          this.ngZone.run(() => this.selectZone.emit(SPB_CENTRAL_ZONE));
        }
      });
      map.on('mousemove', (ev) => {
        if (this.isPickMode()) {
          map.getCanvas().style.cursor = 'crosshair';
          return;
        }
        const hit = map.queryRenderedFeatures(ev.point, { layers: ['spb-central-fill'] });
        map.getCanvas().style.cursor = hit.length > 0 && this.showDistrictPolygon() ? 'pointer' : 'grab';
      });
    });
  }

  private async applyThemeStyle(themeId: GlobeThemePalette['id']): Promise<void> {
    if (!this.map) return;
    this.styleLoaded = false;
    const { style, offlineFallback } = await loadMaplibreBasemap(themeId);
    this.offlineNotice.set(offlineFallback);
    appendSpbOverlayToStyle(style, {
      themeId,
      showDistrictPolygon: this.showDistrictPolygon(),
      districtHighlighted: this.zoneSelected(),
      arcs: this.arcs(),
      activePinId: this.activePinId(),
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
    if (map.getLayer('spb-central-fill')) {
      const opacity = !this.showDistrictPolygon() ? 0 : this.zoneSelected() ? 0.34 : 0.2;
      map.setPaintProperty('spb-central-fill', 'fill-opacity', opacity);
      map.setPaintProperty('spb-central-line', 'line-width', this.showDistrictPolygon() ? (this.zoneSelected() ? 3.5 : 2.5) : 0);
    }
    const arcSrc = map.getSource('spb-arcs-src') as GeoJSONSource | undefined;
    arcSrc?.setData(buildSpbArcsGeoJson(this.arcs(), this.activePinId()) as Parameters<GeoJSONSource['setData']>[0]);
  }

  private syncMarkers(): void {
    const map = this.map;
    if (!map) return;
    this.clearMarkers();

    if (this.showDistrictPolygon()) {
      const badge = document.createElement('button');
      badge.type = 'button';
      badge.className = `globe-ml-zone-badge${this.zoneSelected() ? ' is-selected' : ''}`;
      badge.textContent = `🏛️ ${SPB_CENTRAL_ZONE.name}`;
      badge.addEventListener('click', (e) => {
        e.stopPropagation();
        this.ngZone.run(() => this.selectZone.emit(SPB_CENTRAL_ZONE));
      });
      this.zoneMarker = new Marker({ element: badge, anchor: 'center' })
        .setLngLat([SPB_CENTRAL_ZONE.center.lon, SPB_CENTRAL_ZONE.center.lat])
        .addTo(map);
    }

    for (const lm of this.district().landmarks) {
      const pos = SPB_LANDMARK_COORDS[lm.id];
      if (!pos) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `globe-ml-landmark${this.activeLandmarkId() === lm.id ? ' is-active' : ''}`;
      btn.style.borderColor = lm.accentColor;
      btn.innerHTML = `<span>${lm.emoji}</span>${this.showLandmarkLabels() ? `<span class="globe-ml-landmark__lbl">${lm.title}</span>` : ''}`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.ngZone.run(() => this.selectLandmark.emit(lm));
      });
      btn.addEventListener('mouseenter', () => {
        const r = btn.getBoundingClientRect();
        this.ngZone.run(() => this.hoverLandmark.emit({ landmark: lm, x: r.left + r.width * 0.5, y: r.top }));
      });
      btn.addEventListener('mouseleave', () => this.ngZone.run(() => this.hoverLandmark.emit(null)));
      this.landmarkMarkers.set(
        lm.id,
        new Marker({ element: btn, anchor: 'center' }).setLngLat([pos.lon, pos.lat]).addTo(map),
      );
    }

    for (const pin of this.pins()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `globe-ml-pin${this.activePinId() === pin.id ? ' is-active' : ''}`;
      btn.style.borderColor = pin.color;
      btn.style.background = pin.accentBg;
      btn.textContent = pin.emoji;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.ngZone.run(() => this.selectPin.emit(pin));
      });
      btn.addEventListener('mouseenter', () => {
        const r = btn.getBoundingClientRect();
        this.ngZone.run(() => this.hoverPin.emit({ pin, x: r.left + r.width * 0.5, y: r.top }));
      });
      btn.addEventListener('mouseleave', () => this.ngZone.run(() => this.hoverPin.emit(null)));
      this.pinMarkers.set(
        pin.id,
        new Marker({ element: btn, anchor: 'bottom' }).setLngLat([pin.lon, pin.lat]).addTo(map),
      );
    }
  }

  private clearMarkers(): void {
    this.zoneMarker?.remove();
    this.zoneMarker = null;
    this.landmarkMarkers.forEach((m) => m.remove());
    this.landmarkMarkers.clear();
    this.pinMarkers.forEach((m) => m.remove());
    this.pinMarkers.clear();
  }

  private emitActivePinPos(): void {
    const map = this.map;
    const id = this.activePinId();
    if (!map || !id) {
      this.activePinPosition.emit(null);
      return;
    }
    const pin = this.pins().find((p) => p.id === id);
    if (!pin) {
      this.activePinPosition.emit(null);
      return;
    }
    const pt = map.project([pin.lon, pin.lat]);
    const container = this.mapHostRef().nativeElement;
    this.activePinPosition.emit({
      x: pt.x,
      y: pt.y - 20,
      baseX: pt.x,
      baseY: pt.y,
      stageWidth: container.clientWidth || window.innerWidth,
      stageHeight: container.clientHeight || window.innerHeight,
    });
  }

  private emitCameraGeo(): void {
    if (!this.map) return;
    const c = this.map.getCenter();
    this.ngZone.run(() =>
      this.cameraGeo.emit({
        lat: Math.round(c.lat * 100) / 100,
        lon: Math.round(c.lng * 100) / 100,
      }),
    );
  }
}
