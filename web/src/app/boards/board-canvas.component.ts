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
  defaultSimpleBoardTab,
} from '@lemon/boards-sdk';
import {
  arrangeGridPlacements,
  findDropStackWidgetAt,
  findStackDropIdAtPoint,
  resolveSlotNearWidget,
} from '../core/board-columns.utils';
import { BoardDragDirective, SmartSnapResolver } from '../core/board-drag.directive';
import {
  CanvasViewportState,
  SmartGuideItem,
  SmartGuideLine,
  computeSmartGuides,
  computeViewportBoardRect,
  resolveWidgetSlotInViewport,
} from '../core/board-guides.utils';
import { BoardStagePanController, CanvasToolMode } from '../core/board-stage-pan';
import { boardStyleVars } from '../core/board-style.utils';
import { CanvasGuidesPrefsService } from '../core/canvas-guides-prefs.service';
import { ToastService } from '../core/toast.service';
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
import { ComposerPoint } from './quick-note-composer.component';
import { BoardSatellitesLayerComponent } from '../satellites/board-satellites-layer.component';
import { BoardSatellitesMenuComponent } from '../satellites/board-satellites-menu.component';
import { toggleCanvasSatelliteKind } from '../satellites/satellite-canvas.utils';

export interface SimpleBoardPositionedNote {
  note: BoardNoteView;
  x: number;
  y: number;
}

