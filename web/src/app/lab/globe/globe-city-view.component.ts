import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { GlobeCityMaplibreComponent } from './globe-city-maplibre.component';
import { GlobeCityViewportController } from './globe-city-viewport';
import { DistrictLandmark, GlobeDistrictDef } from './globe-districts-data';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import { formatGeoCoords } from './globe-presets';
import { SPB_CENTRAL_ZONE, SPB_LANDMARK_COORDS, SpbZoneDef } from './globe-spb-data';
import { GlobeThemePalette } from './globe-themes';
import { GlobePinAnchorPos } from './globe-viewport-controller';

export type CityRenderEngine = 'canvas' | 'maplibre';

@Component({
  selector: 'app-globe-city-view',
  standalone: true,
  imports: [GlobeCityMaplibreComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './globe-city-view.component.html',
})
export class GlobeCityViewComponent {
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('cityCanvas');
  private readonly maplibreRef = viewChild(GlobeCityMaplibreComponent);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private viewport: GlobeCityViewportController | null = null;

  readonly district = input.required<GlobeDistrictDef>();
  readonly theme = input.required<GlobeThemePalette>();
  readonly engine = input<CityRenderEngine>('canvas');
  readonly pins = input<readonly GlobePinItem[]>([]);
  readonly arcs = input<readonly GlobeArcPair[]>([]);
  readonly activePinId = input<string | null>(null);
  readonly sidebarOpen = input(true);
  readonly isPickMode = input(false);
  readonly canPost = input(false);
  readonly showWaterways = input(true);
  readonly showDistrictPolygon = input(true);
  readonly showLandmarkLabels = input(false);

  readonly selectPin = output<GlobePinItem>();
  readonly pickGeo = output<{ lat: number; lon: number; clientX: number; clientY: number }>();
  readonly activePinPosition = output<GlobePinAnchorPos | null>();
  readonly cameraGeo = output<{ lat: number; lon: number }>();
  readonly fpsChange = output<number>();

  readonly activeLandmark = signal<DistrictLandmark | null>(null);
  readonly activeZone = signal<SpbZoneDef | null>(SPB_CENTRAL_ZONE);
  readonly hoveredPin = signal<{ pin: GlobePinItem; x: number; y: number } | null>(null);
  readonly hoveredLandmark = signal<{ landmark: DistrictLandmark; x: number; y: number } | null>(null);
  readonly hoveredZone = signal<{ zone: SpbZoneDef; x: number; y: number } | null>(null);

  readonly activeLandmarkCoords = computed(() => {
    const lm = this.activeLandmark();
    if (!lm) return '';
    const pos = SPB_LANDMARK_COORDS[lm.id] ?? this.district().center;
    return formatGeoCoords(pos);
  });

  readonly districtNoteCount = computed(() => {
    const zone = this.activeZone();
    if (!zone) return 0;
    return this.pins().length;
  });

  constructor() {
    effect((onCleanup) => {
      const mode = this.engine();
      const canvasEl = this.canvasRef()?.nativeElement;
      if (mode !== 'canvas' || !canvasEl) {
        this.viewport?.destroy();
        this.viewport = null;
        return;
      }
      const controller = new GlobeCityViewportController(this.hostRef.nativeElement, canvasEl, {
        getSnapshot: () => ({
          theme: this.theme(),
          district: this.district(),
          showWaterways: this.showWaterways(),
          showDistrictPolygon: this.showDistrictPolygon(),
          showLandmarkLabels: this.showLandmarkLabels(),
          sidebarOpen: this.sidebarOpen(),
          isPickMode: this.isPickMode(),
          pins: this.pins(),
          arcs: this.arcs(),
          activePinId: this.activePinId(),
          activeLandmarkId: this.activeLandmark()?.id ?? null,
          districtSelected: this.activeZone() !== null,
        }),
        onHoverPin: (tip) => this.ngZone.run(() => this.hoveredPin.set(tip)),
        onHoverLandmark: (tip) => this.ngZone.run(() => this.hoveredLandmark.set(tip)),
        onHoverZone: (tip) => this.ngZone.run(() => this.hoveredZone.set(tip)),
        onSelectPin: (pin) =>
          this.ngZone.run(() => {
            this.activeLandmark.set(null);
            this.selectPin.emit(pin);
          }),
        onSelectLandmark: (lm) => this.ngZone.run(() => this.handleSelectLandmark(lm)),
        onSelectZone: (zone) =>
          this.ngZone.run(() => {
            this.activeLandmark.set(null);
            this.activeZone.set(zone);
          }),
        onActivePinPosition: (pos) => this.activePinPosition.emit(pos),
        onPickGeo: (payload) => this.ngZone.run(() => this.pickGeo.emit(payload)),
        onCameraGeo: (geo) => this.ngZone.run(() => this.cameraGeo.emit(geo)),
        onFps: (fps) => this.ngZone.run(() => this.fpsChange.emit(fps)),
      });
      this.viewport = controller;
      controller.resetCamera(true);
      this.ngZone.runOutsideAngular(() => controller.start());
      onCleanup(() => {
        controller.destroy();
        if (this.viewport === controller) this.viewport = null;
      });
    });

    effect(() => {
      const id = this.activePinId();
      if (!id) return;
      const pin = this.pins().find((p) => p.id === id);
      if (pin) this.flyToLatLon(pin.lat, pin.lon);
    });

    this.destroyRef.onDestroy(() => {
      this.viewport?.destroy();
      this.viewport = null;
    });
  }

  handleSelectLandmark(lm: DistrictLandmark): void {
    this.activeZone.set(null);
    this.activeLandmark.set(lm);
    const pos = SPB_LANDMARK_COORDS[lm.id];
    if (pos) this.flyToLatLon(pos.lat, pos.lon);
  }

  handleSelectZone(zone: SpbZoneDef): void {
    this.activeLandmark.set(null);
    this.activeZone.set(zone);
    this.flyToLatLon(zone.center.lat, zone.center.lon);
  }

  resetCamera(): void {
    this.activeLandmark.set(null);
    this.activeZone.set(SPB_CENTRAL_ZONE);
    this.viewport?.resetCamera();
    this.maplibreRef()?.resetCamera();
  }

  clearPickHover(): void {
    this.viewport?.clearPickHover();
  }

  createNoteAtLandmark(lm: DistrictLandmark, event: MouseEvent): void {
    const pos = SPB_LANDMARK_COORDS[lm.id] ?? this.district().center;
    this.pickGeo.emit({
      lat: pos.lat,
      lon: pos.lon,
      clientX: event.clientX,
      clientY: event.clientY,
    });
  }

  private flyToLatLon(lat: number, lon: number): void {
    this.viewport?.flyToLatLon(lat, lon, 2.1);
    this.maplibreRef()?.flyToLatLon(lat, lon, 13.0);
  }
}
