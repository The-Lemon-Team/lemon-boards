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
  viewChild,
} from '@angular/core';
import {
  BoardCrossRefView,
  BoardNoteView,
  BoardStyleConfig,
  BoardView,
  CelestialOrbState,
  clampNotePosition,
} from '@lemon/boards-sdk';
import { BoardDragDirective } from '../core/board-drag.directive';
import { boardStyleVars } from '../core/board-style.utils';
import { BoardSceneryComponent } from '../shared/board-scenery.component';
import { BoardCelestialOrbComponent } from './board-celestial-orb.component';
import { BoardNoteCardComponent } from './board-note-card.component';

const PAN_THRESHOLD_PX = 4;
/** Keeps at least a strip of the map reachable when the user pans to an edge. */
const PAN_MARGIN_PX = 24;
const SCROLL_IDLE_MS = 120;
const WHEEL_LINE_PX = 32;
const STAGE_NO_PAN_SELECTOR = 'button, a, input, textarea, select, video, audio, .note-anchor, [data-no-drag]';
const STAGE_NO_CLICK_SELECTOR = '.note-anchor, button, a, input, textarea';

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Fixed-size board surface. Board units are CSS pixels (1:1), so a note card
 * renders at the same size on every screen. Panning and wheel scrolling run
 * outside NgZone via rAF-batched GPU transforms to keep 60+ fps.
 */
