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
  clampNotePosition,
  defaultSimpleBoardTab,
} from '@lemon/boards-sdk';
import {
  arrangeGridPlacements,
  findDropStackWidgetAt,
  resolveFreeCanvasSlot,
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
import { TimelineInspectRequest } from './board-horizontal-timeline.component';
import { BoardNoteCardComponent } from './board-note-card.component';
import { ComposerPoint } from './quick-note-composer.component';

const SIMPLE_BOARD_ICONS = ['📌', '🌿', '🎧', '💡', '✅', '🗓️', '🖼️', '⭐'] as const;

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
})
export class BoardCanvasComponent implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private readonly toast = inject(ToastService);
  private readonly stageRef = viewChild<ElementRef<HTMLElement>>('stageEl');
  private readonly scaleRef = viewChild<ElementRef<HTMLElement>>('scaleEl');
  private readonly surfaceRef = viewChild<ElementRef<HTMLElement>>('surfaceEl');
  private readonly panController = new BoardStagePanController(inject(NgZone), {
    getBoardSize: () => ({ width: this.boardWidth(), height: this.boardHeight() }),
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

  readonly canvasClick = output<ComposerPoint>();
  readonly selectSimpleBoard = output<string>();
  readonly createSimpleBoard = output<{ title: string; icon: string }>();
  readonly renameSimpleBoard = output<{ id: string; title: string; icon: string }>();
  readonly deleteSimpleBoard = output<string>();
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

  readonly tabFormMode = signal<'create' | 'rename' | null>(null);
  readonly draftTitle = signal('');
  readonly draftIcon = signal('📌');
  readonly dropTargetWidgetId = signal<string | null>(null);
  readonly activeWidgetId = signal<string | null>(null);
  readonly iconChoices = SIMPLE_BOARD_ICONS;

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

  centerOnNote(note: BoardNoteView): void {
    const entry = this.pinnedNotes().find((item) => item.note.id === note.id);
    this.centerOnPoint(entry?.x ?? note.x, entry?.y ?? note.y);
  }

  private centerOnPoint(x: number, y: number): void {
    this.panController.centerOnPoint(x, y);
  }

  openCreateTab(): void {
    this.draftTitle.set('');
    this.draftIcon.set('📌');
    this.tabFormMode.set('create');
  }

  openRenameTab(): void {
    const tab = this.activeTab();
    this.draftTitle.set(tab.title);
    this.draftIcon.set(tab.icon || '📌');
    this.tabFormMode.set('rename');
  }

  submitTabForm(): void {
    const title = this.draftTitle().trim();
    if (!title) return;
    if (this.tabFormMode() === 'rename') {
      this.renameSimpleBoard.emit({ id: this.activeTab().id, title, icon: this.draftIcon() });
    } else {
      this.createSimpleBoard.emit({ title, icon: this.draftIcon() });
    }
    this.tabFormMode.set(null);
  }

  onSurfaceDoubleClick(event: MouseEvent): void {
    if (!this.canPin()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-note-id], [data-desktop-widget-id], button, input, textarea, [data-no-drag]')) return;
    const surface = this.surfaceRef()?.nativeElement;
    const rect = surface?.getBoundingClientRect();
    const rawX = rect ? event.clientX - rect.left : this.boardWidth() / 2;
    const rawY = rect ? event.clientY - rect.top + 80 : 460;
    const clamped = clampNotePosition({ x: rawX, y: rawY, boardWidth: this.boardWidth(), boardHeight: this.boardHeight() });
    this.canvasClick.emit({ x: clamped.x, y: clamped.y, clientX: event.clientX, clientY: event.clientY });
  }

  addWidget(kind: 'ALL_NOTES_STACK' | 'FILTER_STACK'): void {
    const tab = this.activeTab();
    if (kind === 'ALL_NOTES_STACK' && this.hasAllNotesStack()) return;
    if (tab.widgets.length >= 6) {
      this.toast.error('На одной Simple Board можно держать до 6 стопок');
      return;
    }
    const id = `${kind === 'ALL_NOTES_STACK' ? 'all' : 'flt'}-${Date.now().toString(36)}`;
    const x = Math.min(this.boardWidth() - 180, 170 + tab.widgets.length * 320);
    const created: BoardDesktopWidget = { id, kind, title: kind === 'ALL_NOTES_STACK' ? 'Все Notes' : 'Стек по фильтру', x, y: 400, width: 292 };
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

  placeNoteFromStack(event: StackNoteDropOutEvent): void {
    const tab = this.activeTab();
    const surface = this.surfaceRef()?.nativeElement;
    const rect = surface?.getBoundingClientRect();
    const rawX = rect ? event.clientX - rect.left : this.boardWidth() / 2;
    const rawY = rect ? event.clientY - rect.top + 80 : 480;
    if (findDropStackWidgetAt(tab.widgets, rawX, rawY) === event.widgetId) return;
    const slot = resolveFreeCanvasSlot({
      x: rawX,
      y: rawY,
      occupied: this.pinnedNotes().filter((p) => p.note.id !== event.note.id),
      boardWidth: this.boardWidth(),
      boardHeight: this.boardHeight(),
      noteWidth: event.note.width,
    });
    this.simpleBoardPinAtPoint.emit({ simpleBoardId: tab.id, note: event.note, x: slot.x, y: slot.y });
  }

  onNoteDragHover(pos: { x: number; y: number } | null): void {
    const targetId = pos ? findDropStackWidgetAt(this.activeTab().widgets, pos.x, pos.y) : null;
    if (targetId !== this.dropTargetWidgetId()) this.dropTargetWidgetId.set(targetId);
  }

  onNoteMoved(note: BoardNoteView, event: { x: number; y: number }): void {
    this.dropTargetWidgetId.set(null);
    if (this.canPin() && findDropStackWidgetAt(this.activeTab().widgets, event.x, event.y)) {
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
