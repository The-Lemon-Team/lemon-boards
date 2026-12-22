import {
  AfterViewInit,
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
  DistrictLandmark,
  GlobeDistrictDef,
  districtUVToGeo,
} from './globe-districts-data';
import { GlobeDistrictViewportController } from './globe-district-viewport';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import { formatGeoCoords } from './globe-presets';
import { GlobeThemePalette } from './globe-themes';
import { GlobePinAnchorPos } from './globe-viewport-controller';

@Component({
  selector: 'app-globe-district-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './globe-district-view.component.html',
})
export class GlobeDistrictViewComponent implements AfterViewInit {
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('districtCanvas');
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private viewport: GlobeDistrictViewportController | null = null;

  readonly district = input.required<GlobeDistrictDef>();
  readonly theme = input.required<GlobeThemePalette>();
  readonly boardTitle = input('Lemon Boards');
  readonly pins = input<readonly GlobePinItem[]>([]);
  readonly arcs = input<readonly GlobeArcPair[]>([]);
  readonly activePinId = input<string | null>(null);
  readonly sidebarOpen = input(true);
  readonly isPickMode = input(false);
  readonly canPost = input(false);
  readonly showSubwayCutaway = input(true);
  readonly showTraffic = input(true);
  readonly showLandmarkLabels = input(false);

  readonly selectPin = output<GlobePinItem>();
  readonly pickGeo = output<{ lat: number; lon: number; clientX: number; clientY: number }>();
  readonly activePinPosition = output<GlobePinAnchorPos | null>();
  readonly fpsChange = output<number>();

  readonly activeLandmark = signal<DistrictLandmark | null>(null);
  readonly hoveredPin = signal<{ pin: GlobePinItem; x: number; y: number } | null>(null);
  readonly hoveredLandmark = signal<{ landmark: DistrictLandmark; x: number; y: number } | null>(null);

  readonly activeLandmarkCoords = computed(() => {
    const lm = this.activeLandmark();
    if (!lm) return '';
    return formatGeoCoords(districtUVToGeo(lm.u, lm.v, this.district()));
  });

  constructor() {
    effect(() => {
      const id = this.activePinId();
      if (!id) return;
      const pin = this.pins().find((p) => p.id === id);
      if (pin) {
        this.viewport?.flyToLatLon(pin.lat, pin.lon);
      }
    });
  }

  ngAfterViewInit(): void {
    const controller = new GlobeDistrictViewportController(
      this.hostRef.nativeElement,
      this.canvasRef().nativeElement,
      {
        getSnapshot: () => ({
          theme: this.theme(),
          district: this.district(),
          boardTitle: this.boardTitle(),
          showSubwayCutaway: this.showSubwayCutaway(),
          showTraffic: this.showTraffic(),
          showLandmarkLabels: this.showLandmarkLabels(),
          sidebarOpen: this.sidebarOpen(),
          isPickMode: this.isPickMode(),
          pins: this.pins(),
          arcs: this.arcs(),
          activePinId: this.activePinId(),
          activeLandmarkId: this.activeLandmark()?.id ?? null,
        }),
        onHoverPin: (tip) => this.ngZone.run(() => this.hoveredPin.set(tip)),
        onHoverLandmark: (tip) => this.ngZone.run(() => this.hoveredLandmark.set(tip)),
        onSelectPin: (pin) =>
          this.ngZone.run(() => {
            this.activeLandmark.set(null);
            this.selectPin.emit(pin);
          }),
        onSelectLandmark: (lm) =>
          this.ngZone.run(() => {
            this.activeLandmark.set(lm);
            this.viewport?.flyToUV(lm.u, lm.v);
          }),
        onActivePinPosition: (pos) => this.activePinPosition.emit(pos),
        onPickGeo: (payload) => this.ngZone.run(() => this.pickGeo.emit(payload)),
        onFps: (fps) => this.ngZone.run(() => this.fpsChange.emit(fps)),
      },
    );
    this.viewport = controller;
    controller.resetCamera(true);
    this.ngZone.runOutsideAngular(() => controller.start());
    this.destroyRef.onDestroy(() => {
      controller.destroy();
      this.viewport = null;
    });
  }

  resetCamera(): void {
    this.activeLandmark.set(null);
    this.viewport?.resetCamera();
  }

  clearPickHover(): void {
    this.viewport?.clearPickHover();
  }

  createNoteAtLandmark(lm: DistrictLandmark, event: MouseEvent): void {
    const geo = districtUVToGeo(lm.u, lm.v, this.district());
    this.pickGeo.emit({
      lat: geo.lat,
      lon: geo.lon,
      clientX: event.clientX,
      clientY: event.clientY,
    });
  }
}
