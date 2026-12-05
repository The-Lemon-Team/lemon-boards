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
import { BoardMacroDockComponent, MediaMacroKind } from './board-macro-dock.component';
import { BoardNoteCardComponent } from './board-note-card.component';

@Component({
  selector: 'app-board-canvas',
  standalone: true,
  imports: [BoardNoteCardComponent, BoardDragDirective, BoardSceneryComponent, BoardMacroDockComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-canvas.component.html',
})
export class BoardCanvasComponent implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly surface = viewChild<ElementRef<HTMLElement>>('boardSurface');
  private observer?: ResizeObserver;

  readonly board = input.required<BoardView>();
  readonly notes = input.required<BoardNoteView[]>();
  readonly zoom = input(1);
  readonly focusedNoteId = input<string | null>(null);
  readonly canPin = input(true);
  readonly canEdit = input(true);
  readonly canDelete = input(true);

  readonly canvasClick = output<{ x: number; y: number; clientX: number; clientY: number }>();
  readonly macroPick = output<{ kind: MediaMacroKind; x: number; y: number; clientX: number; clientY: number }>();
  readonly noteMoved = output<{ note: BoardNoteView; x: number; y: number }>();
  readonly noteActivated = output<string>();
  readonly noteEdit = output<BoardNoteView>();
  readonly noteDelete = output<BoardNoteView>();
  readonly notePin = output<BoardNoteView>();
  readonly tagClick = output<string>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();

  private readonly viewport = signal({ width: 0, height: 0 });

  readonly styleVars = computed(() => boardStyleVars(this.board().style));
  readonly fitScale = computed(() => {
    const { width, height } = this.viewport();
    const board = this.board();
    if (width <= 0 || height <= 0) return 1;
    return Math.max(0.15, Math.min(width / board.width, height / board.height));
  });
  /** User zoom is a multiplier over the auto-fit scale: 100% always fits the screen. */
  readonly scale = computed(() => Math.max(0.15, this.fitScale() * this.zoom()));
  readonly scaledWidth = computed(() => Math.round(this.board().width * this.scale()));
  readonly scaledHeight = computed(() => Math.round(this.board().height * this.scale()));
  readonly pattern = computed(() => this.board().style.pattern);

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

  onStageClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest('.note-anchor, button, a, input, textarea, .macro-dock')) return;
    const point = this.toBoardPoint(event.clientX, event.clientY);
    if (!point) return;
    this.canvasClick.emit({
      x: point.x,
      y: point.y,
      clientX: event.clientX,
      clientY: event.clientY,
    });
  }

  onMacro(pick: { kind: MediaMacroKind; event: MouseEvent }): void {
    const point = this.toBoardPoint(pick.event.clientX, pick.event.clientY);
    if (!point) return;
    this.macroPick.emit({
      kind: pick.kind,
      x: point.x,
      y: point.y,
      clientX: pick.event.clientX,
      clientY: pick.event.clientY,
    });
  }

  private toBoardPoint(clientX: number, clientY: number): { x: number; y: number } | null {
    const surface = this.surface()?.nativeElement;
    if (!surface) return null;
    const rect = surface.getBoundingClientRect();
    const board = this.board();
    return clampNotePosition({
      x: (clientX - rect.left) / this.scale(),
      y: (clientY - rect.top) / this.scale(),
      boardWidth: board.width,
      boardHeight: board.height,
      noteWidth: 280,
    });
  }
}
