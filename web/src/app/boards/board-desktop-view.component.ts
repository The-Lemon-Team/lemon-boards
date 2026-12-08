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
  clampNotePosition,
} from '@lemon/boards-sdk';
import { BoardDragDirective } from '../core/board-drag.directive';
import { BoardStagePanController } from '../core/board-stage-pan';
import { boardStyleVars } from '../core/board-style.utils';
import { ToastService } from '../core/toast.service';
import { HorizontalDayTimeSnapshot } from '../core/horizontal-daytime.service';
import { BoardSceneryComponent } from '../shared/board-scenery.component';
import { BoardCelestialOrbComponent } from './board-celestial-orb.component';
import { BoardDesktopWidgetComponent } from './board-desktop-widget.component';
import { TimelineInspectRequest } from './board-horizontal-timeline.component';
import { BoardNoteCardComponent } from './board-note-card.component';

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
  readonly focusedNoteId = input<string | null>(null);
  readonly recentNoteId = input<string | null>(null);
  readonly canManage = input(false);
  readonly canPost = input(true);
  readonly canPin = input(true);

  readonly desktopConfigChange = output<Partial<BoardDesktopConfig>>();
  readonly noteMoved = output<{ note: BoardNoteView; x: number; y: number }>();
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
  readonly openModal = output<TimelineInspectRequest>();

  readonly effectiveStyle = computed(() => this.boardStyle() ?? this.board().style);
  readonly styleVars = computed(() => boardStyleVars(this.effectiveStyle()));
  readonly boardWidth = computed(() => this.board().width);
  readonly boardHeight = computed(() => this.board().height);
  readonly pattern = computed(() => this.effectiveStyle().pattern);
  readonly config = computed(() => this.board().desktopConfig);
  readonly hideNotes = computed(() => this.config().hideNotes);
  readonly widgets = computed(() => this.config().widgets);
  readonly dropTargetWidgetId = signal<string | null>(null);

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

  addWidget(kind: BoardDesktopWidgetKind): void {
    const existing = this.widgets();
    const width = kind === 'WEATHER_SATELLITE' ? 280 : 320;
    const midX = Math.round(this.boardWidth() / 2);
    const colXs = [midX - 360, midX, midX + 360];
    const rowYs = [740, 960];
    let candidateX = midX + (((existing.length % 3) - 1) * 360);
    let candidateY = 740 + Math.floor(existing.length / 3) * 220;
    outer: for (const ry of rowYs) {
      for (const cx of colXs) {
        const occupied = existing.some((w) => Math.abs(w.x - cx) < 220 && Math.abs(w.y - ry) < 200);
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
    const next: BoardDesktopWidget = {
      id: `widget-${Date.now().toString(36)}`,
      kind,
      title,
      x: pos.x,
      y: pos.y,
      width,
      presetId: kind === 'FILTER_STACK' ? this.board().filterPresets[0]?.id ?? null : null,
      criteria: null,
      location: this.board().timelineAppearance?.weatherLocation ?? null,
    };
    this.desktopConfigChange.emit({ widgets: [...existing, next] });
  }

  moveWidget(widget: BoardDesktopWidget, pos: { x: number; y: number }): void {
    const next = this.widgets().map((w) => (w.id === widget.id ? { ...w, x: pos.x, y: pos.y } : w));
    this.desktopConfigChange.emit({ widgets: next });
  }

  updateWidget(patch: Partial<BoardDesktopWidget> & { id: string }): void {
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
    this.desktopConfigChange.emit({ pinnedNoteIds: next });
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
    this.toast.success('Заметка убрана в стопку');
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
      if (x >= w.x - half && x <= w.x + half && y >= w.y - 340 && y <= w.y + 24) {
        return w;
      }
    }
    return null;
  }
}
