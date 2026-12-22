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
import {
  ALEX_ARCHETYPES,
  ALEX_ZONES,
  VillageArchetypeDef,
  VillageLandmarkDef,
  VillageZoneDef,
} from './globe-alexeyevskaya-data';
import { CityRenderEngine } from './globe-city-view.component';
import { GlobeDistrictDef } from './globe-districts-data';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import { formatGeoCoords } from './globe-presets';
import { GlobeThemePalette } from './globe-themes';
import { GlobeVillageMaplibreComponent } from './globe-village-maplibre.component';
import { GlobeVillageViewportController } from './globe-village-viewport';
import {
  GlobeVillageWeatherService,
  WEATHER_PRESET_OPTIONS,
  WeatherConditionId,
} from './globe-village-weather.service';
import { GlobePinAnchorPos } from './globe-viewport-controller';

@Component({
  selector: 'app-globe-village-view',
  standalone: true,
  imports: [GlobeVillageMaplibreComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './globe-village-view.component.html',
})
export class GlobeVillageViewComponent {
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('villageCanvas');
  private readonly maplibreRef = viewChild(GlobeVillageMaplibreComponent);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  readonly weatherService = inject(GlobeVillageWeatherService);
  private viewport: GlobeVillageViewportController | null = null;
  private destroyed = false;

  readonly district = input.required<GlobeDistrictDef>();
  readonly theme = input.required<GlobeThemePalette>();
  readonly engine = input<CityRenderEngine>('canvas');
  readonly pins = input<readonly GlobePinItem[]>([]);
  readonly arcs = input<readonly GlobeArcPair[]>([]);
  readonly activePinId = input<string | null>(null);
  readonly sidebarOpen = input(true);
  readonly isPickMode = input(false);
  readonly canPost = input(false);
  readonly showZones = input(true);
  readonly showArchetypes = input(true);
  readonly showLandmarkLabels = input(false);

  readonly selectPin = output<GlobePinItem>();
  readonly pickGeo = output<{ lat: number; lon: number; clientX: number; clientY: number }>();
  readonly activePinPosition = output<GlobePinAnchorPos | null>();
  readonly cameraGeo = output<{ lat: number; lon: number }>();
  readonly fpsChange = output<number>();
  readonly switchEngine = output<CityRenderEngine>();

  readonly weatherPresets = WEATHER_PRESET_OPTIONS;
  readonly archetypes = ALEX_ARCHETYPES;
  readonly activeLandmark = signal<VillageLandmarkDef | null>(null);
  readonly activeZone = signal<VillageZoneDef | null>(ALEX_ZONES[0]);
  readonly activeArchetype = signal<VillageArchetypeDef | null>(null);
  readonly foresterSpotted = signal(false);
  readonly hoveredPin = signal<{ pin: GlobePinItem; x: number; y: number } | null>(null);
  readonly hoveredLandmark = signal<{ landmark: VillageLandmarkDef; x: number; y: number } | null>(null);
  readonly hoveredZone = signal<{ zone: VillageZoneDef; x: number; y: number } | null>(null);
  readonly hoveredArchetype = signal<{ archetype: VillageArchetypeDef; x: number; y: number } | null>(null);

  readonly weather = this.weatherService.activeWeather;
  readonly selectedWeatherPreset = computed<WeatherConditionId | 'live'>(
    () => this.weatherService.simulatedCondition() ?? 'live',
  );
  readonly activeLandmarkCoords = computed(() => {
    const lm = this.activeLandmark();
    return lm ? formatGeoCoords({ lat: lm.lat, lon: lm.lon }) : '';
  });

  constructor() {
    const stopPolling = this.weatherService.startPolling();

    effect((onCleanup) => {
      const mode = this.engine();
      this.hoveredPin.set(null);
      this.hoveredLandmark.set(null);
      this.hoveredZone.set(null);
      this.hoveredArchetype.set(null);
      const canvasEl = this.canvasRef()?.nativeElement;
      if (mode !== 'canvas' || !canvasEl) {
        this.viewport?.destroy();
        this.viewport = null;
        return;
      }
      const controller = new GlobeVillageViewportController(this.hostRef.nativeElement, canvasEl, {
        getSnapshot: () => ({
          theme: this.theme(),
          weather: this.weather(),
          showZones: this.showZones(),
          showArchetypes: this.showArchetypes(),
          showLandmarkLabels: this.showLandmarkLabels(),
          sidebarOpen: this.sidebarOpen(),
          isPickMode: this.isPickMode(),
          pins: this.pins(),
          arcs: this.arcs(),
          activePinId: this.activePinId(),
          activeLandmarkId: this.activeLandmark()?.id ?? null,
          activeZoneId: this.activeZone()?.id ?? null,
          activeArchetypeId: this.activeArchetype()?.id ?? null,
        }),
        onHoverPin: (tip) => this.ngZone.run(() => this.hoveredPin.set(tip)),
        onHoverLandmark: (tip) => this.ngZone.run(() => this.hoveredLandmark.set(tip)),
        onHoverZone: (tip) => this.ngZone.run(() => this.hoveredZone.set(tip)),
        onHoverArchetype: (tip) => this.ngZone.run(() => this.hoveredArchetype.set(tip)),
        onForesterState: (revealed) => this.ngZone.run(() => this.foresterSpotted.set(revealed)),
        onSelectPin: (pin) =>
          this.ngZone.run(() => {
            this.clearSelectionCards();
            this.selectPin.emit(pin);
          }),
        onSelectLandmark: (lm) => this.ngZone.run(() => this.handleSelectLandmark(lm)),
        onSelectZone: (zone) => this.ngZone.run(() => this.handleSelectZone(zone)),
        onSelectArchetype: (arch) => this.ngZone.run(() => this.handleSelectArchetype(arch)),
        onActivePinPosition: (pos) => {
          if (!this.destroyed) this.activePinPosition.emit(pos);
        },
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
    }, { allowSignalWrites: true });

    effect(() => {
      const id = this.activePinId();
      if (!id) return;
      const pin = this.pins().find((p) => p.id === id);
      if (pin) this.flyToLatLon(pin.lat, pin.lon);
    });

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      stopPolling();
      this.viewport?.destroy();
      this.viewport = null;
    });
  }

  selectWeatherPreset(id: WeatherConditionId | 'live'): void {
    this.weatherService.setWeatherPreset(id);
  }

  refreshLiveWeather(): void {
    this.weatherService.setWeatherPreset('live');
    void this.weatherService.refresh(true);
  }

  handleSelectLandmark(lm: VillageLandmarkDef): void {
    this.activeZone.set(null);
    this.activeArchetype.set(null);
    this.activeLandmark.set(lm);
    this.flyToLatLon(lm.lat, lm.lon, 2.8);
  }

  handleSelectZone(zone: VillageZoneDef): void {
    this.activeLandmark.set(null);
    this.activeArchetype.set(null);
    this.activeZone.set(zone);
    this.flyToLatLon(zone.center.lat, zone.center.lon, 2.0);
  }

  handleSelectArchetype(arch: VillageArchetypeDef): void {
    this.activeLandmark.set(null);
    this.activeZone.set(null);
    this.activeArchetype.set(arch);
    this.flyToLatLon(arch.lat, arch.lon, 2.5);
  }

  clearSelectionCards(): void {
    this.activeLandmark.set(null);
    this.activeZone.set(null);
    this.activeArchetype.set(null);
  }

  resetCamera(): void {
    this.clearSelectionCards();
    this.activeZone.set(ALEX_ZONES[0]);
    this.viewport?.resetCamera();
    this.maplibreRef()?.resetCamera();
  }

  clearPickHover(): void {
    this.viewport?.clearPickHover();
  }

  createNoteAtLandmark(lm: VillageLandmarkDef, event: MouseEvent): void {
    this.pickGeo.emit({ lat: lm.lat, lon: lm.lon, clientX: event.clientX, clientY: event.clientY });
  }

  createNoteAtArchetype(arch: VillageArchetypeDef, event: MouseEvent): void {
    this.pickGeo.emit({ lat: arch.lat, lon: arch.lon, clientX: event.clientX, clientY: event.clientY });
  }

  private flyToLatLon(lat: number, lon: number, canvasZoom = 2.4): void {
    this.viewport?.flyToLatLon(lat, lon, canvasZoom);
    this.maplibreRef()?.flyToLatLon(lat, lon, 15.0);
  }
}
