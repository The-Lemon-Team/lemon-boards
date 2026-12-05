import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { BoardNoteView, BoardView, clampNotePosition } from '@lemon/boards-sdk';
import { BoardDragDirective } from '../core/board-drag.directive';
import { boardStyleVars } from '../core/board-style.utils';
import { BoardSceneryComponent } from '../shared/board-scenery.component';
import { BoardNoteCardComponent } from './board-note-card.component';

const PAN_THRESHOLD_PX = 4;
/** Keeps at least a strip of the map reachable when the user pans to an edge. */
const PAN_MARGIN_PX = 24;

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Fixed-size board surface. Board units are CSS pixels (1:1), so a note card
 * renders at the same size on every screen. The viewport only pans over the
 * bounded map; there is no zoom/fit rescaling.
 */
@Component({
  selector: 'app-board-canvas',
  standalone: true,
  imports: [BoardNoteCardComponent, BoardDragDirective, BoardSceneryComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-canvas.component.html',
})
export class BoardCanvasComponent implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly surface = viewChild<ElementRef<HTMLElement>>('boardSurface');
  private observer?: ResizeObserver;
  private panGesture: { pointerId: number; startX: number; startY: number; baseX: number; baseY: number; moved: boolean } | null =
    null;
  private suppressNextClick = false;

  readonly board = input.required<BoardView>();
  readonly notes = input.required<BoardNoteView[]>();
  readonly focusedNoteId = input<string | null>(null);
  readonly canPin = input(true);
  readonly canEdit = input(true);
  readonly canDelete = input(true);

  readonly canvasClick = output<{ x: number; y: number; clientX: number; clientY: number }>();
  readonly noteMoved = output<{ note: BoardNoteView; x: number; y: number }>();
  readonly noteActivated = output<string>();
  readonly noteEdit = output<BoardNoteView>();
  readonly noteDelete = output<BoardNoteView>();
  readonly notePin = output<BoardNoteView>();
  readonly tagClick = output<string>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();

  private readonly viewport = signal({ width: 0, height: 0 });
  private readonly panX = signal(0);
  private readonly panY = signal(0);
  readonly isPanning = signal(false);

  readonly styleVars = computed(() => boardStyleVars(this.board().style));
  readonly boardWidth = computed(() => this.board().width);
  readonly boardHeight = computed(() => this.board().height);
  readonly pattern = computed(() => this.board().style.pattern);

  private readonly panLimits = computed(() => {
    const { width, height } = this.viewport();
    const boardWidth = this.boardWidth();
    const boardHeight = this.boardHeight();
    return {
      x: Math.max(0, (boardWidth - width) / 2 + (boardWidth > width ? PAN_MARGIN_PX : 0)),
      y: Math.max(0, (boardHeight - height) / 2 + (boardHeight > height ? PAN_MARGIN_PX : 0)),
    };
  });
  readonly viewPan = computed(() => {
    const limits = this.panLimits();
    return {
      x: clampValue(this.panX(), -limits.x, limits.x),
      y: clampValue(this.panY(), -limits.y, limits.y),
    };
  });
  readonly panTransform = computed(() => `translate3d(${this.viewPan().x}px, ${this.viewPan().y}px, 0)`);

  ngAfterViewInit(): void {
    this.observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      this.viewport.set({ width: rect.width, height: rect.height });
    });
    this.observer.observe(this.host.nativeElement);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  /** Returns the fixed map to its centered position (board change / reset). */
  resetView(): void {
    this.panX.set(0);
    this.panY.set(0);
  }

  /** Pans the map so a note sits near the middle of the viewport (pinned tray, focus). */
  centerOnNote(note: BoardNoteView): void {
    const board = this.board();
    this.panX.set(board.width / 2 - note.x);
    this.panY.set(board.height / 2 - note.y + 80);
  }

  onStagePointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, textarea, select, video, audio, .note-anchor, [data-no-drag]')) return;
    const current = this.viewPan();
    this.panGesture = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseX: current.x,
      baseY: current.y,
      moved: false,
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  onStagePointerMove(event: PointerEvent): void {
    const gesture = this.panGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.moved && Math.hypot(dx, dy) < PAN_THRESHOLD_PX) return;
    gesture.moved = true;
    this.isPanning.set(true);
    this.panX.set(gesture.baseX + dx);
    this.panY.set(gesture.baseY + dy);
  }

  onStagePointerUp(event: PointerEvent): void {
    const gesture = this.panGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.moved) this.suppressNextClick = true;
    this.panGesture = null;
    this.isPanning.set(false);
  }

  onWheel(event: WheelEvent): void {
    if (Math.abs(event.deltaX) < 0.5 && Math.abs(event.deltaY) < 0.5) return;
    event.preventDefault();
    const current = this.viewPan();
    const dx = event.shiftKey ? event.deltaY : event.deltaX;
    const dy = event.shiftKey ? 0 : event.deltaY;
    this.panX.set(current.x - dx);
    this.panY.set(current.y - dy);
  }

  onStageClick(event: MouseEvent): void {
    if (this.suppressNextClick) {
      this.suppressNextClick = false;
      return;
    }
    const target = event.target as HTMLElement;
    if (target.closest('.note-anchor, button, a, input, textarea')) return;
    const point = this.toBoardPoint(event.clientX, event.clientY);
    if (!point) return;
    this.canvasClick.emit({
      x: point.x,
      y: point.y,
      clientX: event.clientX,
      clientY: event.clientY,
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