@Component({
  selector: 'app-board-canvas',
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
  templateUrl: './board-canvas.component.html',
  host: {
    '(document:click)': 'widgetsMenuOpen.set(false); sizeMenuOpen.set(false); guidesMenuOpen.set(false); satellitesMenuOpen.set(false)',
    '(document:keydown.escape)': 'widgetsMenuOpen.set(false); sizeMenuOpen.set(false); guidesMenuOpen.set(false); satellitesMenuOpen.set(false)',
  },
})
export class BoardCanvasComponent implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly toast = inject(ToastService);
  readonly guidesPrefs = inject(CanvasGuidesPrefsService);
  private readonly stageRef = viewChild<ElementRef<HTMLElement>>('stageEl');
  private readonly scaleRef = viewChild<ElementRef<HTMLElement>>('scaleEl');
  private readonly surfaceRef = viewChild<ElementRef<HTMLElement>>('surfaceEl');
  private readonly navigatorRef = viewChild(BoardCanvasNavigatorComponent);
  readonly zoom = signal(1);
  readonly zoomPercent = computed(() => Math.round(this.zoom() * 100));
  readonly toolMode = signal<CanvasToolMode>('select');
  readonly widgetsMenuOpen = signal(false);
  readonly sizeMenuOpen = signal(false);
  readonly guidesMenuOpen = signal(false);
  readonly satellitesMenuOpen = signal(false);
  readonly isPanning = signal(false);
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
  private readonly panController = new BoardStagePanController(inject(NgZone), {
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
  private lastAnchoredNoteId: string | null = null;
  readonly isDraggingCard = signal(false);

  readonly board = input.required<BoardView>();
  readonly boardStyle = input<BoardStyleConfig | null>(null);
  readonly nightFactor = input(0);
  readonly hideCelestial = input(false);
  readonly celestialOrb = input<CelestialOrbState | null>(null);
  readonly orbTimeLabel = input('12:00');
  readonly showRays = input(true);
  readonly notes = input.required<BoardNoteView[]>();
  readonly allNotes = input<BoardNoteView[]>([]);
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly activeSimpleBoardId = input<string>('main');
  readonly isOwnBoard = input(true);
  readonly liveNewNoteIds = input<string[]>([]);
  readonly livePollingEnabled = input(true);
  readonly focusedNoteId = input<string | null>(null);
  readonly recentNoteId = input<string | null>(null);
  readonly canManage = input(false);
  readonly canPin = input(true);
  readonly canReply = input(true);
  readonly canEdit = input(true);
  readonly canDelete = input(true);
  readonly busy = input(false);
  readonly canUndoDelete = input(false);

  readonly canvasClick = output<ComposerPoint>();
  readonly createNoteInStack = output<StackCreateNoteRequest>();
  readonly boardSizeChange = output<{ width: number; height: number }>();
  readonly undoDelete = output<void>();
  readonly uploadBoardFiles = output<BoardAttachmentUploadEvent>();
  readonly updateBoardAttachment = output<{ id: string; patch: UpdateBoardAttachmentInput }>();
  readonly removeBoardAttachment = output<string>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
  readonly simpleBoardNoteMoved = output<{ simpleBoardId: string; note: BoardNoteView; x: number; y: number }>();
  readonly simpleBoardPinAtPoint = output<{ simpleBoardId: string; note: BoardNoteView; x: number; y: number }>();
  readonly linkNoteToCollection = output<{
    note: BoardNoteView;
    collectionId: string;
    removeFromCollectionId?: string | null;
    pos?: { x: number; y: number };
  }>();
  readonly requestCollectionPullPrompt = output<CollectionPullPromptRequest>();
  readonly simpleBoardWidgetsChange = output<{ simpleBoardId: string; widgets: BoardDesktopWidget[] }>();
  readonly satellitesChange = output<BoardSatellite[]>();
  readonly simpleBoardNotesReset = output<{
    simpleBoardId: string;
    pinnedNoteIds: string[];
    placements?: Record<string, SimpleBoardPlacement>;
  }>();
  readonly openFolderModal = output<StackFolderOpenRequest>();
  readonly openModal = output<TimelineInspectRequest>();
  readonly acknowledgeNotes = output<string[]>();
  readonly toggleLivePolling = output<void>();
  readonly noteActivated = output<string>();
  readonly noteInspect = output<BoardNoteView>();
  readonly noteReply = output<BoardNoteView>();
  readonly noteEdit = output<BoardNoteView>();
  readonly noteDelete = output<BoardNoteView>();
  readonly notePin = output<BoardNoteView>();
  readonly noteFavorite = output<BoardNoteView>();
  readonly crossRefClick = output<BoardCrossRefView>();
  readonly tagClick = output<string>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();

  readonly dropTargetWidgetId = signal<string | null>(null);
  readonly activeWidgetId = signal<string | null>(null);

  readonly effectiveStyle = computed(() => this.boardStyle() ?? this.board().style);
  readonly styleVars = computed(() => boardStyleVars(this.effectiveStyle()));
  readonly boardWidth = computed(() => this.board().width);
  readonly boardHeight = computed(() => this.board().height);
  readonly filterPresets = computed(() => this.board().filterPresets ?? []);
  readonly satellites = computed(() => this.board().satellites ?? []);

  readonly activeTab = computed<SimpleBoardTab>(() => {
    const tabs = this.simpleBoards();
    const id = this.activeSimpleBoardId();
    return tabs.find((tab) => tab.id === id) ?? tabs[0] ?? defaultSimpleBoardTab(this.boardWidth(), this.boardHeight());
  });

  readonly pinnedNotes = computed<SimpleBoardPositionedNote[]>(() => {
    const tab = this.activeTab();
    const byId = new Map(this.notes().map((n) => [n.id, n]));
    return tab.pinnedNoteIds
      .map((id) => {
        const note = byId.get(id);
        if (!note) return null;
        const pos = tab.placements[id];
        return { note, x: pos?.x ?? note.x, y: pos?.y ?? note.y };
      })
      .filter((item): item is SimpleBoardPositionedNote => Boolean(item));
  });

  readonly hasAllNotesStack = computed(() => this.activeTab().widgets.some((w) => w.kind === 'ALL_NOTES_STACK'));
  readonly hasMediaGallery = computed(() => this.activeTab().widgets.some((w) => w.kind === 'MEDIA_GALLERY'));
  readonly hasFilesWidget = computed(() => this.activeTab().widgets.some((w) => w.kind === 'FILES_BOARD'));
  readonly hasTrashWidget = computed(() => this.activeTab().widgets.some((w) => w.kind === 'TRASH'));
  readonly guidesActive = computed(
    () => this.isPanning() || this.isDraggingCard() || this.zoom() < 0.82,
  );

  readonly canvasGuideItems = computed<SmartGuideItem[]>(() => {
    const widgetItems: SmartGuideItem[] = this.activeTab().widgets.map((w) => ({
      id: w.id,
      x: w.x,
      y: w.y,
      width: w.width,
      height: w.height ?? 300,
      kind: 'widget',
    }));
    const noteItems: SmartGuideItem[] = this.pinnedNotes().map((p) => ({
      id: p.note.id,
      x: p.x,
      y: p.y,
      width: p.note.width || 248,
      height: 170,
      kind: 'note',
      accent: p.note.actorAccent ?? null,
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

  readonly manualStackedNoteIds = computed(() => {
    const out = new Set<string>();
    for (const w of this.activeTab().widgets) {
      if (w.kind === 'MANUAL_STACK' && w.noteIds?.length) {
        for (const id of w.noteIds) out.add(id);
      }
    }
    return Array.from(out);
  });

  constructor() {
    effect(() => {
      this.boardWidth();
      this.boardHeight();
      queueMicrotask(() => this.panController.clampAndApply());
    });

    effect(() => {
      const targetId = this.recentNoteId();
      if (!targetId || targetId === this.lastAnchoredNoteId) return;
      this.lastAnchoredNoteId = targetId;
      const entry = this.pinnedNotes().find((item) => item.note.id === targetId);
      if (entry) this.centerOnPoint(entry.x, entry.y);
    });
  }

  ngAfterViewInit(): void {
    const stage = this.stageRef()?.nativeElement;
    const scale = this.scaleRef()?.nativeElement;
    const surface = this.surfaceRef()?.nativeElement;
    if (!stage || !scale || !surface) return;
    this.panController.attach(this.host.nativeElement, stage, scale, surface);
  }

  ngOnDestroy(): void {
    this.panController.detach();
  }

  resetView(): void {
    this.panController.resetView();
  }

  zoomIn(): void {
    this.panController.stepZoom(0.15);
  }

  zoomOut(): void {
    this.panController.stepZoom(-0.15);
  }

  fitView(): void {
    this.panController.fitToViewport();
  }

  centerCanvas(): void {
    this.panController.centerCanvas();
  }

  panToBoardPoint(point: { x: number; y: number }): void {
    this.panController.panToBoardPoint(point.x, point.y, true);
  }

  setToolMode(mode: CanvasToolMode): void {
    this.toolMode.set(mode);
    this.panController.setToolMode(mode);
  }

  toggleWidgetsMenu(event: MouseEvent): void { event.stopPropagation(); this.sizeMenuOpen.set(false); this.guidesMenuOpen.set(false); this.satellitesMenuOpen.set(false); this.widgetsMenuOpen.update((v) => !v); }
  toggleSizeMenu(event: MouseEvent): void { event.stopPropagation(); this.widgetsMenuOpen.set(false); this.guidesMenuOpen.set(false); this.satellitesMenuOpen.set(false); this.sizeMenuOpen.update((v) => !v); }
  onGuidesMenuOpenChange(open: boolean): void { this.guidesMenuOpen.set(open); if (open) { this.widgetsMenuOpen.set(false); this.sizeMenuOpen.set(false); this.satellitesMenuOpen.set(false); } }
  onSatellitesMenuOpenChange(open: boolean): void { this.satellitesMenuOpen.set(open); if (open) { this.widgetsMenuOpen.set(false); this.sizeMenuOpen.set(false); this.guidesMenuOpen.set(false); } }
  toggleSatelliteKind(kind: BoardSatelliteKind): void {
    const { next, added } = toggleCanvasSatelliteKind({ satellites: this.satellites(), kind, viewport: this.panController.getViewportState(), boardWidth: this.boardWidth(), boardHeight: this.boardHeight(), weatherLocation: this.board().timelineAppearance?.weatherLocation ?? null });
    this.satellitesChange.emit(next);
    if (added) this.toast.success(`Спутник «${added.title}» запущен на орбиту`);
  }
  focusSatellite(sat: BoardSatellite): void { this.panToBoardPoint({ x: sat.anchorX, y: sat.anchorY }); }

  pickBoardSize(width: number, height: number): void {
    this.sizeMenuOpen.set(false);
    if (width === this.boardWidth() && height === this.boardHeight()) return;
    this.boardSizeChange.emit({ width, height });
  }

  createNoteAtCenter(): void {
    const rect = computeViewportBoardRect(this.panController.getViewportState());
    const cx = Math.round(rect.centerX);
    const cy = Math.round(rect.centerY + 70);
    const clamped = clampNotePosition({ x: cx, y: cy, boardWidth: this.boardWidth(), boardHeight: this.boardHeight() });
    this.canvasClick.emit({
      x: clamped.x,
      y: clamped.y,
      clientX: Math.round(window.innerWidth / 2),
      clientY: Math.max(180, Math.round(window.innerHeight / 2) - 120),
    });
  }

  onWidgetCreateNote(req: StackCreateNoteRequest): void {
    this.createNoteInStack.emit({ ...req, source: 'simple-board', simpleBoardId: this.activeTab().id });
  }

  centerOnNote(note: BoardNoteView): void {
    const entry = this.pinnedNotes().find((item) => item.note.id === note.id);
    this.centerOnPoint(entry?.x ?? note.x, entry?.y ?? note.y);
  }

  private centerOnPoint(x: number, y: number): void {
    this.panController.centerOnPoint(x, y);
  }

  onSurfaceDoubleClick(event: MouseEvent): void {
    if (!this.canPin()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-note-id], [data-desktop-widget-id], [data-satellite-id], button, input, textarea, [data-no-drag]')) return;
    const surface = this.surfaceRef()?.nativeElement;
    const rect = surface?.getBoundingClientRect();
    const scale = rect ? (rect.width / Math.max(1, this.boardWidth()) || 1) : 1;
    const rawX = rect ? (event.clientX - rect.left) / scale : this.boardWidth() / 2;
    const rawY = rect ? (event.clientY - rect.top) / scale + 80 : 460;
    const clamped = clampNotePosition({ x: rawX, y: rawY, boardWidth: this.boardWidth(), boardHeight: this.boardHeight() });
    this.canvasClick.emit({ x: clamped.x, y: clamped.y, clientX: event.clientX, clientY: event.clientY });
  }

  addWidget(kind: BoardDesktopWidgetKind): void {
    const tab = this.activeTab();
    if (
      (kind === 'ALL_NOTES_STACK' && this.hasAllNotesStack()) ||
      (kind === 'MEDIA_GALLERY' && this.hasMediaGallery()) ||
      (kind === 'FILES_BOARD' && this.hasFilesWidget()) ||
      (kind === 'TRASH' && this.hasTrashWidget())
    ) {
      this.toast.success('Этот виджет уже открыт в этой коллекции');
      return;
    }
    if (tab.widgets.length >= 16) {
      this.toast.error('На одном холсте коллекции можно держать до 16 виджетов');
      return;
    }
    const usedColIds = new Set(
      tab.widgets.filter((w) => w.kind === 'COLLECTION_STACK' && w.collectionId).map((w) => w.collectionId!),
    );
    const defaultCol =
      this.simpleBoards().find((c) => c.id !== tab.id && !usedColIds.has(c.id)) ??
      this.simpleBoards().find((c) => !usedColIds.has(c.id)) ??
      tab;
    const prefix =
      kind === 'ALL_NOTES_STACK'
        ? 'all'
        : kind === 'COLLECTION_STACK'
          ? 'col'
          : kind === 'MANUAL_STACK'
            ? 'man'
            : kind === 'MEDIA_GALLERY'
              ? 'gal'
              : kind === 'TOP_LIKED_STACK'
                ? 'top'
                : kind === 'FILES_BOARD'
                  ? 'files'
                  : kind === 'QUEST_ROUTINE'
                    ? 'qroutine'
                    : kind === 'QUEST_CHECKLIST'
                      ? 'qcheck'
                      : kind === 'QUEST_HABIT_TREND'
                        ? 'qhabit'
                        : kind === 'TRASH'
                          ? 'trash'
                          : 'flt';
    const title =
      kind === 'ALL_NOTES_STACK'
        ? 'Общая стопка'
        : kind === 'COLLECTION_STACK'
          ? `${defaultCol.icon} ${defaultCol.title}`
          : kind === 'MANUAL_STACK'
            ? `Простая стопка ${tab.widgets.filter((w) => w.kind === 'MANUAL_STACK').length + 1}`
            : kind === 'MEDIA_GALLERY'
              ? 'Галерея медиа'
              : kind === 'TOP_LIKED_STACK'
                ? 'Топ по лайкам'
                : kind === 'FILES_BOARD'
                  ? 'Файлы доски'
                  : kind === 'QUEST_ROUTINE'
                    ? 'Рутинные задачи'
                    : kind === 'QUEST_CHECKLIST'
                      ? 'Живой чеклист'
                      : kind === 'QUEST_HABIT_TREND'
                        ? 'Трекер привычек'
                        : kind === 'TRASH'
                          ? 'Корзина'
                          : 'Стек по фильтру';
    const id = `${prefix}-${Date.now().toString(36)}`;
    const width =
      kind === 'TRASH'
        ? 260
        : kind === 'FILES_BOARD'
          ? 350
          : kind === 'QUEST_CHECKLIST'
            ? 420
            : kind === 'QUEST_ROUTINE' || kind === 'QUEST_HABIT_TREND'
              ? 360
              : 300;
    const estHeight = kind === 'TRASH' ? 210 : kind === 'FILES_BOARD' ? 340 : 320;
    const pos = resolveWidgetSlotInViewport({
      viewport: this.panController.getViewportState(),
      existing: tab.widgets,
      widgetWidth: width,
      widgetHeight: estHeight,
    });
    const created: BoardDesktopWidget = {
      id,
      kind,
      title,
      x: pos.x,
      y: pos.y,
      width,
      ...(kind === 'COLLECTION_STACK' ? { collectionId: defaultCol.id } : {}),
      ...(kind === 'MANUAL_STACK' ? { noteIds: [] } : {}),
    };
    this.activeWidgetId.set(id);
    this.simpleBoardWidgetsChange.emit({ simpleBoardId: tab.id, widgets: [...tab.widgets, created] });
  }

  removeWidget(id: string): void {
    const tab = this.activeTab();
    this.simpleBoardWidgetsChange.emit({ simpleBoardId: tab.id, widgets: tab.widgets.filter((w) => w.id !== id) });
  }

  moveWidget(widget: BoardDesktopWidget, pos: { x: number; y: number }): void {
    const tab = this.activeTab();
    this.simpleBoardWidgetsChange.emit({
      simpleBoardId: tab.id,
      widgets: tab.widgets.map((w) => (w.id === widget.id ? { ...w, x: pos.x, y: pos.y } : w)),
    });
  }

  updateWidget(patch: Partial<BoardDesktopWidget> & { id: string }): void {
    const tab = this.activeTab();
    this.simpleBoardWidgetsChange.emit({
      simpleBoardId: tab.id,
      widgets: tab.widgets.map((w) => (w.id === patch.id ? { ...w, ...patch } : w)),
    });
  }

  toggleNoteFromWidget(note: BoardNoteView, sourceWidget?: BoardDesktopWidget): void {
    const tab = this.activeTab();
    if (tab.pinnedNoteIds.includes(note.id)) {
      this.toggleSimpleBoardPin.emit({ note, simpleBoardId: tab.id });
      return;
    }
    const others = this.pinnedNotes()
      .filter((p) => p.note.id !== note.id)
      .map((p) => ({ x: p.x, y: p.y }));
    const slot = resolveSlotNearWidget({
      widget: sourceWidget ?? tab.widgets[0] ?? null,
      occupied: others,
      widgets: tab.widgets,
      boardWidth: this.boardWidth(),
      boardHeight: this.boardHeight(),
      noteWidth: note.width || 248,
    });
    if (this.maybePromptCollectionPull(note, sourceWidget ?? null, slot)) {
      return;
    }
    this.simpleBoardPinAtPoint.emit({ simpleBoardId: tab.id, note, x: slot.x, y: slot.y });
  }

  unfoldNotesFromStack(notes: BoardNoteView[], sourceWidget: BoardDesktopWidget): void {
    if (!notes.length) return;
    const tab = this.activeTab();
    const occupied = this.pinnedNotes().map((p) => ({ x: p.x, y: p.y }));
    for (const note of notes) {
      const slot = resolveSlotNearWidget({
        widget: sourceWidget,
        occupied,
        widgets: tab.widgets,
        boardWidth: this.boardWidth(),
        boardHeight: this.boardHeight(),
        noteWidth: note.width || 248,
      });
      occupied.push(slot);
      this.simpleBoardPinAtPoint.emit({ simpleBoardId: tab.id, note, x: slot.x, y: slot.y });
    }
    this.toast.success(`Выложено на холст: ${notes.length}`);
  }

  placeNoteFromStack(event: StackNoteDropOutEvent): void {
    const tab = this.activeTab();
    const sourceWidget = tab.widgets.find((w) => w.id === event.widgetId) ?? null;
    const surface = this.surfaceRef()?.nativeElement;
    const rect = surface?.getBoundingClientRect();
    const scale = rect ? (rect.width / Math.max(1, this.boardWidth()) || 1) : 1;
    const rawX = rect ? (event.clientX - rect.left) / scale : this.boardWidth() / 2;
    const rawY = rect ? (event.clientY - rect.top) / scale + 16 : 480;
    const hitStack = findStackDropIdAtPoint(event.clientX, event.clientY) ?? findDropStackWidgetAt(tab.widgets, rawX, rawY);
    if (hitStack === event.widgetId) return;
    const pos = clampNotePosition({
      x: rawX,
      y: rawY,
      boardWidth: this.boardWidth(),
      boardHeight: this.boardHeight(),
      noteWidth: event.note.width || 248,
    });
    if (hitStack) {
      const targetWidget = tab.widgets.find((w) => w.id === hitStack);
      if (targetWidget?.kind === 'COLLECTION_STACK') {
        const targetCol = this.resolveWidgetCollection(targetWidget);
        if (targetCol) {
          this.linkNoteToCollection.emit({ note: event.note, collectionId: targetCol.id, pos });
          return;
        }
      }
      if (targetWidget?.kind === 'MANUAL_STACK') {
        const ids = targetWidget.noteIds ?? [];
        if (!ids.includes(event.note.id)) {
          this.simpleBoardWidgetsChange.emit({
            simpleBoardId: tab.id,
            widgets: tab.widgets.map((w) =>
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
    this.simpleBoardPinAtPoint.emit({ simpleBoardId: tab.id, note: event.note, x: pos.x, y: pos.y });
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
    const tab = this.activeTab();
    const sourceCol = this.resolveWidgetCollection(sourceWidget);
    const isCrossCollection = Boolean(sourceCol && sourceCol.id !== tab.id);
    const isForeignDesk = !this.isOwnBoard();
    if (!isCrossCollection && !isForeignDesk) return false;
    this.requestCollectionPullPrompt.emit({
      note,
      sourceCollectionId: sourceCol?.id ?? null,
      sourceCollectionTitle: sourceCol?.title ?? null,
      defaultTargetCollectionId: tab.id,
      isForeignDesk,
      allowDeskOnly: false,
      slot,
    });
    return true;
  }

  onNoteDragHover(pos: { x: number; y: number; clientX?: number; clientY?: number } | null): void {
    const targetId = pos
      ? pos.clientX !== undefined && pos.clientY !== undefined
        ? findStackDropIdAtPoint(pos.clientX, pos.clientY)
        : findDropStackWidgetAt(this.activeTab().widgets, pos.x, pos.y)
      : null;
    if (targetId !== this.dropTargetWidgetId()) this.dropTargetWidgetId.set(targetId);
  }

  onNoteMoved(note: BoardNoteView, event: { x: number; y: number; clientX?: number; clientY?: number }): void {
    this.dropTargetWidgetId.set(null);
    const tab = this.activeTab();
    const hitStack =
      event.clientX !== undefined && event.clientY !== undefined
        ? findStackDropIdAtPoint(event.clientX, event.clientY)
        : findDropStackWidgetAt(tab.widgets, event.x, event.y);
    if (this.canPin() && hitStack) {
      const targetWidget = tab.widgets.find((w) => w.id === hitStack);
      if (targetWidget?.kind === 'COLLECTION_STACK') {
        const targetCol = this.resolveWidgetCollection(targetWidget);
        if (targetCol) {
          this.linkNoteToCollection.emit({
            note,
            collectionId: targetCol.id,
            pos: { x: event.x, y: event.y },
          });
          return;
        }
      }
      if (targetWidget?.kind === 'MANUAL_STACK') {
        const ids = targetWidget.noteIds ?? [];
        if (!ids.includes(note.id)) {
          this.simpleBoardWidgetsChange.emit({
            simpleBoardId: tab.id,
            widgets: tab.widgets.map((w) =>
              w.id === targetWidget.id ? { ...w, noteIds: [note.id, ...ids] } : w,
            ),
          });
        }
        this.toggleSimpleBoardPin.emit({ note, simpleBoardId: tab.id });
        this.toast.success(`Сложено в стопку «${targetWidget.title}»`);
        return;
      }
      this.toggleSimpleBoardPin.emit({ note, simpleBoardId: tab.id });
      this.toast.success('Заметка убрана в общую стопку');
      return;
    }
    this.simpleBoardNoteMoved.emit({ simpleBoardId: tab.id, note, x: event.x, y: event.y });
  }

  stashAllNotes(): void {
    this.simpleBoardNotesReset.emit({ simpleBoardId: this.activeTab().id, pinnedNoteIds: [], placements: {} });
  }

  arrangePinnedNotes(): void {
    const tab = this.activeTab();
    const list = this.pinnedNotes().length
      ? this.pinnedNotes().map((p) => p.note)
      : [...this.notes()].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 12);
    if (!list.length) return;
    const placements = arrangeGridPlacements(list, this.boardWidth(), this.boardHeight());
    this.simpleBoardNotesReset.emit({
      simpleBoardId: tab.id,
      pinnedNoteIds: list.map((n) => n.id),
      placements,
    });
  }

  openStackFolder(req: StackFolderOpenRequest): void {
    this.openFolderModal.emit({ ...req, source: 'simple-board', simpleBoardId: this.activeTab().id });
  }
}
