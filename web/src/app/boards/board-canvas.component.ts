import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  BoardCrossRefView,
  BoardNoteView,
  BoardStyleConfig,
  BoardView,
  CelestialOrbState,
  NoteStyle,
} from '@lemon/boards-sdk';
import {
  FRAME_COLUMN_COUNT,
  FramedBoardColumn,
  arrangeNotesInColumns,
  buildFramedColumns,
  coordsForFramedColumn,
} from '../core/board-columns.utils';
import { boardStyleVars, pluralizeRu } from '../core/board-style.utils';
import { BoardSceneryComponent } from '../shared/board-scenery.component';
import { BoardCelestialOrbComponent } from './board-celestial-orb.component';
import { BoardNoteCardComponent } from './board-note-card.component';

const DRAG_THRESHOLD_PX = 5;
const NO_DRAG_SELECTOR = 'button, a, input, textarea, select, video, audio, [data-no-drag]';

export type BoardFrameDensity = 'columns' | 'list';

export interface ColumnAddRequest {
  x: number;
  y: number;
  style?: NoteStyle;
  clientX: number;
  clientY: number;
}

@Component({
  selector: 'app-board-canvas',
  standalone: true,
  imports: [BoardNoteCardComponent, BoardSceneryComponent, BoardCelestialOrbComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-canvas.component.html',
})
export class BoardCanvasComponent implements OnDestroy {
  private readonly ngZone = inject(NgZone);
  private readonly frameScrollRef = viewChild<ElementRef<HTMLElement>>('frameScroll');
  private activeCleanup: (() => void) | null = null;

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
  readonly canReply = input(false);
  readonly canEdit = input(true);
  readonly canDelete = input(true);

  readonly canvasClick = output<{ x: number; y: number; clientX: number; clientY: number }>();
  readonly addInColumn = output<ColumnAddRequest>();
  readonly noteMoved = output<{ note: BoardNoteView; x: number; y: number; style?: NoteStyle }>();
  readonly notesArranged = output<Array<{ note: BoardNoteView; x: number; y: number }>>();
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

  readonly effectiveStyle = computed(() => this.boardStyle() ?? this.board().style);
  readonly styleVars = computed(() => boardStyleVars(this.effectiveStyle()));
  readonly boardWidth = computed(() => this.board().width);
  readonly boardHeight = computed(() => this.board().height);
  readonly pattern = computed(() => this.effectiveStyle().pattern);

  readonly density = signal<BoardFrameDensity>('columns');
  readonly sortByType = signal(false);
  readonly draggingNoteId = signal<string | null>(null);
  readonly dropTargetColId = signal<string | null>(null);

  readonly columns = computed<FramedBoardColumn[]>(() =>
    buildFramedColumns(
      this.notes(),
      this.boardWidth(),
      this.sortByType() ? 'by-type' : 'columns',
      FRAME_COLUMN_COUNT,
    ),
  );
  readonly notesCountLabel = computed(() =>
    pluralizeRu(this.notes().length, 'карточка', 'карточки', 'карточек'),
  );
  readonly columnsCountLabel = computed(() =>
    pluralizeRu(this.columns().length, 'колонка', 'колонки', 'колонок'),
  );

  readonly listNotes = computed(() =>
    [...this.notes()].sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    }),
  );

  ngOnDestroy(): void {
    this.activeCleanup?.();
    this.activeCleanup = null;
  }

  resetView(): void {
    this.frameScrollRef()?.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
  }

  centerOnNote(note: BoardNoteView): void {
    const scroller = this.frameScrollRef()?.nativeElement;
    if (!scroller) return;
    const card = scroller.querySelector<HTMLElement>(`[data-note-id="${note.id}"]`);
    card?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
  }

  toggleDensity(): void {
    this.density.update((d) => (d === 'columns' ? 'list' : 'columns'));
  }

  toggleSortByType(): void {
    this.sortByType.update((v) => !v);
    if (this.density() === 'list') this.density.set('columns');
  }

  arrangeCurrent(): void {
    const mode = this.sortByType() ? 'by-type' : 'grid';
    const { moves } = arrangeNotesInColumns(this.notes(), this.boardWidth(), this.boardHeight(), mode);
    if (moves.length) this.notesArranged.emit(moves);
  }

  onAddInColumn(col: FramedBoardColumn, event: MouseEvent): void {
    const pos = coordsForFramedColumn(
      col.index,
      col.notes.length,
      this.boardWidth(),
      this.boardHeight(),
      this.columns().length,
    );
    this.addInColumn.emit({
      x: pos.x,
      y: pos.y,
      style: col.style,
      clientX: event.clientX,
      clientY: event.clientY,
    });
  }

  onCardPointerDown(event: PointerEvent, note: BoardNoteView): void {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest(NO_DRAG_SELECTOR)) return;

    const cardEl = event.currentTarget as HTMLElement;
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    let dragging = false;
    let dx = 0;
    let dy = 0;
    let rafId = 0;

    this.activeCleanup?.();

    const findColUnderPointer = (cx: number, cy: number): FramedBoardColumn | null => {
      const elements = document.elementsFromPoint(cx, cy);
      for (const el of elements) {
        const colEl = (el as HTMLElement).closest<HTMLElement>('[data-frame-col-id]');
        if (colEl) {
          const id = colEl.dataset['frameColId'];
          const found = this.columns().find((c) => c.id === id);
          if (found) return found;
        }
      }
      return null;
    };

    const applyPreview = () => {
      rafId = 0;
      cardEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.02)`;
    };

    this.ngZone.runOutsideAngular(() => {
      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        dx = moveEvent.clientX - startX;
        dy = moveEvent.clientY - startY;
        if (!dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        if (!dragging) {
          dragging = true;
          cardEl.classList.add('is-dragging');
          this.ngZone.run(() => this.draggingNoteId.set(note.id));
        }
        if (!rafId) rafId = requestAnimationFrame(applyPreview);
        const col = findColUnderPointer(moveEvent.clientX, moveEvent.clientY);
        const nextId = col?.id ?? null;
        if (nextId !== this.dropTargetColId()) {
          this.ngZone.run(() => this.dropTargetColId.set(nextId));
        }
      };

      const finish = (upEvent: PointerEvent, cancelled: boolean) => {
        if (upEvent.pointerId !== pointerId) return;
        cleanup();
        if (cancelled) return;
        if (!dragging) {
          this.ngZone.run(() => {
            this.noteActivated.emit(note.id);
            this.noteInspect.emit(note);
          });
          return;
        }
        const targetCol = findColUnderPointer(upEvent.clientX, upEvent.clientY);
        if (!targetCol) return;
        const pos = coordsForFramedColumn(
          targetCol.index,
          targetCol.notes.length,
          this.boardWidth(),
          this.boardHeight(),
          this.columns().length,
        );
        this.ngZone.run(() => {
          this.noteMoved.emit({
            note,
            x: pos.x,
            y: pos.y,
            style: this.sortByType() ? targetCol.style : undefined,
          });
        });
      };

      const onUp = (upEvent: PointerEvent) => finish(upEvent, false);
      const onCancel = (cancelEvent: PointerEvent) => finish(cancelEvent, true);

      const cleanup = () => {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        cardEl.classList.remove('is-dragging');
        cardEl.style.transform = '';
        this.ngZone.run(() => {
          this.draggingNoteId.set(null);
          this.dropTargetColId.set(null);
        });
        if (this.activeCleanup === cleanup) this.activeCleanup = null;
      };

      this.activeCleanup = cleanup;
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    });
  }
}
