import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  BOARD_CANVAS_SIZE_PRESETS,
  BoardCrossRefView,
  BoardDesktopConfig,
  BoardDesktopWidget,
  BoardDesktopWidgetKind,
  BoardNoteView,
  BoardSatellite,
  BoardSatelliteKind,
  BoardStyleConfig,
  BoardView,
  CelestialOrbState,
  SimpleBoardPlacement,
  SimpleBoardTab,
  UpdateBoardAttachmentInput,
  clampNotePosition,
  normalizeDesktopConfig,
} from '@lemon/boards-sdk';
import { BoardDragDirective, SmartSnapResolver } from '../core/board-drag.directive';
import { findDropStackWidgetAt, findStackDropIdAtPoint, resolveSlotNearWidget } from '../core/board-columns.utils';
import {
  CanvasViewportState,
  SmartGuideItem,
  SmartGuideLine,
  computeSmartGuides,
  resolveWidgetSlotInViewport,
} from '../core/board-guides.utils';
import { BoardStagePanController, CanvasToolMode } from '../core/board-stage-pan';
import { boardStyleVars } from '../core/board-style.utils';
import { CanvasGuidesPrefsService } from '../core/canvas-guides-prefs.service';
import { ToastService } from '../core/toast.service';
import { HorizontalDayTimeSnapshot } from '../core/horizontal-daytime.service';
import { BoardSceneryComponent } from '../shared/board-scenery.component';
import { BoardCanvasNavigatorComponent } from './board-canvas-navigator.component';
import { BoardCelestialOrbComponent } from './board-celestial-orb.component';
import {
  BoardDesktopWidgetComponent,
  StackCreateNoteRequest,
  StackFolderOpenRequest,
  StackNoteDropOutEvent,
} from './board-desktop-widget.component';
import { BoardAttachmentUploadEvent } from './board-files-widget.component';
import { BoardGuidesMenuComponent } from './board-guides-menu.component';
import { BoardGuidesOverlayComponent } from './board-guides-overlay.component';
import { TimelineInspectRequest } from './board-horizontal-timeline.component';
import { BoardNoteCardComponent } from './board-note-card.component';
import { CollectionPullPromptRequest } from './collection-pull-prompt-modal.component';
import { BoardSatellitesLayerComponent } from '../satellites/board-satellites-layer.component';
import { BoardSatellitesMenuComponent } from '../satellites/board-satellites-menu.component';
import { toggleCanvasSatelliteKind } from '../satellites/satellite-canvas.utils';

const DESKTOP_CLEARANCE_X = 270;
const DESKTOP_CLEARANCE_Y = 190;

