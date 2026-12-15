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
  BoardDesktopConfig,
  BoardDesktopWidget,
  BoardDesktopWidgetKind,
  BoardNoteView,
  BoardStyleConfig,
  BoardView,
  CelestialOrbState,
  SimpleBoardTab,
  clampNotePosition,
  normalizeDesktopConfig,
} from '@lemon/boards-sdk';
import { BoardDragDirective } from '../core/board-drag.directive';
import { BoardStagePanController } from '../core/board-stage-pan';
import { boardStyleVars } from '../core/board-style.utils';
import { ToastService } from '../core/toast.service';
import { HorizontalDayTimeSnapshot } from '../core/horizontal-daytime.service';
import { BoardSceneryComponent } from '../shared/board-scenery.component';
import { BoardCelestialOrbComponent } from './board-celestial-orb.component';
import {
  BoardDesktopWidgetComponent,
  StackFolderOpenRequest,
  StackNoteDropOutEvent,
} from './board-desktop-widget.component';
import { TimelineInspectRequest } from './board-horizontal-timeline.component';
import { BoardNoteCardComponent } from './board-note-card.component';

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
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-desktop-view.component.html',
})
export class BoardDesktopViewComponent implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private readonly toast = inject(ToastService);
  private readonly stageRef = viewChild<ElementRef<HTMLElement>>('desktopStage');
  private readonly scaleRef = viewChild<ElementRef<HTMLElement>>('desktopScale');
  private readonly surfaceRef = viewChild<ElementRef<HTMLElement>>('desktopSurface');

  readonly board = input.required<BoardView>();
  readonly boardStyle = input<BoardStyleConfig | null>(null);
  readonly nightFactor = input(0);
  readonly celestialOrb = input<CelestialOrbState | null>(null);
  readonly dayTime = input<HorizontalDayTimeSnapshot | null>(null);
  readonly showRays = input(true);
  readonly notes = input.required<BoardNoteView[]>();
  readonly allNotes = input<BoardNoteView[]>([]);
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly liveNewNoteIds = input<string[]>([]);
  readonly livePollingEnabled = input(true);
  readonly focusedNoteId = input<string | null>(null);
  readonly recentNoteId = input<string | null>(null);
  readonly canManage = input(false);
  readonly canPost = input(true);
  readonly canPin = input(true);

  readonly desktopConfigChange = output<Partial<BoardDesktopConfig>>();
  readonly noteMoved = output<{ note: BoardNoteView; x: number; y: number }>();
  readonly notesArranged = output<Array<{ note: BoardNoteView; x: number; y: number }>>();
  readonly noteActivated = output<string>();
  readonly noteInspect = output<BoardNoteView>();
  readonly noteReply = output<BoardNoteView>();
  readonly noteEdit = output<BoardNoteView>();
  readonly noteDelete = output<BoardNoteView>();
  readonly notePin = output<BoardNoteView>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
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
  readonly dropTargetWidgetId = signal<string | null>(null);
  readonly activeWidgetId = signal<string | null>(null);

  readonly hasAllNotesStack = computed(() => this.widgets().some((w) => w.kind === 'ALL_NOTES_STACK'));
  readonly hasMediaGallery = computed(() => this.widgets().some((w) => w.kind === 'MEDIA_GALLERY'));
  readonly hasWeatherSatellite = computed(() => this.widgets().some((w) => w.kind === 'WEATHER_SATELLITE'));

  readonly visibleDesktopNotes = computed(() => {
    const visible = this.notes();
    if (!this.hideNotes()) return visible;
    const pinnedSet = new Set(this.config().pinnedNoteIds);
    return visible.filter((note) => pinnedSet.has(note.id));
  });

  private readonly pan = new BoardStagePanController(this.ngZone, {
    getBoardSize: () => ({ width: this.boardWidth(), height: this.boardHeight() }),
  });

  constructor() {
    effect(() => {
      this.boardWidth();
      this.boardHeight();
      this.pan.clampAndApply();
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

  toggleHideNotes(): void {
    this.desktopConfigChange.emit({ hideNotes: !this.hideNotes() });
  }

  stashAllNotesToStack(): void {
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
    if (kind !== 'FILTER_STACK' && existing.some((w) => w.kind === kind)) {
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
    const width = kind === 'WEATHER_SATELLITE' ? 280 : 320;
    const midX = Math.round(this.boardWidth() / 2);
    const colXs = [midX - 420, midX, midX + 420];
    const rowYs = [520, 820, 1020];
    let candidateX = midX + (((existing.length % 3) - 1) * 420);
    let candidateY = 540 + Math.floor(existing.length / 3) * 280;
    outer: for (const ry of rowYs) {
      for (const cx of colXs) {
        const occupied = existing.some((w) => Math.abs(w.x - cx) < 260 && Math.abs(w.y - ry) < 240);
        if (!occupied) {
          candidateX = cx;
          candidateY = ry;
          break outer;
        }
      }
    }
    const pos = clampNotePosition({
      x: candidateX,
      y: candidateY,
      boardWidth: this.boardWidth(),
      boardHeight: this.boardHeight(),
      noteWidth: width,
    });
    const title =
      kind === 'ALL_NOTES_STACK'
        ? 'Все Notes'
        : kind === 'FILTER_STACK'
          ? 'Стек по фильтру'
          : kind === 'MEDIA_GALLERY'
            ? 'Галерея медиа'
            : 'Спутник погоды';
    return {
      id: `widget-${Date.now().toString(36)}`,
      kind,
      title,
      x: pos.x,
      y: pos.y,
      width,
      height: null,
      presetId: kind === 'FILTER_STACK' ? this.filterPresets()[0]?.id ?? null : null,
      criteria: null,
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

  toggleNoteOnDesktop(note: BoardNoteView): void {
    const current = this.config().pinnedNoteIds;
    const exists = current.includes(note.id);
    const next = exists ? current.filter((id) => id !== note.id) : [...current, note.id];
    if (!exists) {
      const others = this.visibleDesktopNotes().filter((n) => n.id !== note.id);
      const collides = this.collidesWithDesktop(note.x, note.y, others, this.widgets());
      if (collides) {
        const free = this.findFreeSlot(others, this.widgets(), note.x, note.y, note.width);
        this.noteMoved.emit({ note, x: free.x, y: free.y });
      }
    }
    this.desktopConfigChange.emit({ pinnedNoteIds: next });
  }

  placeNoteFromStack(event: StackNoteDropOutEvent): void {
    const surface = this.surfaceRef()?.nativeElement;
    if (!surface) {
      this.toggleNoteOnDesktop(event.note);
      return;
    }
    const rect = surface.getBoundingClientRect();
    const rawX = event.clientX - rect.left;
    const rawY = event.clientY - rect.top + 80;
    const pos = clampNotePosition({
      x: rawX,
      y: rawY,
      boardWidth: this.boardWidth(),
      boardHeight: this.boardHeight(),
      noteWidth: event.note.width || 248,
    });
    const dropStack = this.findDropStackWidget(pos.x, pos.y);
    if (dropStack && dropStack.id === event.widgetId) {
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

  onNoteDragHover(pos: { x: number; y: number } | null): void {
    if (!pos) {
      if (this.dropTargetWidgetId() !== null) this.dropTargetWidgetId.set(null);
      return;
    }
    const target = this.findDropStackWidget(pos.x, pos.y);
    const nextId = target?.id ?? null;
    if (nextId !== this.dropTargetWidgetId()) {
      this.dropTargetWidgetId.set(nextId);
    }
  }

  onNoteMoved(note: BoardNoteView, pos: { x: number; y: number }): void {
    this.dropTargetWidgetId.set(null);
    if (this.canManage()) {
      const target = this.findDropStackWidget(pos.x, pos.y);
      if (target) {
        this.stashNoteToStack(note);
        return;
      }
    }
    this.noteMoved.emit({ note, x: pos.x, y: pos.y });
  }

  private findDropStackWidget(x: number, y: number): BoardDesktopWidget | null {
    for (const w of this.widgets()) {
      if (w.kind !== 'ALL_NOTES_STACK' && w.kind !== 'FILTER_STACK') continue;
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
