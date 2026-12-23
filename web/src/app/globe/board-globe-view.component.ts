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
import { GlobeChronicleBarComponent } from './globe-chronicle-bar.component';
import { GlobeChronicleStore } from './globe-chronicle.store';
import { CartoonCountry, findCountryAt } from './globe-countries-data';
import { GlobeNoteDetailComponent } from './globe-note-detail.component';
import {
  GlobeArcsMode,
  GlobePinItem,
  buildChronicleMonths,
  buildGlobeArcs,
  noteToGlobePin,
  sortPinsChronologically,
} from './globe-notes.utils';
import { formatGeoCoords } from './globe-presets';
import { GlobeSidebarComponent } from './globe-sidebar.component';
import { GLOBE_THEMES, GLOBE_THEME_LIST, GlobeThemeId } from './globe-themes';
import { GlobeViewportController, positionPinPopupElement } from './globe-viewport-controller';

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
  imports: [GlobeSidebarComponent, GlobeNoteDetailComponent, GlobeChronicleBarComponent],
  providers: [GlobeChronicleStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-globe-view.component.html',
  styleUrl: './board-globe-view.component.css',
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class BoardGlobeViewComponent implements AfterViewInit {
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('globeCanvas');
  private readonly pinPopupRef = viewChild<ElementRef<HTMLElement>>('pinPopup');
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  readonly chronicle = inject(GlobeChronicleStore);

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
  readonly dropCreateMode = signal(false);
  readonly assigningNote = signal<BoardNoteView | null>(null);
  readonly activePinId = signal<string | null>(null);
  readonly hoveredTooltip = signal<HoverTooltip | null>(null);
  readonly hoveredCountry = signal<CountryHoverTooltip | null>(null);
  readonly cameraGeoLabel = signal('42.0°N, 37.6°E');

  readonly activeTheme = computed(() => GLOBE_THEMES[this.themeId()]);
  readonly placedPins = computed<GlobePinItem[]>(() =>
    sortPinsChronologically(
      this.notes()
        .map((n) => noteToGlobePin(n))
        .filter((p): p is GlobePinItem => p !== null),
    ),
  );
  readonly unplacedNotes = computed(() => this.notes().filter((n) => !n.geo));
  readonly chroniclePins = computed<readonly GlobePinItem[]>(() =>
    this.placedPins().filter((p) => Boolean(p.dateKey)),
  );
  readonly chronicleMonths = computed(() => buildChronicleMonths(this.chroniclePins()));
  readonly visiblePins = computed<readonly GlobePinItem[]>(() => {
    if (this.chronicle.open() && this.chronicle.progressive() && this.chroniclePins().length > 0) {
      const limit = Math.max(1, Math.min(this.chroniclePins().length, this.chronicle.index() + 1));
      return this.chroniclePins().slice(0, limit);
    }
    return this.placedPins();
  });
  readonly arcs = computed(() => buildGlobeArcs(this.visiblePins(), this.arcsMode(), this.activePinId()));
  readonly selectedPin = computed(() => {
    const id = this.activePinId();
    return id ? (this.placedPins().find((p) => p.id === id) ?? null) : null;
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
    this.chronicle.bind(() => this.chroniclePins(), (pin) => {
      this.activePinId.set(pin.id);
      this.viewport?.flyTo(pin.lat, pin.lon);
    });
    effect(() => {
      if (!this.userPickedTheme) this.themeId.set(this.isDarkBoard() ? 'realistic' : 'cartoon');
    }, { allowSignalWrites: true });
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
              tip ? { country: tip.country, notesCount: this.countryCounts().get(tip.country.id) ?? 0, x: tip.x, y: tip.y } : null,
            ),
          ),
        onSelectPin: (pin) => this.ngZone.run(() => this.selectPin(pin)),
        onClearSelection: () => this.ngZone.run(() => this.activePinId.set(null)),
        onActivePinPosition: (pos) => this.positionPopup(pos),
        onPickGeo: (payload) => this.ngZone.run(() => this.commitGlobePick(payload)),
        onCameraGeo: (geo) => this.ngZone.run(() => this.cameraGeoLabel.set(formatGeoCoords(geo))),
      },
    );
    this.viewport = controller;
    this.ngZone.runOutsideAngular(() => controller.start());
    const initial = this.selectedPin() ?? this.placedPins()[0] ?? null;
    if (initial) controller.flyTo(initial.lat, initial.lon);
    this.destroyRef.onDestroy(() => {
      controller.destroy();
      this.viewport = null;
    });
  }

  setTheme(id: GlobeThemeId): void {
    this.userPickedTheme = true;
    this.themeId.set(id);
  }

  positionPopup(pos: Parameters<typeof positionPinPopupElement>[2]): void {
    positionPinPopupElement(
      this.pinPopupRef()?.nativeElement,
      this.hostRef.nativeElement,
      pos,
      this.sidebarOpen(),
      this.chronicle.open() && this.chroniclePins().length >= 2,
    );
  }

  cycleArcsMode(): void {
    const order: GlobeArcsMode[] = ['links', 'route', 'off'];
    this.arcsMode.set(order[(order.indexOf(this.arcsMode()) + 1) % order.length]);
  }

  toggleChronicle(): void {
    if (this.chronicle.toggleOpen()) this.arcsMode.set('route');
  }

  toggleChroniclePlay(): void {
    if (this.chronicle.togglePlay()) this.autoRotate.set(false);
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
    this.chronicle.stop();
    this.activePinId.set(pin.id);
    this.chronicle.syncIndexById(pin.id);
    this.viewport?.flyTo(pin.lat, pin.lon);
  }

  flyToNote(note: BoardNoteView): void {
    if (!note.geo) return;
    this.activePinId.set(note.id);
    this.chronicle.syncIndexById(note.id);
    this.viewport?.flyTo(note.geo.lat, note.geo.lon);
  }

  stepPin(delta: number): void {
    if (this.chronicle.open() && this.chroniclePins().length > 0) {
      this.chronicle.step(delta);
      return;
    }
    const list = this.placedPins();
    if (!list.length) return;
    const idx = list.findIndex((p) => p.id === this.activePinId());
    this.selectPin(list[(idx + delta + list.length) % list.length]);
  }

  resetView(): void {
    this.chronicle.stop();
    this.activePinId.set(null);
    this.cancelPickMode();
    this.viewport?.resetCamera();
    this.autoRotate.set(true);
  }

  onEscape(): void {
    if (this.isPickMode()) {
      this.cancelPickMode();
    } else if (this.activePinId()) {
      this.activePinId.set(null);
    }
  }

  clearNoteGeo(note: BoardNoteView): void {
    if (this.activePinId() === note.id) this.activePinId.set(null);
    this.assignNoteGeo.emit({ note, geo: null });
  }

  commitGlobePick(payload: { lat: number; lon: number; clientX: number; clientY: number }): void {
    const target = this.assigningNote();
    const detected = findCountryAt(payload.lat, payload.lon, false);
    const prev = target?.geo ?? null;
    const sameCountry = Boolean(prev?.country && detected?.name && prev.country === detected.name);
    const prevWasCoords = Boolean(prev?.label && /^-?\d+(?:\.\d+)?°/.test(prev.label.trim()));
    const keepCustomLabel = Boolean(prev?.label && !prevWasCoords && prev.label !== prev.country && sameCountry);
    const geo: NoteGeoLocation = {
      lat: payload.lat,
      lon: payload.lon,
      label: keepCustomLabel
        ? prev!.label
        : (detected?.name ?? formatGeoCoords({ lat: payload.lat, lon: payload.lon })),
      country: detected?.name ?? null,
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
