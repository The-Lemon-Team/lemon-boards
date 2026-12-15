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
import {
  BOARD_FOLDER_COLOR_PRESETS,
  BOARD_FOLDER_ICON_PRESETS,
  BoardActor,
  BoardFolderView,
  BoardStyleConfig,
  BoardView,
  computeCelestialOrb,
} from '@lemon/boards-sdk';
import { registerRealActorAvatars } from '@lemon/universe-ui';
import { AppThemeService } from '../../core/app-theme.service';
import { BoardsApiService, toErrorMessage } from '../../core/boards-api.service';
import {
  boardPreviewGradient,
  boardStyleVars,
  downloadBoardPoster,
  resolveBoardPosterUrl,
} from '../../core/board-style.utils';
import { ToastService } from '../../core/toast.service';
import { BoardCelestialOrbComponent } from '../../boards/board-celestial-orb.component';
import { BoardCreateModalComponent } from '../../boards/board-create-modal.component';
import { BoardDirectoryCardComponent } from '../../boards/board-directory-card.component';
import { BoardSceneryComponent } from '../../shared/board-scenery.component';

type DirectoryFilter = 'ALL' | 'FAVORITES' | 'PUBLIC' | 'PRIVATE' | 'DIARY';

@Component({
  selector: 'app-boards-directory-page',
  standalone: true,
  imports: [
    BoardCreateModalComponent,
    BoardDirectoryCardComponent,
    BoardCelestialOrbComponent,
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
  readonly appTheme = inject(AppThemeService);
  private readonly boardGrid = viewChild<ElementRef<HTMLElement>>('boardGrid');
  private scrollTimer?: ReturnType<typeof setTimeout>;
  private unlistenScroll?: () => void;
  private readonly togglingFavoriteIds = new Set<string>();

  readonly boards = signal<BoardView[]>([]);
  readonly folders = signal<BoardFolderView[]>([]);
  readonly actors = signal<BoardActor[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly createOpen = signal(false);
  readonly search = signal('');
  readonly filterMode = signal<DirectoryFilter>('ALL');
  /** 'ALL' | '__none__' | folder.id */
  readonly selectedFolderId = signal<string>('ALL');

  // Inline folder editor state
  readonly folderEditorOpen = signal(false);
  readonly editingFolderId = signal<string | null>(null);
  readonly folderDraftName = signal('');
  readonly folderDraftIcon = signal('📁');
  readonly folderDraftColor = signal('#7c3aed');
  readonly savingFolder = signal(false);

  readonly folderIconPresets = BOARD_FOLDER_ICON_PRESETS;
  readonly folderColorPresets = BOARD_FOLDER_COLOR_PRESETS;

  readonly styleVars = computed(() => boardStyleVars(this.appTheme.shellStyle()));
  readonly isDark = this.appTheme.isDark;
  readonly nightFactor = this.appTheme.nightFactor;
  readonly backdropOrb = computed(() => computeCelestialOrb(this.isDark() ? 0 : 720, 0, 24));

  readonly filteredBoards = computed(() => {
    const query = this.search().trim().toLowerCase();
    const filter = this.filterMode();
    const folderFilter = this.selectedFolderId();
    return this.boards().filter((board) => {
      if (folderFilter === '__none__' && board.folderId) return false;
      if (folderFilter !== 'ALL' && folderFilter !== '__none__' && board.folderId !== folderFilter) {
        return false;
      }
      if (filter === 'FAVORITES' && !board.isFavorite) return false;
      if (filter === 'PUBLIC' && board.privacy !== 'PUBLIC') return false;
      if (filter === 'PRIVATE' && board.privacy !== 'PRIVATE') return false;
      if (filter === 'DIARY' && board.boardMode !== 'DIARY' && board.boardKind !== 'TIMELINE') return false;
      if (!query) return true;
      const haystack = `${board.title} ${board.description ?? ''} ${board.slug} ${board.folderName ?? ''}`.toLowerCase();
      return haystack.includes(query);
    });
  });

  readonly folderCounts = computed(() => {
    const counts = new Map<string, number>();
    let uncategorized = 0;
    for (const board of this.boards()) {
      if (board.folderId) {
        counts.set(board.folderId, (counts.get(board.folderId) ?? 0) + 1);
      } else {
        uncategorized += 1;
      }
    }
    return { counts, uncategorized };
  });

  readonly activeFolder = computed(() => {
    const id = this.selectedFolderId();
    if (id === 'ALL' || id === '__none__') return null;
    return this.folders().find((f) => f.id === id) ?? null;
  });

  readonly totals = computed(() => ({
    boards: this.boards().length,
    favoriteBoards: this.boards().filter((board) => board.isFavorite).length,
    notes: this.boards().reduce((sum, board) => sum + board.notesCount, 0),
    pinned: this.boards().reduce((sum, board) => sum + board.pinnedCount, 0),
    favorites: this.boards().reduce((sum, board) => sum + board.favoriteCount, 0),
  }));

  preview = (style: BoardStyleConfig): string =>
    boardPreviewGradient(this.appTheme.resolveBoardStyle(style));
  cardNightFactor = (style: BoardStyleConfig): number =>
    this.appTheme.resolveBoardStyle(style).isDark ? 1 : 0;
  poster = resolveBoardPosterUrl;

  setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  resetFilters(): void {
    this.search.set('');
    this.filterMode.set('ALL');
    this.selectedFolderId.set('ALL');
  }

  openCreateFolder(): void {
    this.editingFolderId.set(null);
    this.folderDraftName.set('');
    this.folderDraftIcon.set('📁');
    this.folderDraftColor.set('#7c3aed');
    this.folderEditorOpen.set(true);
  }

  openEditFolder(folder: BoardFolderView): void {
    this.editingFolderId.set(folder.id);
    this.folderDraftName.set(folder.name);
    this.folderDraftIcon.set(folder.icon || '📁');
    this.folderDraftColor.set(folder.color || '#7c3aed');
    this.folderEditorOpen.set(true);
  }

  closeFolderEditor(): void {
    this.folderEditorOpen.set(false);
    this.editingFolderId.set(null);
  }

  setFolderDraftName(event: Event): void {
    this.folderDraftName.set((event.target as HTMLInputElement).value);
  }

  async saveFolder(): Promise<void> {
    const name = this.folderDraftName().trim();
    if (!name || this.savingFolder()) return;
    this.savingFolder.set(true);
    try {
      const editId = this.editingFolderId();
      if (editId) {
        const updated = await this.api.updateFolder(editId, {
          name,
          icon: this.folderDraftIcon(),
          color: this.folderDraftColor(),
        });
        this.folders.update((list) => list.map((f) => (f.id === updated.id ? updated : f)));
        this.boards.update((list) =>
          list.map((b) =>
            b.folderId === updated.id
              ? { ...b, folderName: updated.name, folderIcon: updated.icon, folderColor: updated.color }
              : b,
          ),
        );
        this.toast.success(`Папка «${updated.name}» обновлена`);
      } else {
        const created = await this.api.createFolder({
          name,
          icon: this.folderDraftIcon(),
          color: this.folderDraftColor(),
        });
        this.folders.update((list) => [...list, created]);
        this.selectedFolderId.set(created.id);
        this.toast.success(`Папка «${created.name}» создана`);
      }
      this.closeFolderEditor();
    } catch (err) {
      this.toast.error(toErrorMessage(err));
    } finally {
      this.savingFolder.set(false);
    }
  }

  async deleteFolder(folder: BoardFolderView): Promise<void> {
    if (this.savingFolder()) return;
    this.savingFolder.set(true);
    try {
      await this.api.deleteFolder(folder.id);
      this.folders.update((list) => list.filter((f) => f.id !== folder.id));
      this.boards.update((list) =>
        list.map((b) =>
          b.folderId === folder.id
            ? { ...b, folderId: null, folderName: null, folderIcon: null, folderColor: null }
            : b,
        ),
      );
      if (this.selectedFolderId() === folder.id) {
        this.selectedFolderId.set('ALL');
      }
      if (this.editingFolderId() === folder.id) {
        this.closeFolderEditor();
      }
      this.toast.success(`Папка «${folder.name}» удалена (доски сохранены)`);
    } catch (err) {
      this.toast.error(toErrorMessage(err));
    } finally {
      this.savingFolder.set(false);
    }
  }

  async assignBoardFolder(board: BoardView, folderId: string | null): Promise<void> {
    if ((board.folderId ?? null) === folderId) return;
    const prevBoard = board;
    const targetFolder = folderId ? this.folders().find((f) => f.id === folderId) ?? null : null;
    this.boards.update((list) =>
      list.map((item) =>
        item.id === board.id
          ? {
              ...item,
              folderId,
              folderName: targetFolder?.name ?? null,
              folderIcon: targetFolder?.icon ?? null,
              folderColor: targetFolder?.color ?? null,
            }
          : item,
      ),
    );
    try {
      const updated = await this.api.setBoardFolder(board.slug, folderId);
      this.boards.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
      this.toast.success(
        targetFolder
          ? `Доска «${board.title}» → ${targetFolder.icon} ${targetFolder.name}`
          : `Доска «${board.title}» убрана из папки`,
      );
    } catch (err) {
      this.boards.update((list) => list.map((item) => (item.id === board.id ? prevBoard : item)));
      this.toast.error(toErrorMessage(err));
    }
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
      const [boards, folders, actors] = await Promise.all([
        this.api.listBoards(),
        this.api.listFolders().catch(() => [] as BoardFolderView[]),
        this.api.listActors().catch(() => [] as BoardActor[]),
      ]);
      this.boards.set(boards);
      this.folders.set(folders);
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

