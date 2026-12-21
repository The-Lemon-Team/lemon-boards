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
import { BoardNoteView, BoardView, NoteGeoLocation } from '@lemon/boards-sdk';
import { CartoonCountry, findCountryAt } from './globe-countries-data';
import {
  GlobeArcsMode,
  GlobePinItem,
  LAB_DEMO_PINS,
  buildGlobeArcs,
  noteToGlobePin,
} from './globe-notes.utils';
import { GlobeNoteDetailComponent } from './globe-note-detail.component';
import { GlobeSidebarComponent } from './globe-sidebar.component';
import { GLOBE_THEMES, GLOBE_THEME_LIST, GlobeThemeId } from './globe-themes';
import { GlobeViewportController } from './globe-viewport-controller';

export interface GlobeCreateNoteRequest {
  geo: NoteGeoLocation;
  clientX: number;
  clientY: number;
}

export interface GlobeAssignGeoRequest {
  note: BoardNoteView;
  geo: NoteGeoLocation | null;
}

interface HoverTooltip {
  pin: GlobePinItem;
  x: number;
  y: number;
}

interface CountryHoverTooltip {
  country: CartoonCountry;
  notesCount: number;
  x: number;
  y: number;
}

@Component({
  selector: 'app-board-globe-view',
  standalone: true,
  imports: [GlobeSidebarComponent, GlobeNoteDetailComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-globe-view.component.html',
  styleUrl: './board-globe-view.component.css',
})
export class BoardGlobeViewComponent implements AfterViewInit {
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('globeCanvas');
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private viewport: GlobeViewportController | null = null;
  private userPickedTheme = false;

  readonly board = input.required<BoardView>();
  readonly notes = input.required<BoardNoteView[]>();
  readonly isDarkBoard = input(false);
  readonly canPost = input(false);

  readonly createNoteAtGeo = output<GlobeCreateNoteRequest>();
  readonly assignNoteGeo = output<GlobeAssignGeoRequest>();
  readonly inspectNote = output<BoardNoteView>();
  readonly editNote = output<BoardNoteView>();

  readonly themes = GLOBE_THEME_LIST;
  readonly themeId = signal<GlobeThemeId>('cartoon');
  readonly autoRotate = signal(true);
  readonly showClouds = signal(true);
  readonly showGraticule = signal(true);
  readonly showCountries = signal(true);
  readonly arcsMode = signal<GlobeArcsMode>('links');
  readonly sidebarOpen = signal(true);
  readonly demoMode = signal(false);
  readonly dropCreateMode = signal(false);
  readonly assigningNote = signal<BoardNoteView | null>(null);
  readonly activePinId = signal<string | null>(null);
  readonly hoveredTooltip = signal<HoverTooltip | null>(null);
  readonly hoveredCountry = signal<CountryHoverTooltip | null>(null);
  readonly fps = signal(60);

  readonly activeTheme = computed(() => GLOBE_THEMES[this.themeId()]);
  readonly realPins = computed<GlobePinItem[]>(() =>
    this.notes()
      .map((n) => noteToGlobePin(n))
      .filter((p): p is GlobePinItem => p !== null),
  );
  readonly unplacedNotes = computed(() => this.notes().filter((n) => !n.geo));
  readonly visiblePins = computed<readonly GlobePinItem[]>(() =>
    this.demoMode() ? [...this.realPins(), ...LAB_DEMO_PINS] : this.realPins(),
  );
  readonly arcs = computed(() => buildGlobeArcs(this.visiblePins(), this.arcsMode()));
  readonly selectedPin = computed<GlobePinItem | null>(() => {
    const id = this.activePinId();
    return id ? (this.visiblePins().find((p) => p.id === id) ?? null) : null;
  });
  readonly countryCounts = computed(() => {
    const counts = new Map<string, number>();
    for (const pin of this.visiblePins()) {
      const c = findCountryAt(pin.lat, pin.lon, false);
      if (c) counts.set(c.id, (counts.get(c.id) ?? 0) + 1);
    }
    return counts;
  });
  readonly noteCountryIds = computed<ReadonlySet<string>>(() => new Set(this.countryCounts().keys()));
  readonly activeCountryId = computed<string | null>(() => {
    const pin = this.selectedPin();
    return pin ? (findCountryAt(pin.lat, pin.lon, false)?.id ?? null) : null;
  });
  readonly isPickMode = computed(() => this.dropCreateMode() || this.assigningNote() !== null);

  constructor() {
    effect(
      () => {
        if (!this.userPickedTheme) {
          this.themeId.set(this.isDarkBoard() ? 'night' : 'cartoon');
        }
      },
      { allowSignalWrites: true },
    );
    effect(
      () => {
        if (this.realPins().length === 0 && !this.demoMode() && this.activePinId() === null) {
          this.demoMode.set(true);
        }
      },
      { allowSignalWrites: true },
    );
  }

  ngAfterViewInit(): void {
    const controller = new GlobeViewportController(
      this.hostRef.nativeElement,
      this.canvasRef().nativeElement,
      {
        getSnapshot: () => ({
          theme: this.activeTheme(),
          showClouds: this.showClouds(),
          showGraticule: this.showGraticule(),
          showCountries: this.showCountries(),
          autoRotate: this.autoRotate(),
          sidebarOpen: this.sidebarOpen(),
          isPickMode: this.isPickMode(),
          pins: this.visiblePins(),
          arcs: this.arcs(),
          activePinId: this.activePinId(),
          activeCountryId: this.activeCountryId(),
          noteCountryIds: this.noteCountryIds(),
        }),
        onHoverPin: (tip) => this.ngZone.run(() => this.hoveredTooltip.set(tip)),
        onHoverCountry: (tip) =>
          this.ngZone.run(() =>
            this.hoveredCountry.set(
              tip
                ? {
                    country: tip.country,
                    notesCount: this.countryCounts().get(tip.country.id) ?? 0,
                    x: tip.x,
                    y: tip.y,
                  }
                : null,
            ),
          ),
        onSelectPin: (pin) => this.ngZone.run(() => this.selectPin(pin)),
        onPickGeo: (payload) => this.ngZone.run(() => this.commitGlobePick(payload)),
        onFps: (value) => this.ngZone.run(() => this.fps.set(value)),
      },
    );
    this.viewport = controller;
    this.ngZone.runOutsideAngular(() => controller.start());
    this.destroyRef.onDestroy(() => {
      controller.destroy();
      this.viewport = null;
    });
  }

  setTheme(id: GlobeThemeId): void {
    this.userPickedTheme = true;
    this.themeId.set(id);
  }

  cycleArcsMode(): void {
    const order: GlobeArcsMode[] = ['links', 'route', 'off'];
    this.arcsMode.set(order[(order.indexOf(this.arcsMode()) + 1) % order.length]);
  }

  toggleDropCreate(): void {
    this.assigningNote.set(null);
    this.dropCreateMode.update((v) => !v);
    this.viewport?.clearPickHover();
  }

  startAssigning(note: BoardNoteView): void {
    this.dropCreateMode.set(false);
    this.assigningNote.set(note);
    this.autoRotate.set(false);
  }

  cancelPickMode(): void {
    this.dropCreateMode.set(false);
    this.assigningNote.set(null);
    this.viewport?.clearPickHover();
  }

  selectPin(pin: GlobePinItem): void {
    this.activePinId.set(pin.id);
    this.viewport?.flyTo(pin.lat, pin.lon);
  }

  flyToNote(note: BoardNoteView): void {
    if (!note.geo) return;
    this.activePinId.set(note.id);
    this.viewport?.flyTo(note.geo.lat, note.geo.lon);
  }

  stepPin(delta: number): void {
    const list = this.visiblePins();
    if (!list.length) return;
    const idx = list.findIndex((p) => p.id === this.activePinId());
    this.selectPin(list[(idx + delta + list.length) % list.length]);
  }

  resetView(): void {
    this.activePinId.set(null);
    this.cancelPickMode();
    this.viewport?.resetCamera();
    this.autoRotate.set(true);
  }

  onClearGeo(note: BoardNoteView): void {
    this.activePinId.set(null);
    this.assignNoteGeo.emit({ note, geo: null });
  }

  private commitGlobePick(payload: { lat: number; lon: number; clientX: number; clientY: number }): void {
    const target = this.assigningNote();
    const detected = findCountryAt(payload.lat, payload.lon, false);
    const geo: NoteGeoLocation = {
      lat: payload.lat,
      lon: payload.lon,
      label: target?.geo?.label ?? detected?.name ?? `${payload.lat.toFixed(1)}°, ${payload.lon.toFixed(1)}°`,
      country: target?.geo?.country ?? detected?.name ?? null,
    };
    this.cancelPickMode();
    if (target) {
      this.assignNoteGeo.emit({ note: target, geo });
      this.activePinId.set(target.id);
      this.viewport?.flyTo(geo.lat, geo.lon);
    } else {
      this.createNoteAtGeo.emit({ geo, clientX: payload.clientX, clientY: payload.clientY });
    }
  }
}
