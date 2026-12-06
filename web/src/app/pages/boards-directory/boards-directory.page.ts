import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { BoardActor, BoardStyleConfig, BoardView, computeCelestialOrb } from '@lemon/boards-sdk';
import { BoardsApiService } from '../../core/boards-api.service';
import {
  boardPreviewGradient,
  boardStyleVars,
  downloadBoardPoster,
  initials,
  relativeTime,
  resolveBoardPosterUrl,
} from '../../core/board-style.utils';
import { HorizontalDayTimeService } from '../../core/horizontal-daytime.service';
import { ToastService } from '../../core/toast.service';
import { BoardCelestialOrbComponent } from '../../boards/board-celestial-orb.component';
import { BoardCreateModalComponent } from '../../boards/board-create-modal.component';
import { BoardHorizontalDaytimeBarComponent } from '../../boards/board-horizontal-daytime-bar.component';
import { BoardSceneryComponent } from '../../shared/board-scenery.component';

type DirectoryFilter = 'ALL' | 'PUBLIC' | 'PRIVATE' | 'DIARY';

@Component({
  selector: 'app-boards-directory-page',
  standalone: true,
  imports: [
    BoardCreateModalComponent,
    BoardCelestialOrbComponent,
    BoardHorizontalDaytimeBarComponent,
    BoardSceneryComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './boards-directory.page.html',
})
export class BoardsDirectoryPage implements OnInit, OnDestroy {
  private readonly api = inject(BoardsApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly ngZone = inject(NgZone);
  readonly dayTime = inject(HorizontalDayTimeService);
  private readonly boardGrid = viewChild<ElementRef<HTMLElement>>('boardGrid');
  private scrollTimer?: ReturnType<typeof setTimeout>;
  private unlistenScroll?: () => void;

  readonly boards = signal<BoardView[]>([]);
  readonly actors = signal<BoardActor[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly createOpen = signal(false);
  readonly dayTimeOpen = signal(false);
  readonly search = signal('');
  readonly filterMode = signal<DirectoryFilter>('ALL');

  readonly daySnapshot = this.dayTime.snapshot;
  readonly dayTheme = this.dayTime.appTheme;
  readonly styleVars = computed(() => boardStyleVars(this.dayTheme().style));
  readonly isDark = computed(() => this.dayTheme().style.isDark);
  readonly nightFactor = computed(() => this.dayTheme().nightFactor);
  readonly backdropOrb = computed(() => computeCelestialOrb(this.dayTime.visualMinutes(), 0, 24));

  readonly filteredBoards = computed(() => {
    const query = this.search().trim().toLowerCase();
    const filter = this.filterMode();
    return this.boards().filter((board) => {
      if (filter === 'PUBLIC' && board.privacy !== 'PUBLIC') return false;
      if (filter === 'PRIVATE' && board.privacy !== 'PRIVATE') return false;
      if (filter === 'DIARY' && board.boardMode !== 'DIARY' && board.boardKind !== 'TIMELINE') return false;
      if (!query) return true;
      const haystack = `${board.title} ${board.description ?? ''} ${board.slug}`.toLowerCase();
      return haystack.includes(query);
    });
  });

  readonly totals = computed(() => ({
    boards: this.boards().length,
    notes: this.boards().reduce((sum, board) => sum + board.notesCount, 0),
    pinned: this.boards().reduce((sum, board) => sum + board.pinnedCount, 0),
    favorites: this.boards().reduce((sum, board) => sum + board.favoriteCount, 0),
  }));

  modeBadge(board: BoardView): { icon: string; label: string } {
    if (board.boardKind === 'TIMELINE') return { icon: '🕘', label: 'Mirror' };
    switch (board.boardMode) {
      case 'VERTICAL_TIMELINE':
        return { icon: '🌬️', label: 'Воздух' };
      case 'HORIZONTAL_TIMELINE':
        return { icon: '🌍', label: 'Земля' };
      case 'DIARY':
        return { icon: '📓', label: 'Дневник' };
      default:
        return { icon: '📌', label: 'Простая' };
    }
  }

  preview = (style: BoardStyleConfig): string =>
    boardPreviewGradient(this.dayTime.resolveStyle(style).style);
  cardNightFactor = (style: BoardStyleConfig): number =>
    this.dayTime.resolveStyle(style).nightFactor;
  poster = resolveBoardPosterUrl;
  initials = initials;
  relativeTime = relativeTime;

  setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  resetFilters(): void {
    this.search.set('');
    this.filterMode.set('ALL');
  }

  downloadPoster(event: Event, board: BoardView): void {
    event.stopPropagation();
    void downloadBoardPoster(resolveBoardPosterUrl(board.style), board.slug || board.title);
  }

  async ngOnInit(): Promise<void> {
    this.setupScrollGuard();
    await this.load();
  }

  ngOnDestroy(): void {
    this.unlistenScroll?.();
    if (this.scrollTimer) clearTimeout(this.scrollTimer);
  }

  /** Suppresses card hover hit-testing outside Angular CD while actively scrolling. */
  private setupScrollGuard(): void {
    if (typeof window === 'undefined') return;
    this.ngZone.runOutsideAngular(() => {
      const onScroll = () => {
        const grid = this.boardGrid()?.nativeElement;
        if (!grid) return;
        if (!grid.classList.contains('is-scrolling')) {
          grid.classList.add('is-scrolling');
        }
        if (this.scrollTimer) clearTimeout(this.scrollTimer);
        this.scrollTimer = setTimeout(() => {
          grid.classList.remove('is-scrolling');
        }, 120);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      this.unlistenScroll = () => window.removeEventListener('scroll', onScroll);
    });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [boards, actors] = await Promise.all([
        this.api.listBoards(),
        this.api.listActors().catch(() => [] as BoardActor[]),
      ]);
      this.boards.set(boards);
      this.actors.set(actors);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : String(err));
      this.toast.error(this.error()!);
    } finally {
      this.loading.set(false);
    }
  }

  openBoard(board: BoardView): void {
    void this.router.navigate(['/boards', board.slug]);
  }

  onCreated(board: BoardView): void {
    void this.router.navigate(['/boards', board.slug]);
  }

  onKeydown(event: KeyboardEvent, board: BoardView): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.openBoard(board);
    }
  }
}

