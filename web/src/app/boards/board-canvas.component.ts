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
  BoardCrossRefView,
  BoardDesktopWidget,
  BoardNoteView,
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
import { BoardDragDirective } from '../core/board-drag.directive';
import { BoardStagePanController } from '../core/board-stage-pan';
import { boardStyleVars } from '../core/board-style.utils';
import { ToastService } from '../core/toast.service';
import { BoardSceneryComponent } from '../shared/board-scenery.component';
import { BoardCelestialOrbComponent } from './board-celestial-orb.component';
import {
  BoardDesktopWidgetComponent,
  StackFolderOpenRequest,
  StackNoteDropOutEvent,
} from './board-desktop-widget.component';
import { BoardAttachmentUploadEvent } from './board-files-widget.component';
import { TimelineInspectRequest } from './board-horizontal-timeline.component';
import { BoardNoteCardComponent } from './board-note-card.component';
import { ComposerPoint } from './quick-note-composer.component';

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
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-canvas.component.html',
  host: {
    '(document:click)': 'widgetsMenuOpen.set(false)',
    '(document:keydown.escape)': 'widgetsMenuOpen.set(false)',
  },
})
export class BoardCanvasComponent implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private readonly toast = inject(ToastService);
  private readonly stageRef = viewChild<ElementRef<HTMLElement>>('stageEl');
  private readonly scaleRef = viewChild<ElementRef<HTMLElement>>('scaleEl');
  private readonly surfaceRef = viewChild<ElementRef<HTMLElement>>('surfaceEl');
  readonly zoom = signal(1);
  readonly zoomPercent = computed(() => Math.round(this.zoom() * 100));
  readonly widgetsMenuOpen = signal(false);
  private readonly panController = new BoardStagePanController(inject(NgZone), {
    getBoardSize: () => ({ width: this.boardWidth(), height: this.boardHeight() }),
    onZoomChange: (next) => this.zoom.set(next),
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
  readonly undoDelete = output<void>();
  readonly uploadBoardFiles = output<BoardAttachmentUploadEvent>();
  readonly updateBoardAttachment = output<{ id: string; patch: UpdateBoardAttachmentInput }>();
  readonly removeBoardAttachment = output<string>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
  readonly simpleBoardNoteMoved = output<{ simpleBoardId: string; note: BoardNoteView; x: number; y: number }>();
  readonly simpleBoardPinAtPoint = output<{ simpleBoardId: string; note: BoardNoteView; x: number; y: number }>();
  readonly simpleBoardWidgetsChange = output<{ simpleBoardId: string; widgets: BoardDesktopWidget[] }>();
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
  readonly hasFilesWidget = computed(() => this.activeTab().widgets.some((w) => w.kind === 'FILES_BOARD'));
  readonly hasTrashWidget = computed(() => this.activeTab().widgets.some((w) => w.kind === 'TRASH'));

  constructor() {
    effect(() => {
      this.boardWidth();
      this.boardHeight();
      this.panController.clampAndApply();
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

  toggleWidgetsMenu(event: MouseEvent): void {
    event.stopPropagation();
    this.widgetsMenuOpen.update((v) => !v);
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
    if (target?.closest('[data-note-id], [data-desktop-widget-id], button, input, textarea, [data-no-drag]')) return;
    const surface = this.surfaceRef()?.nativeElement;
    const rect = surface?.getBoundingClientRect();
    const scale = rect ? (rect.width / Math.max(1, this.boardWidth()) || 1) : 1;
    const rawX = rect ? (event.clientX - rect.left) / scale : this.boardWidth() / 2;
    const rawY = rect ? (event.clientY - rect.top) / scale + 80 : 460;
    const clamped = clampNotePosition({ x: rawX, y: rawY, boardWidth: this.boardWidth(), boardHeight: this.boardHeight() });
    this.canvasClick.emit({ x: clamped.x, y: clamped.y, clientX: event.clientX, clientY: event.clientY });
  }

  addWidget(kind: 'ALL_NOTES_STACK' | 'FILTER_STACK' | 'TOP_LIKED_STACK' | 'FILES_BOARD' | 'TRASH'): void {
    const tab = this.activeTab();
    if (
      (kind === 'ALL_NOTES_STACK' && this.hasAllNotesStack()) ||
      (kind === 'FILES_BOARD' && this.hasFilesWidget()) ||
      (kind === 'TRASH' && this.hasTrashWidget())
    ) {
      this.toast.success('Этот виджет уже открыт на Simple Board');
      return;
    }
    if (tab.widgets.length >= 8) {
      this.toast.error('На одной Simple Board можно держать до 8 виджетов');
      return;
    }
    const prefix =
      kind === 'ALL_NOTES_STACK'
        ? 'all'
        : kind === 'TOP_LIKED_STACK'
          ? 'top'
          : kind === 'FILES_BOARD'
            ? 'files'
            : kind === 'TRASH'
              ? 'trash'
              : 'flt';
    const title =
      kind === 'ALL_NOTES_STACK'
        ? 'Все Notes'
        : kind === 'TOP_LIKED_STACK'
          ? 'Топ по лайкам'
          : kind === 'FILES_BOARD'
            ? 'Файлы доски'
            : kind === 'TRASH'
              ? 'Корзина'
              : 'Стек по фильтру';
    const id = `${prefix}-${Date.now().toString(36)}`;
    const width = kind === 'TRASH' ? 260 : kind === 'FILES_BOARD' ? 350 : 292;
    const midX = Math.round(this.boardWidth() / 2);
    const halfView = typeof window !== 'undefined' ? Math.max(260, Math.floor(window.innerWidth / 2) - 24) : 460;
    const minVisX = midX - halfView + Math.round(width / 2) + 8;
    const maxVisX = midX + halfView - Math.round(width / 2) - 8;
    const colXs = [
      Math.max(minVisX, midX - 280),
      midX,
      Math.min(maxVisX, midX + 280),
    ];
    const slotX = colXs[tab.widgets.length % colXs.length];
    const slotY = 500 + Math.floor(tab.widgets.length / colXs.length) * 240;
    const pos = clampNotePosition({
      x: Math.max(minVisX, Math.min(maxVisX, slotX)),
      y: slotY,
      boardWidth: this.boardWidth(),
      boardHeight: this.boardHeight(),
      noteWidth: width,
    });
    const created: BoardDesktopWidget = { id, kind, title, x: pos.x, y: pos.y, width };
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
    this.simpleBoardPinAtPoint.emit({ simpleBoardId: tab.id, note, x: slot.x, y: slot.y });
  }

  placeNoteFromStack(event: StackNoteDropOutEvent): void {
    const tab = this.activeTab();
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
    this.simpleBoardPinAtPoint.emit({ simpleBoardId: tab.id, note: event.note, x: pos.x, y: pos.y });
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
    const hitStack =
      event.clientX !== undefined && event.clientY !== undefined
        ? findStackDropIdAtPoint(event.clientX, event.clientY)
        : findDropStackWidgetAt(this.activeTab().widgets, event.x, event.y);
    if (this.canPin() && hitStack) {
      this.toggleSimpleBoardPin.emit({ note, simpleBoardId: this.activeTab().id });
      this.toast.success('Заметка убрана в стопку');
      return;
    }
    this.simpleBoardNoteMoved.emit({ simpleBoardId: this.activeTab().id, note, x: event.x, y: event.y });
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