@Component({
  selector: 'app-board-canvas',
  standalone: true,
  imports: [BoardNoteCardComponent, BoardDragDirective, BoardSceneryComponent, BoardCelestialOrbComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-canvas.component.html',
})
export class BoardCanvasComponent implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private readonly stageRef = viewChild<ElementRef<HTMLElement>>('boardStage');
  private readonly scaleRef = viewChild<ElementRef<HTMLElement>>('boardScale');
  private readonly surface = viewChild<ElementRef<HTMLElement>>('boardSurface');

  private observer?: ResizeObserver;
  private viewportWidth = 0;
  private viewportHeight = 0;
  private panX = 0;
  private panY = 0;
  private rafId = 0;
  private scrollIdleTimer?: ReturnType<typeof setTimeout>;
  private panGesture: {
    pointerId: number;
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
    moved: boolean;
  } | null = null;
  private suppressNextClick = false;
  private detachStageListeners: (() => void) | null = null;

  readonly board = input.required<BoardView>();
  readonly boardStyle = input<BoardStyleConfig | null>(null);
  readonly nightFactor = input(0);
  readonly hideCelestial = input(false);
  readonly celestialOrb = input<CelestialOrbState | null>(null);
  readonly orbTimeLabel = input('12:00');
  readonly showRays = input(true);
  readonly notes = input.required<BoardNoteView[]>();
  readonly focusedNoteId = input<string | null>(null);
  readonly recentNoteId = input<string | null>(null);
  readonly canPin = input(true);
  readonly canEdit = input(true);
  readonly canDelete = input(true);

  readonly canvasClick = output<{ x: number; y: number; clientX: number; clientY: number }>();
  readonly noteMoved = output<{ note: BoardNoteView; x: number; y: number }>();
  readonly noteActivated = output<string>();
  readonly noteEdit = output<BoardNoteView>();
  readonly noteDelete = output<BoardNoteView>();
  readonly notePin = output<BoardNoteView>();
  readonly noteFavorite = output<BoardNoteView>();
  readonly crossRefClick = output<BoardCrossRefView>();
  readonly tagClick = output<string>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();

  readonly effectiveStyle = computed(() => this.boardStyle() ?? this.board().style);
  readonly styleVars = computed(() => boardStyleVars(this.effectiveStyle()));
  readonly boardWidth = computed(() => this.board().width);
  readonly boardHeight = computed(() => this.board().height);
  readonly pattern = computed(() => this.effectiveStyle().pattern);

  constructor() {
    effect(() => {
      this.boardWidth();
      this.boardHeight();
      this.clampCurrentPan();
      this.applyPanTransform();
    });
  }

  ngAfterViewInit(): void {
    const stage = this.stageRef()?.nativeElement;
    this.ngZone.runOutsideAngular(() => {
      if (typeof ResizeObserver !== 'undefined') {
        this.observer = new ResizeObserver((entries) => {
          const rect = entries[0]?.contentRect;
          if (!rect) return;
          this.viewportWidth = rect.width;
          this.viewportHeight = rect.height;
          this.clampCurrentPan();
          this.applyPanTransform();
        });
        this.observer.observe(this.host.nativeElement);
      }

      if (!stage) return;
      const onPointerDown = (event: PointerEvent) => this.onStagePointerDown(event, stage);
      const onPointerMove = (event: PointerEvent) => this.onStagePointerMove(event, stage);
      const onPointerUp = (event: PointerEvent) => this.onStagePointerUp(event, stage);
      const onWheel = (event: WheelEvent) => this.onWheel(event, stage);
      const onClick = (event: MouseEvent) => this.onStageClick(event);

      stage.addEventListener('pointerdown', onPointerDown);
      stage.addEventListener('pointermove', onPointerMove, { passive: true });
      stage.addEventListener('pointerup', onPointerUp);
      stage.addEventListener('pointercancel', onPointerUp);
      stage.addEventListener('wheel', onWheel, { passive: false });
      stage.addEventListener('click', onClick);

      this.detachStageListeners = () => {
        stage.removeEventListener('pointerdown', onPointerDown);
        stage.removeEventListener('pointermove', onPointerMove);
        stage.removeEventListener('pointerup', onPointerUp);
        stage.removeEventListener('pointercancel', onPointerUp);
        stage.removeEventListener('wheel', onWheel);
        stage.removeEventListener('click', onClick);
      };
    });
    this.applyPanTransform();
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.detachStageListeners?.();
    this.detachStageListeners = null;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.scrollIdleTimer) {
      clearTimeout(this.scrollIdleTimer);
      this.scrollIdleTimer = undefined;
    }
  }

  /** Returns the fixed map to its centered position (board change / reset). */
  resetView(): void {
    this.setPan(0, 0, true);
  }

  /** Pans the map so a note sits near the middle of the viewport (pinned tray, focus). */
  centerOnNote(note: BoardNoteView): void {
    const board = this.board();
    this.setPan(board.width / 2 - note.x, board.height / 2 - note.y + 80, true);
  }

  private panLimits(): { x: number; y: number } {
    const boardWidth = this.boardWidth();
    const boardHeight = this.boardHeight();
    const width = this.viewportWidth;
    const height = this.viewportHeight;
    return {
      x: Math.max(0, (boardWidth - width) / 2 + (boardWidth > width ? PAN_MARGIN_PX : 0)),
      y: Math.max(0, (boardHeight - height) / 2 + (boardHeight > height ? PAN_MARGIN_PX : 0)),
    };
  }

  private clampCurrentPan(): void {
    const limits = this.panLimits();
    this.panX = clampValue(this.panX, -limits.x, limits.x);
    this.panY = clampValue(this.panY, -limits.y, limits.y);
  }

  private setPan(x: number, y: number, immediate = false): void {
    const limits = this.panLimits();
    this.panX = clampValue(x, -limits.x, limits.x);
    this.panY = clampValue(y, -limits.y, limits.y);
    if (immediate) {
      this.applyPanTransform();
    } else if (!this.rafId) {
      this.rafId = requestAnimationFrame(() => {
        this.rafId = 0;
        this.applyPanTransform();
      });
    }
  }

  private applyPanTransform(): void {
    const scale = this.scaleRef()?.nativeElement;
    if (!scale) return;
    scale.style.transform = `translate3d(${this.panX}px, ${this.panY}px, 0)`;
  }

  private onStagePointerDown(event: PointerEvent, stage: HTMLElement): void {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest(STAGE_NO_PAN_SELECTOR)) return;
    this.panGesture = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseX: this.panX,
      baseY: this.panY,
      moved: false,
    };
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without an active pointer capture target.
    }
  }

  private onStagePointerMove(event: PointerEvent, stage: HTMLElement): void {
    const gesture = this.panGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.moved && Math.hypot(dx, dy) < PAN_THRESHOLD_PX) return;
    if (!gesture.moved) {
      gesture.moved = true;
      stage.classList.add('is-panning');
    }
    this.setPan(gesture.baseX + dx, gesture.baseY + dy);
  }

  private onStagePointerUp(event: PointerEvent, stage: HTMLElement): void {
    const gesture = this.panGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.moved) this.suppressNextClick = true;
    this.panGesture = null;
    stage.classList.remove('is-panning');
    try {
      if (stage.hasPointerCapture(event.pointerId)) {
        stage.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore if capture was already released.
    }
  }

  private onWheel(event: WheelEvent, stage: HTMLElement): void {
    if (Math.abs(event.deltaX) < 0.5 && Math.abs(event.deltaY) < 0.5) return;
    event.preventDefault();
    const scale = event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? Math.max(320, this.viewportHeight) : 1;
    const rawX = event.deltaX * scale;
    const rawY = event.deltaY * scale;
    const dx = event.shiftKey && Math.abs(rawX) < 0.5 ? rawY : rawX;
    const dy = event.shiftKey && Math.abs(rawX) < 0.5 ? 0 : rawY;

    stage.classList.add('is-scrolling');
    if (this.scrollIdleTimer) clearTimeout(this.scrollIdleTimer);
    this.scrollIdleTimer = setTimeout(() => {
      stage.classList.remove('is-scrolling');
      this.scrollIdleTimer = undefined;
    }, SCROLL_IDLE_MS);

    this.setPan(this.panX - dx, this.panY - dy);
  }

  private onStageClick(event: MouseEvent): void {
    if (this.suppressNextClick) {
      this.suppressNextClick = false;
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest(STAGE_NO_CLICK_SELECTOR)) return;
    const point = this.toBoardPoint(event.clientX, event.clientY);
    if (!point) return;
    this.ngZone.run(() => {
      this.canvasClick.emit({
        x: point.x,
        y: point.y,
        clientX: event.clientX,
        clientY: event.clientY,
      });
    });
  }

  private toBoardPoint(clientX: number, clientY: number): { x: number; y: number } | null {
    const surface = this.surface()?.nativeElement;
    if (!surface) return null;
    const rect = surface.getBoundingClientRect();
    const board = this.board();
    return clampNotePosition({
      x: clientX - rect.left,
      y: clientY - rect.top,
      boardWidth: board.width,
      boardHeight: board.height,
      noteWidth: 280,
    });
  }
}