@Component({
  selector: 'app-board-desktop-view',
  standalone: true,
  imports: [
    BoardSceneryComponent,
    BoardCelestialOrbComponent,
    BoardDragDirective,
    BoardNoteCardComponent,
    BoardDesktopWidgetComponent,
    BoardGuidesOverlayComponent,
    BoardCanvasNavigatorComponent,
    BoardGuidesMenuComponent,
    BoardSatellitesLayerComponent,
    BoardSatellitesMenuComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-desktop-view.component.html',
  host: {
    '(document:click)': 'widgetsMenuOpen.set(false); sizeMenuOpen.set(false); guidesMenuOpen.set(false); satellitesMenuOpen.set(false)',
    '(document:keydown.escape)': 'widgetsMenuOpen.set(false); sizeMenuOpen.set(false); guidesMenuOpen.set(false); satellitesMenuOpen.set(false)',
  },
})
export class BoardDesktopViewComponent implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private readonly toast = inject(ToastService);
  readonly guidesPrefs = inject(CanvasGuidesPrefsService);
  private readonly stageRef = viewChild<ElementRef<HTMLElement>>('desktopStage');
  private readonly scaleRef = viewChild<ElementRef<HTMLElement>>('desktopScale');
  private readonly surfaceRef = viewChild<ElementRef<HTMLElement>>('desktopSurface');
  private readonly navigatorRef = viewChild(BoardCanvasNavigatorComponent);

  readonly board = input.required<BoardView>();
  readonly boardStyle = input<BoardStyleConfig | null>(null);
  readonly nightFactor = input(0);
  readonly celestialOrb = input<CelestialOrbState | null>(null);
  readonly dayTime = input<HorizontalDayTimeSnapshot | null>(null);
  readonly showRays = input(true);
  readonly notes = input.required<BoardNoteView[]>();
  readonly allNotes = input<BoardNoteView[]>([]);
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly activeCollectionFilterId = input<string | null>(null);
  readonly isOwnBoard = input(true);
  readonly liveNewNoteIds = input<string[]>([]);
  readonly livePollingEnabled = input(true);
  readonly focusedNoteId = input<string | null>(null);
  readonly recentNoteId = input<string | null>(null);
  readonly canManage = input(false);
  readonly canPost = input(true);
  readonly canPin = input(true);
  readonly busy = input(false);
  readonly canUndoDelete = input(false);

  readonly desktopConfigChange = output<Partial<BoardDesktopConfig>>();
  readonly satellitesChange = output<BoardSatellite[]>();
  readonly boardSizeChange = output<{ width: number; height: number }>();
  readonly createNoteInStack = output<StackCreateNoteRequest>();
  readonly addNoteAtCenter = output<void>();
  readonly undoDelete = output<void>();
  readonly uploadBoardFiles = output<BoardAttachmentUploadEvent>();
  readonly updateBoardAttachment = output<{ id: string; patch: UpdateBoardAttachmentInput }>();
  readonly removeBoardAttachment = output<string>();
  readonly noteMoved = output<{ note: BoardNoteView; x: number; y: number }>();
  readonly notesArranged = output<Array<{ note: BoardNoteView; x: number; y: number }>>();
  readonly noteActivated = output<string>();
  readonly noteInspect = output<BoardNoteView>();
  readonly noteReply = output<BoardNoteView>();
  readonly noteEdit = output<BoardNoteView>();
  readonly noteDelete = output<BoardNoteView>();
  readonly notePin = output<BoardNoteView>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
  readonly simpleBoardPinAtPoint = output<{ simpleBoardId: string; note: BoardNoteView; x: number; y: number }>();
  readonly simpleBoardNotesReset = output<{
    simpleBoardId: string;
    pinnedNoteIds: string[];
    placements?: Record<string, SimpleBoardPlacement>;
  }>();
  readonly linkNoteToCollection = output<{
    note: BoardNoteView;
    collectionId: string;
    removeFromCollectionId?: string | null;
    pos?: { x: number; y: number };
  }>();
  readonly requestCollectionPullPrompt = output<CollectionPullPromptRequest>();
  readonly noteFavorite = output<BoardNoteView>();
  readonly crossRefClick = output<BoardCrossRefView>();
  readonly tagClick = output<string>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();
  readonly openModal = output<TimelineInspectRequest>();
  readonly openFolderModal = output<StackFolderOpenRequest>();
  readonly acknowledgeNotes = output<string[]>();
  readonly toggleLivePolling = output<void>();

  readonly effectiveStyle = computed(() => this.boardStyle() ?? this.board().style);
  readonly styleVars = computed(() => boardStyleVars(this.effectiveStyle()));
  readonly boardWidth = computed(() => this.board().width);
  readonly boardHeight = computed(() => this.board().height);
  readonly pattern = computed(() => this.effectiveStyle().pattern);
  readonly config = computed(() =>
    normalizeDesktopConfig(this.board().desktopConfig, this.boardWidth(), this.boardHeight()),
  );
  readonly filterPresets = computed(() => this.board().filterPresets ?? []);
  readonly weatherLocation = computed(() => this.board().timelineAppearance?.weatherLocation ?? null);
  readonly hideNotes = computed(() => this.config().hideNotes);
  readonly widgets = computed(() => this.config().widgets);
  readonly visibleWidgets = computed(() => this.widgets().filter((w) => w.kind !== 'WEATHER_SATELLITE'));
  readonly satellites = computed(() => this.board().satellites ?? []);
  readonly dropTargetWidgetId = signal<string | null>(null);
  readonly activeWidgetId = signal<string | null>(null);
  readonly zoom = signal(1);
  readonly zoomPercent = computed(() => Math.round(this.zoom() * 100));
  readonly toolMode = signal<CanvasToolMode>('select');
  readonly widgetsMenuOpen = signal(false);
  readonly sizeMenuOpen = signal(false);
  readonly guidesMenuOpen = signal(false);
  readonly satellitesMenuOpen = signal(false);
  readonly isPanning = signal(false);
  readonly isDraggingItem = signal(false);
  readonly smartGuides = signal<SmartGuideLine[]>([]);
  readonly viewportState = signal<CanvasViewportState>({
    panX: 0,
    panY: 0,
    zoom: 1,
    viewportWidth: 0,
    viewportHeight: 0,
    boardWidth: 1920,
    boardHeight: 1080,
    isPanning: false,
  });
  readonly canvasSizePresets = BOARD_CANVAS_SIZE_PRESETS;

  readonly hasAllNotesStack = computed(() => this.widgets().some((w) => w.kind === 'ALL_NOTES_STACK'));
  readonly hasMediaGallery = computed(() => this.widgets().some((w) => w.kind === 'MEDIA_GALLERY'));
  readonly hasFilesWidget = computed(() => this.widgets().some((w) => w.kind === 'FILES_BOARD'));
  readonly hasTrashWidget = computed(() => this.widgets().some((w) => w.kind === 'TRASH'));
  readonly manualStackedNoteIds = computed(() => {
    const out = new Set<string>();
    for (const w of this.widgets()) {
      if (w.kind === 'MANUAL_STACK' && w.noteIds?.length) {
        for (const id of w.noteIds) out.add(id);
      }
    }
    return Array.from(out);
  });

  readonly activeCollection = computed<SimpleBoardTab | null>(() => {
    const id = this.activeCollectionFilterId();
    if (!id) return null;
    return this.simpleBoards().find((tab) => tab.id === id) ?? null;
  });

  readonly effectivePinnedNoteIds = computed(() =>
    this.activeCollection()?.pinnedNoteIds ?? this.config().pinnedNoteIds,
  );

  readonly visibleDesktopNotes = computed(() => {
    const visible = this.notes();
    if (this.activeCollection()) return visible;
    if (!this.hideNotes()) return visible;
    const pinnedSet = new Set(this.config().pinnedNoteIds);
    return visible.filter((note) => pinnedSet.has(note.id));
  });

  readonly guidesActive = computed(
    () => this.isPanning() || this.isDraggingItem() || this.zoom() < 0.82,
  );

  readonly canvasGuideItems = computed<SmartGuideItem[]>(() => {
    const widgetItems: SmartGuideItem[] = this.widgets().map((w) => ({
      id: w.id,
      x: w.x,
      y: w.y,
      width: w.width,
      height: w.height ?? 300,
      kind: 'widget',
    }));
    const noteItems: SmartGuideItem[] = this.visibleDesktopNotes().map((n) => ({
      id: n.id,
      x: n.x,
      y: n.y,
      width: n.width || 248,
      height: 170,
      kind: 'note',
      accent: n.actorAccent ?? null,
    }));
    return [...widgetItems, ...noteItems];
  });

  readonly resolveSmartSnap: SmartSnapResolver = (candidate) => {
    if (!this.guidesPrefs.smartGuides()) {
      return { x: candidate.x, y: candidate.y, guides: [] };
    }
    return computeSmartGuides({
      ...candidate,
      boardWidth: this.boardWidth(),
      boardHeight: this.boardHeight(),
      others: this.canvasGuideItems(),
    });
  };

  private readonly pan = new BoardStagePanController(this.ngZone, {
    getBoardSize: () => ({ width: this.boardWidth(), height: this.boardHeight() }),
    onZoomChange: (next) => this.zoom.set(next),
    onToolModeChange: (mode) => this.toolMode.set(mode),
    onPanningChange: (panning) => this.isPanning.set(panning),
    onViewportChange: (vp) => {
      const nav = this.navigatorRef();
      if (nav) {
        nav.syncViewport(vp);
      } else {
        this.viewportState.set(vp);
      }
    },
  });

  constructor() {
    effect(() => {
      this.boardWidth();
      this.boardHeight();
      queueMicrotask(() => this.pan.clampAndApply());
    });
  }

  ngAfterViewInit(): void {
    const stage = this.stageRef()?.nativeElement;
    const scale = this.scaleRef()?.nativeElement;
    const surface = this.surfaceRef()?.nativeElement;
    if (stage && scale && surface) {
      this.pan.attach(this.host.nativeElement, stage, scale, surface);
    }
  }

  ngOnDestroy(): void {
    this.pan.detach();
  }

  zoomIn(): void {
    this.pan.stepZoom(0.15);
  }

  zoomOut(): void {
    this.pan.stepZoom(-0.15);
  }

  zoomReset(): void {
    this.pan.resetView();
  }

  fitView(): void {
    this.pan.fitToViewport();
  }

  centerCanvas(): void {
    this.pan.centerCanvas();
  }

  panToBoardPoint(point: { x: number; y: number }): void {
    this.pan.panToBoardPoint(point.x, point.y, true);
  }

  setToolMode(mode: CanvasToolMode): void {
    this.toolMode.set(mode);
    this.pan.setToolMode(mode);
  }

  toggleWidgetsMenu(event: MouseEvent): void { event.stopPropagation(); this.sizeMenuOpen.set(false); this.guidesMenuOpen.set(false); this.satellitesMenuOpen.set(false); this.widgetsMenuOpen.update((v) => !v); }
  toggleSizeMenu(event: MouseEvent): void { event.stopPropagation(); this.widgetsMenuOpen.set(false); this.guidesMenuOpen.set(false); this.satellitesMenuOpen.set(false); this.sizeMenuOpen.update((v) => !v); }
  onGuidesMenuOpenChange(open: boolean): void { this.guidesMenuOpen.set(open); if (open) { this.widgetsMenuOpen.set(false); this.sizeMenuOpen.set(false); this.satellitesMenuOpen.set(false); } }
  onSatellitesMenuOpenChange(open: boolean): void { this.satellitesMenuOpen.set(open); if (open) { this.widgetsMenuOpen.set(false); this.sizeMenuOpen.set(false); this.guidesMenuOpen.set(false); } }
  toggleSatelliteKind(kind: BoardSatelliteKind): void {
    const { next, added } = toggleCanvasSatelliteKind({ satellites: this.satellites(), kind, viewport: this.pan.getViewportState(), boardWidth: this.boardWidth(), boardHeight: this.boardHeight(), weatherLocation: this.weatherLocation() });
    this.satellitesChange.emit(next);
    if (added) this.toast.success(`Спутник «${added.title}» запущен на орбиту`);
  }
  focusSatellite(sat: BoardSatellite): void { this.panToBoardPoint({ x: sat.anchorX, y: sat.anchorY }); }

  pickBoardSize(width: number, height: number): void {
    this.sizeMenuOpen.set(false);
    if (width === this.boardWidth() && height === this.boardHeight()) return;
    this.boardSizeChange.emit({ width, height });
  }

  onWidgetCreateNote(req: StackCreateNoteRequest): void {
    this.createNoteInStack.emit({ ...req, source: 'desktop' });
  }

  toggleHideNotes(): void {
    this.desktopConfigChange.emit({ hideNotes: !this.hideNotes() });
  }

  stashAllNotesToStack(): void {
    const activeCol = this.activeCollection();
    if (activeCol) {
      this.simpleBoardNotesReset.emit({
        simpleBoardId: activeCol.id,
        pinnedNoteIds: [],
        placements: {},
      });
      this.toast.success(`Карточки коллекции «${activeCol.title}» убраны в стопку`);
      return;
    }
    const existing = this.widgets();
    const hasStack = existing.some((w) => w.kind === 'ALL_NOTES_STACK');
    if (!hasStack) {
      const stack = this.buildWidget('ALL_NOTES_STACK', existing);
      this.desktopConfigChange.emit({
        hideNotes: true,
        pinnedNoteIds: [],
        widgets: [...existing, stack],
      });
    } else {
      this.desktopConfigChange.emit({ hideNotes: true, pinnedNoteIds: [] });
    }
    this.toast.success('Все карточки убраны в стопку');
  }

  spreadDesktopNotes(): void {
    const visible = this.visibleDesktopNotes();
    if (visible.length <= 1) return;
    const placed: Array<{ x: number; y: number }> = [];
    const moves: Array<{ note: BoardNoteView; x: number; y: number }> = [];
    for (const note of visible) {
      const slot = this.findFreeSlot(placed, this.widgets(), note.x, note.y, note.width);
      placed.push(slot);
      if (Math.abs(note.x - slot.x) > 4 || Math.abs(note.y - slot.y) > 4) {
        moves.push({ note, x: slot.x, y: slot.y });
      }
    }
    if (moves.length) {
      this.notesArranged.emit(moves);
    }
  }

  addWidget(kind: BoardDesktopWidgetKind): void {
    const existing = this.widgets();
    if (
      kind !== 'FILTER_STACK' &&
      kind !== 'MANUAL_STACK' &&
      kind !== 'COLLECTION_STACK' &&
      existing.some((w) => w.kind === kind)
    ) {
      const current = existing.find((w) => w.kind === kind);
      if (current) this.activeWidgetId.set(current.id);
      this.toast.success('Этот виджет уже открыт на рабочем столе');
      return;
    }
    const next = this.buildWidget(kind, existing);
    this.activeWidgetId.set(next.id);
    this.desktopConfigChange.emit({ widgets: [...existing, next] });
  }

  private buildWidget(
    kind: BoardDesktopWidgetKind,
    existing: readonly BoardDesktopWidget[],
  ): BoardDesktopWidget {
    const width =
      kind === 'TRASH'
        ? 260
        : kind === 'WEATHER_SATELLITE'
          ? 280
          : kind === 'FILES_BOARD'
            ? 350
            : kind === 'QUEST_CHECKLIST'
              ? 420
              : kind === 'QUEST_ROUTINE' || kind === 'QUEST_HABIT_TREND'
                ? 360
                : 320;
    const estHeight = kind === 'TRASH' ? 210 : kind === 'WEATHER_SATELLITE' ? 220 : kind === 'FILES_BOARD' ? 340 : 320;
    const pos = resolveWidgetSlotInViewport({
      viewport: this.pan.getViewportState(),
      existing,
      widgetWidth: width,
      widgetHeight: estHeight,
    });
    const usedColIds = new Set(
      existing.filter((w) => w.kind === 'COLLECTION_STACK' && w.collectionId).map((w) => w.collectionId!),
    );
    const defaultCol =
      this.activeCollection() ??
      this.simpleBoards().find((c) => !usedColIds.has(c.id)) ??
      this.simpleBoards()[0] ??
      null;
    const widgetTitles: Record<BoardDesktopWidgetKind, string> = {
      ALL_NOTES_STACK: 'Общая стопка',
      COLLECTION_STACK: defaultCol ? `${defaultCol.icon} ${defaultCol.title}` : 'Стопка коллекции',
      FILTER_STACK: 'Стек по фильтру',
      MANUAL_STACK: `Простая стопка ${existing.filter((w) => w.kind === 'MANUAL_STACK').length + 1}`,
      TOP_LIKED_STACK: 'Топ по лайкам',
      MEDIA_GALLERY: 'Галерея медиа',
      WEATHER_SATELLITE: 'Спутник погоды',
      FILES_BOARD: 'Файлы доски',
      TRASH: 'Корзина',
      QUEST_ROUTINE: 'Рутинные задачи',
      QUEST_CHECKLIST: 'Живой чеклист',
      QUEST_HABIT_TREND: 'Трекер привычек',
    };
    const title = widgetTitles[kind];
    return {
      id: `widget-${Date.now().toString(36)}`,
      kind,
      title,
      x: pos.x,
      y: pos.y,
      width,
      height: null,
      presetId: kind === 'FILTER_STACK' ? this.filterPresets()[0]?.id ?? null : null,
      collectionId: kind === 'COLLECTION_STACK' ? (defaultCol?.id ?? null) : null,
      criteria: null,
      ...(kind === 'MANUAL_STACK' ? { noteIds: [] } : {}),
      location: this.weatherLocation(),
    };
  }

  moveWidget(widget: BoardDesktopWidget, pos: { x: number; y: number }): void {
    this.activeWidgetId.set(widget.id);
    const next = this.widgets().map((w) => (w.id === widget.id ? { ...w, x: pos.x, y: pos.y } : w));
    this.desktopConfigChange.emit({ widgets: next });
  }

  updateWidget(patch: Partial<BoardDesktopWidget> & { id: string }): void {
    this.activeWidgetId.set(patch.id);
    const next = this.widgets().map((w) => (w.id === patch.id ? { ...w, ...patch } : w));
    this.desktopConfigChange.emit({ widgets: next });
  }

  removeWidget(widgetId: string): void {
    const next = this.widgets().filter((w) => w.id !== widgetId);
    this.desktopConfigChange.emit({ widgets: next });
  }

  toggleNoteOnDesktop(note: BoardNoteView, sourceWidget?: BoardDesktopWidget): void {
    const activeCol = this.activeCollection();
    const current = this.effectivePinnedNoteIds();
    const exists = current.includes(note.id);
    const slot = !exists
      ? resolveSlotNearWidget({
          widget: sourceWidget ?? this.widgets().find((w) => w.kind === 'ALL_NOTES_STACK') ?? null,
          occupied: this.visibleDesktopNotes().filter((n) => n.id !== note.id),
          widgets: this.widgets(),
          boardWidth: this.boardWidth(),
          boardHeight: this.boardHeight(),
          noteWidth: note.width || 248,
        })
      : null;

    if (!exists && this.maybePromptCollectionPull(note, sourceWidget ?? null, slot)) {
      return;
    }

    if (activeCol) {
      if (exists) {
        this.toggleSimpleBoardPin.emit({ note, simpleBoardId: activeCol.id });
        return;
      }
      if (slot) {
        this.noteMoved.emit({ note, x: slot.x, y: slot.y });
        this.simpleBoardPinAtPoint.emit({ simpleBoardId: activeCol.id, note, x: slot.x, y: slot.y });
      }
      return;
    }

    const next = exists ? current.filter((id) => id !== note.id) : [...current, note.id];
    if (!exists && slot) {
      this.noteMoved.emit({ note, x: slot.x, y: slot.y });
    }
    this.desktopConfigChange.emit({ pinnedNoteIds: next });
  }

  unfoldNotesFromStack(notes: BoardNoteView[], sourceWidget: BoardDesktopWidget): void {
    if (!notes.length) return;
    const occupied = this.visibleDesktopNotes().map((n) => ({ x: n.x, y: n.y }));
    const activeCol = this.activeCollection();
    const nextPinned = [...this.effectivePinnedNoteIds()];
    for (const note of notes) {
      const slot = resolveSlotNearWidget({
        widget: sourceWidget,
        occupied,
        widgets: this.widgets(),
        boardWidth: this.boardWidth(),
        boardHeight: this.boardHeight(),
        noteWidth: note.width || 248,
      });
      occupied.push(slot);
      this.noteMoved.emit({ note, x: slot.x, y: slot.y });
      if (activeCol) {
        this.simpleBoardPinAtPoint.emit({ simpleBoardId: activeCol.id, note, x: slot.x, y: slot.y });
      } else if (!nextPinned.includes(note.id)) {
        nextPinned.push(note.id);
      }
    }
    if (!activeCol) {
      this.desktopConfigChange.emit({ pinnedNoteIds: nextPinned });
    }
    this.toast.success(`Выложено на стол: ${notes.length}`);
  }

  placeNoteFromStack(event: StackNoteDropOutEvent): void {
    const surface = this.surfaceRef()?.nativeElement;
    const sourceWidget = this.widgets().find((w) => w.id === event.widgetId) ?? null;
    if (!surface) {
      this.toggleNoteOnDesktop(event.note, sourceWidget ?? undefined);
      return;
    }
    const rect = surface.getBoundingClientRect();
    const scale = rect.width / Math.max(1, this.boardWidth()) || 1;
    const rawX = (event.clientX - rect.left) / scale;
    const rawY = (event.clientY - rect.top) / scale + 16;
    const pos = clampNotePosition({
      x: rawX,
      y: rawY,
      boardWidth: this.boardWidth(),
      boardHeight: this.boardHeight(),
      noteWidth: event.note.width || 248,
    });
    const dropStackId =
      findStackDropIdAtPoint(event.clientX, event.clientY) ?? findDropStackWidgetAt(this.widgets(), rawX, rawY);
    if (dropStackId === event.widgetId) {
      return;
    }
    if (dropStackId) {
      const targetWidget = this.widgets().find((w) => w.id === dropStackId);
      if (targetWidget?.kind === 'COLLECTION_STACK') {
        const col = this.resolveWidgetCollection(targetWidget);
        if (col) {
          this.linkNoteToCollection.emit({ note: event.note, collectionId: col.id, pos });
          return;
        }
      }
      if (targetWidget?.kind === 'MANUAL_STACK') {
        const ids = targetWidget.noteIds ?? [];
        if (!ids.includes(event.note.id)) {
          this.desktopConfigChange.emit({
            widgets: this.widgets().map((w) =>
              w.id === targetWidget.id ? { ...w, noteIds: [event.note.id, ...ids] } : w,
            ),
          });
        }
        this.toast.success(`Сложено в стопку «${targetWidget.title}»`);
        return;
      }
    }

    if (this.maybePromptCollectionPull(event.note, sourceWidget, pos)) {
      return;
    }

    const activeCol = this.activeCollection();
    if (activeCol) {
      this.noteMoved.emit({ note: event.note, x: pos.x, y: pos.y });
      this.simpleBoardPinAtPoint.emit({ simpleBoardId: activeCol.id, note: event.note, x: pos.x, y: pos.y });
      return;
    }

    this.noteMoved.emit({ note: event.note, x: pos.x, y: pos.y });
    if (this.hideNotes() && !this.config().pinnedNoteIds.includes(event.note.id)) {
      this.desktopConfigChange.emit({
        pinnedNoteIds: [...this.config().pinnedNoteIds, event.note.id],
      });
    }
  }

  stashNoteToStack(note: BoardNoteView): void {
    const activeCol = this.activeCollection();
    if (activeCol) {
      this.toggleSimpleBoardPin.emit({ note, simpleBoardId: activeCol.id });
      return;
    }
    if (this.hideNotes()) {
      const next = this.config().pinnedNoteIds.filter((id) => id !== note.id);
      this.desktopConfigChange.emit({ pinnedNoteIds: next });
    } else {
      const remainingIds = this.visibleDesktopNotes()
        .filter((item) => item.id !== note.id)
        .map((item) => item.id);
      this.desktopConfigChange.emit({ hideNotes: true, pinnedNoteIds: remainingIds });
    }
  }

  private resolveWidgetCollection(widget: BoardDesktopWidget | null): SimpleBoardTab | null {
    if (!widget || widget.kind !== 'COLLECTION_STACK') return null;
    const tabs = this.simpleBoards();
    return (widget.collectionId ? tabs.find((t) => t.id === widget.collectionId) : null) ?? tabs[0] ?? null;
  }

  private maybePromptCollectionPull(
    note: BoardNoteView,
    sourceWidget: BoardDesktopWidget | null,
    slot: { x: number; y: number } | null,
  ): boolean {
    const tabs = this.simpleBoards();
    if (!tabs.length) return false;
    const activeCol = this.activeCollection();
    const sourceCol = this.resolveWidgetCollection(sourceWidget);
    const isCrossCollection = Boolean(activeCol && sourceCol && sourceCol.id !== activeCol.id);
    const isForeignDesk = !this.isOwnBoard();
    if (!isCrossCollection && !isForeignDesk) return false;
    this.requestCollectionPullPrompt.emit({
      note,
      sourceCollectionId: sourceCol?.id ?? null,
      sourceCollectionTitle: sourceCol?.title ?? null,
      defaultTargetCollectionId: activeCol?.id ?? tabs[0]?.id ?? null,
      isForeignDesk,
      allowDeskOnly: !activeCol,
      slot,
    });
    return true;
  }

  onNoteDragHover(pos: { x: number; y: number; clientX?: number; clientY?: number } | null): void {
    if (!pos) {
      if (this.dropTargetWidgetId() !== null) this.dropTargetWidgetId.set(null);
      return;
    }
    const nextId =
      pos.clientX !== undefined && pos.clientY !== undefined
        ? findStackDropIdAtPoint(pos.clientX, pos.clientY)
        : this.findDropStackWidget(pos.x, pos.y)?.id ?? null;
    if (nextId !== this.dropTargetWidgetId()) {
      this.dropTargetWidgetId.set(nextId);
    }
  }

  onNoteMoved(note: BoardNoteView, pos: { x: number; y: number; clientX?: number; clientY?: number }): void {
    this.dropTargetWidgetId.set(null);
    if (this.canManage()) {
      const targetId =
        pos.clientX !== undefined && pos.clientY !== undefined
          ? findStackDropIdAtPoint(pos.clientX, pos.clientY)
          : this.findDropStackWidget(pos.x, pos.y)?.id ?? null;
      if (targetId) {
        const targetWidget = this.widgets().find((w) => w.id === targetId);
        if (targetWidget?.kind === 'COLLECTION_STACK') {
          const col = this.resolveWidgetCollection(targetWidget);
          if (col) {
            this.linkNoteToCollection.emit({
              note,
              collectionId: col.id,
              pos: { x: note.x, y: note.y },
            });
            return;
          }
        }
        if (targetWidget?.kind === 'MANUAL_STACK') {
          const ids = targetWidget.noteIds ?? [];
          const nextWidgets = ids.includes(note.id)
            ? this.widgets()
            : this.widgets().map((w) => (w.id === targetWidget.id ? { ...w, noteIds: [note.id, ...ids] } : w));
          const remainingIds = this.hideNotes()
            ? this.config().pinnedNoteIds.filter((id) => id !== note.id)
            : this.visibleDesktopNotes()
                .filter((item) => item.id !== note.id)
                .map((item) => item.id);
          this.desktopConfigChange.emit({
            hideNotes: true,
            pinnedNoteIds: remainingIds,
            widgets: nextWidgets,
          });
          this.toast.success(`Сложено в стопку «${targetWidget.title}»`);
          return;
        }
        this.stashNoteToStack(note);
        return;
      }
    }
    this.noteMoved.emit({ note, x: pos.x, y: pos.y });
  }

  private findDropStackWidget(x: number, y: number): BoardDesktopWidget | null {
    for (const w of this.widgets()) {
      if (w.kind !== 'ALL_NOTES_STACK' && w.kind !== 'MANUAL_STACK' && w.kind !== 'COLLECTION_STACK') continue;
      const half = w.width / 2;
      const height = w.height ?? 360;
      if (x >= w.x - half && x <= w.x + half && y >= w.y - height && y <= w.y + 24) {
        return w;
      }
    }
    return null;
  }

  private collidesWithDesktop(
    x: number,
    y: number,
    notes: ReadonlyArray<{ x: number; y: number }>,
    widgets: readonly BoardDesktopWidget[],
  ): boolean {
    for (const w of widgets) {
      const halfW = w.width / 2 + 80;
      const h = w.height ?? 300;
      if (Math.abs(x - w.x) < halfW && y <= w.y + 80 && y >= w.y - h - 40) {
        return true;
      }
    }
    for (const n of notes) {
      if (Math.abs(x - n.x) < DESKTOP_CLEARANCE_X && Math.abs(y - n.y) < DESKTOP_CLEARANCE_Y) {
        return true;
      }
    }
    return false;
  }

  private findFreeSlot(
    existingNotes: ReadonlyArray<{ x: number; y: number }>,
    widgets: readonly BoardDesktopWidget[],
    preferredX?: number,
    preferredY?: number,
    noteWidth = 248,
  ): { x: number; y: number } {
    const bw = this.boardWidth();
    const bh = this.boardHeight();
    if (
      preferredX !== undefined &&
      preferredY !== undefined &&
      !this.collidesWithDesktop(preferredX, preferredY, existingNotes, widgets)
    ) {
      return clampNotePosition({ x: preferredX, y: preferredY, boardWidth: bw, boardHeight: bh, noteWidth });
    }

    const startX = 210;
    const endX = Math.max(startX + 300, bw - 210);
    const startY = 390;
    const endY = Math.max(startY + 200, bh - 120);

    for (let y = startY; y <= endY; y += 220) {
      for (let x = startX; x <= endX; x += 310) {
        if (!this.collidesWithDesktop(x, y, existingNotes, widgets)) {
          return clampNotePosition({ x, y, boardWidth: bw, boardHeight: bh, noteWidth });
        }
      }
    }

    return clampNotePosition({
      x: Math.round(bw / 2 + ((existingNotes.length % 5) - 2) * 180),
      y: Math.round(bh / 2 + ((existingNotes.length % 3) - 1) * 140),
      boardWidth: bw,
      boardHeight: bh,
      noteWidth,
    });
  }
}
