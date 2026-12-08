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
import { registerRealActorAvatars } from '@lemon/universe-ui';
import { BoardsApiService, toErrorMessage } from '../../core/boards-api.service';
import {
  boardPreviewGradient,
  boardStyleVars,
  downloadBoardPoster,
  resolveBoardPosterUrl,
} from '../../core/board-style.utils';
import { HorizontalDayTimeService } from '../../core/horizontal-daytime.service';
import { ToastService } from '../../core/toast.service';
import { BoardCelestialOrbComponent } from '../../boards/board-celestial-orb.component';
import { BoardCreateModalComponent } from '../../boards/board-create-modal.component';
import { BoardDirectoryCardComponent } from '../../boards/board-directory-card.component';
import { BoardHorizontalDaytimeBarComponent } from '../../boards/board-horizontal-daytime-bar.component';
import { BoardSceneryComponent } from '../../shared/board-scenery.component';

type DirectoryFilter = 'ALL' | 'FAVORITES' | 'PUBLIC' | 'PRIVATE' | 'DIARY';

@Component({
  selector: 'app-boards-directory-page',
  standalone: true,
  imports: [
    BoardCreateModalComponent,
    BoardDirectoryCardComponent,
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
  private readonly togglingFavoriteIds = new Set<string>();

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
      if (filter === 'FAVORITES' && !board.isFavorite) return false;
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
    favoriteBoards: this.boards().filter((board) => board.isFavorite).length,
    notes: this.boards().reduce((sum, board) => sum + board.notesCount, 0),
    pinned: this.boards().reduce((sum, board) => sum + board.pinnedCount, 0),
    favorites: this.boards().reduce((sum, board) => sum + board.favoriteCount, 0),
  }));

  preview = (style: BoardStyleConfig): string =>
    boardPreviewGradient(this.dayTime.resolveStyle(style).style);
  cardNightFactor = (style: BoardStyleConfig): number =>
    this.dayTime.resolveStyle(style).nightFactor;
  poster = resolveBoardPosterUrl;

  setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  resetFilters(): void {
    this.search.set('');
    this.filterMode.set('ALL');
  }

  downloadPoster(board: BoardView): void {
    void downloadBoardPoster(resolveBoardPosterUrl(board.style), board.slug || board.title);
  }

  async toggleFavorite(board: BoardView): Promise<void> {
    if (this.togglingFavoriteIds.has(board.id)) return;
    this.togglingFavoriteIds.add(board.id);
    const next = !board.isFavorite;
    this.boards.update((list) =>
      list.map((item) =>
        item.id === board.id
          ? { ...item, isFavorite: next, favoritedAt: next ? new Date().toISOString() : null }
          : item,
      ),
    );
    try {
      const updated = await this.api.favoriteBoard(board.slug, next);
      this.boards.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
      this.toast.success(next ? 'Доска добавлена в избранное ⭐' : 'Доска убрана из избранного');
    } catch (err) {
      this.boards.update((list) => list.map((item) => (item.id === board.id ? board : item)));
      this.toast.error(toErrorMessage(err));
    } finally {
      this.togglingFavoriteIds.delete(board.id);
    }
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
      registerRealActorAvatars(actors);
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
}

