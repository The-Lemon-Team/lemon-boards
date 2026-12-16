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

  private boardFolderIds(board: BoardView): string[] {
    if (Array.isArray(board.folderIds) && board.folderIds.length > 0) {
      return board.folderIds;
    }
    return board.folderId ? [board.folderId] : [];
  }

  readonly filteredBoards = computed(() => {
    const query = this.search().trim().toLowerCase();
    const filter = this.filterMode();
    const folderFilter = this.selectedFolderId();
    return this.boards().filter((board) => {
      const fIds = this.boardFolderIds(board);
      if (folderFilter === '__none__' && fIds.length > 0) return false;
      if (folderFilter !== 'ALL' && folderFilter !== '__none__' && !fIds.includes(folderFilter)) {
        return false;
      }
      if (filter === 'FAVORITES' && !board.isFavorite) return false;
      if (filter === 'PUBLIC' && board.privacy !== 'PUBLIC') return false;
      if (filter === 'PRIVATE' && board.privacy !== 'PRIVATE') return false;
      if (filter === 'DIARY' && board.boardMode !== 'DIARY' && board.boardKind !== 'TIMELINE') return false;
      if (!query) return true;
      const folderNames = (board.folders ?? []).map((f) => f.name).join(' ');
      const haystack = `${board.title} ${board.description ?? ''} ${board.slug} ${board.folderName ?? ''} ${folderNames}`.toLowerCase();
      return haystack.includes(query);
    });
  });

  readonly folderCounts = computed(() => {
    const counts = new Map<string, number>();
    let uncategorized = 0;
    for (const board of this.boards()) {
      const fIds = this.boardFolderIds(board);
      if (fIds.length > 0) {
        for (const fId of fIds) {
          counts.set(fId, (counts.get(fId) ?? 0) + 1);
        }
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
          list.map((b) => {
            const folders = (b.folders ?? []).map((f) =>
              f.id === updated.id ? { ...f, name: updated.name, icon: updated.icon, color: updated.color } : f,
            );
            const primary = b.folderId === updated.id;
            return primary || folders.some((f) => f.id === updated.id)
              ? {
                  ...b,
                  folders,
                  folderName: primary ? updated.name : b.folderName,
                  folderIcon: primary ? updated.icon : b.folderIcon,
                  folderColor: primary ? updated.color : b.folderColor,
                }
              : b;
          }),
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
        list.map((b) => {
          const nextIds = this.boardFolderIds(b).filter((id) => id !== folder.id);
          const nextFolders = (b.folders ?? []).filter((f) => f.id !== folder.id);
          const first = nextFolders[0] ?? null;
          return {
            ...b,
            folderIds: nextIds,
            folders: nextFolders,
            folderId: first?.id ?? null,
            folderName: first?.name ?? null,
            folderIcon: first?.icon ?? null,
            folderColor: first?.color ?? null,
          };
        }),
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

  async assignBoardFolders(board: BoardView, folderIds: string[]): Promise<void> {
    const uniqueIds = Array.from(new Set(folderIds.map((id) => id.trim()).filter(Boolean)));
    const prevIds = this.boardFolderIds(board);
    if (uniqueIds.length === prevIds.length && uniqueIds.every((id, idx) => id === prevIds[idx])) {
      return;
    }
    const prevBoard = board;
    const allFolders = this.folders();
    const matchedFolders = uniqueIds
      .map((id) => allFolders.find((f) => f.id === id))
      .filter((f): f is BoardFolderView => Boolean(f))
      .map((f) => ({ id: f.id, name: f.name, icon: f.icon, color: f.color }));
    const first = matchedFolders[0] ?? null;
    this.boards.update((list) =>
      list.map((item) =>
        item.id === board.id
          ? {
              ...item,
              folderIds: uniqueIds,
              folders: matchedFolders,
              folderId: first?.id ?? null,
              folderName: first?.name ?? null,
              folderIcon: first?.icon ?? null,
              folderColor: first?.color ?? null,
            }
          : item,
      ),
    );
    try {
      const updated = await this.api.setBoardFolders(board.slug, uniqueIds);
      this.boards.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
      this.toast.success(
        matchedFolders.length > 0
          ? `Доска «${board.title}» → ${matchedFolders.map((f) => `${f.icon} ${f.name}`).join(', ')}`
          : `Доска «${board.title}» убрана из папок`,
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

