import { Injectable, computed, inject, signal } from '@angular/core';
import { registerRealActorAvatars } from '@lemon/universe-ui';
import {
  BoardActor,
  BoardDesktopConfig,
  BoardFilterPreset,
  BoardFilterPresetCriteria,
  BoardMemberInput,
  BoardNoteView,
  BoardView,
  CreateNoteInput,
  NoteStyle,
  UpdateBoardInput,
  UpdateNoteInput,
  canManageBoardMembers,
  canPinNotes,
  canPostToBoard,
  computeTodoProgress,
  isSameTag,
} from '@lemon/boards-sdk';
import {
  BoardIntegrations,
  BoardSeasonsStatus,
  BoardsApiService,
  UploadedMedia,
  toErrorMessage,
} from './boards-api.service';
import { IdentityService } from './identity.service';
import { ToastService } from './toast.service';

export interface WorkspaceFilters {
  tag: string | null;
  actorId: string | null;
  style: NoteStyle | null;
  pinnedOnly: boolean;
  favoriteOnly: boolean;
  search: string;
}

interface DeletedNoteUndoEntry {
  note: BoardNoteView;
  index: number;
  boardSlug: string;
  toastId: number;
}

export function filterNotesByCriteria(
  notes: readonly BoardNoteView[],
  criteria: WorkspaceFilters | BoardFilterPresetCriteria,
): BoardNoteView[] {
  const needle = (criteria.search ?? '').trim().toLowerCase();
  const hasAny = Boolean(
    criteria.tag ||
      criteria.actorId ||
      criteria.style ||
      criteria.pinnedOnly ||
      criteria.favoriteOnly ||
      needle,
  );
  if (!hasAny) {
    return notes.filter((note) => !note.hiddenAt);
  }
  return notes.filter((note) => {
    if (note.hiddenAt) return false;
    if (criteria.tag && !note.tags.some((tag) => isSameTag(tag, criteria.tag!))) return false;
    if (criteria.actorId && note.actorId !== criteria.actorId) return false;
    if (criteria.style && note.style !== criteria.style) return false;
    if (criteria.pinnedOnly && !note.isPinned) return false;
    if (criteria.favoriteOnly && !note.isFavorite) return false;
    if (needle) {
      const haystack = `${note.title ?? ''} ${note.content} ${note.tags.join(' ')} ${note.actorName}`.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
}

const DEFAULT_FILTERS: WorkspaceFilters = {
  tag: null,
  actorId: null,
  style: null,
  pinnedOnly: false,
  favoriteOnly: false,
  search: '',
};

@Injectable()
export class BoardWorkspaceStore {
  private readonly api = inject(BoardsApiService);
  private readonly toast = inject(ToastService);
  private readonly identity = inject(IdentityService);

  readonly slug = signal('');
  readonly board = signal<BoardView | null>(null);
  readonly notes = signal<BoardNoteView[]>([]);
  readonly actors = signal<BoardActor[]>([]);
  readonly seasons = signal<BoardSeasonsStatus | null>(null);
  readonly integrations = signal<BoardIntegrations | null>(null);
  readonly filters = signal<WorkspaceFilters>({ ...DEFAULT_FILTERS });
  readonly selectedActorId = signal<string | null>(null);
  readonly loading = signal(false);
  readonly loadingMore = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly totalNotes = signal(0);
  readonly hasMoreNotes = signal(false);
  readonly lastCreatedNoteId = signal<string | null>(null);
  readonly canUndoDelete = signal(false);
  private fullLoaded = false;
  private loadMorePromise: Promise<void> | null = null;
  private loadAllPromise: Promise<void> | null = null;
  private undoStack: DeletedNoteUndoEntry[] = [];
  private readonly restoringIds = new Set<string>();
  private togglingBoardFavorite = false;

  readonly selectedActor = computed(() => {
    const id = this.selectedActorId();
    return this.actors().find((actor) => actor.id === id) ?? null;
  });

  readonly canManage = computed(() => {
    const board = this.board();
    if (!board) return false;
    return canManageBoardMembers(board, this.identity.identity().profileId, board.members, {});
  });

  readonly canPin = computed(() => {
    const board = this.board();
    if (!board) return false;
    return canPinNotes(board, this.identity.identity().profileId, board.members, {});
  });

  readonly canPost = computed(() => {
    const board = this.board();
    if (!board) return false;
    return canPostToBoard(board, this.identity.identity().profileId, board.members, {});
  });

  readonly pinnedNotes = computed(() =>
    this.notes()
      .filter((note) => note.isPinned && !note.hiddenAt)
      .sort((a, b) => (b.pinnedAt || '').localeCompare(a.pinnedAt || '')),
  );

  readonly favoriteNotes = computed(() =>
    this.notes()
      .filter((note) => note.isFavorite && !note.hiddenAt)
      .sort((a, b) => (b.favoritedAt || '').localeCompare(a.favoritedAt || '')),
  );

  readonly visibleNotes = computed(() => filterNotesByCriteria(this.notes(), this.filters()));

  readonly activePresetId = computed(() => {
    const presets = this.board()?.filterPresets ?? [];
    const cur = this.filters();
    for (const preset of presets) {
      const c = preset.criteria;
      if (
        (c.tag ?? null) === cur.tag &&
        (c.actorId ?? null) === cur.actorId &&
        (c.style ?? null) === cur.style &&
        Boolean(c.pinnedOnly) === cur.pinnedOnly &&
        Boolean(c.favoriteOnly) === cur.favoriteOnly &&
        (c.search ?? '').trim() === cur.search.trim()
      ) {
        return preset.id;
      }
    }
    return null;
  });

  readonly tags = computed(() => {
    const counts = new Map<string, { tag: string; count: number }>();
    for (const note of this.notes()) {
      for (const tag of note.tags) {
        const key = tag.toLowerCase();
        const entry = counts.get(key);
        if (entry) {
          entry.count += 1;
        } else {
          counts.set(key, { tag, count: 1 });
        }
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  });

  readonly todoProgress = computed(() => computeTodoProgress(this.notes().flatMap((note) => note.todoItems)));
  readonly mediaCount = computed(() => this.notes().reduce((sum, note) => sum + note.media.length, 0));
  readonly hasActiveFilters = computed(() => {
    const filters = this.filters();
    return Boolean(
      filters.tag || filters.actorId || filters.style || filters.pinnedOnly || filters.favoriteOnly || filters.search.trim(),
    );
  });
  readonly activeFilterCount = computed(() => {
    const filters = this.filters();
    return [
      filters.tag,
      filters.actorId,
      filters.style,
      filters.pinnedOnly ? 'pinned' : null,
      filters.favoriteOnly ? 'favorite' : null,
    ].filter(Boolean).length;
  });
  readonly resourceCount = computed(() => {
    const board = this.board();
    if (!board) return 0;
    return Number(board.seasonsEnabled);
  });

  async load(slug: string, opts?: { loadAll?: boolean }): Promise<void> {
    const loadAll = Boolean(opts?.loadAll);
    this.slug.set(slug);
    this.loading.set(true);
    this.loadingMore.set(false);
    this.error.set(null);
    this.lastCreatedNoteId.set(null);
    this.filters.set({ ...DEFAULT_FILTERS });
    this.fullLoaded = loadAll;
    this.hasMoreNotes.set(false);
    this.totalNotes.set(0);
    this.loadMorePromise = null;
    this.loadAllPromise = null;
    this.clearUndoStack();
    try {
      if (loadAll) {
        const [board, notes, actors] = await Promise.all([
          this.api.getBoard(slug),
          this.api.listNotes(slug, { includeHidden: true }),
          this.api.listActors().catch(() => [] as BoardActor[]),
        ]);
        this.board.set(board);
        this.notes.set(notes);
        this.totalNotes.set(notes.length);
        this.hasMoreNotes.set(false);
        this.fullLoaded = true;
        registerRealActorAvatars(actors);
        this.actors.set(actors);
        this.selectedActorId.set(board.defaultActorId ?? actors[0]?.id ?? null);
      } else {
        const [board, page, actors] = await Promise.all([
          this.api.getBoard(slug),
          this.api.listNotesPage(slug, { includeHidden: true, limit: 20, offset: 0, sort: 'recent' }),
          this.api.listActors().catch(() => [] as BoardActor[]),
        ]);
        this.board.set(board);
        this.notes.set(page.notes);
        this.totalNotes.set(page.total);
        this.hasMoreNotes.set(page.hasMore);
        this.fullLoaded = !page.hasMore;
        registerRealActorAvatars(actors);
        this.actors.set(actors);
        this.selectedActorId.set(board.defaultActorId ?? actors[0]?.id ?? null);
      }
      void this.loadIntegrations();
    } catch (err) {
      const message = toErrorMessage(err);
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.loading.set(false);
    }
  }

  async loadMoreNotes(pageSize = 25): Promise<void> {
    if (this.fullLoaded || !this.hasMoreNotes() || !this.slug()) return;
    if (this.loadMorePromise) return this.loadMorePromise;
    this.loadingMore.set(true);
    const task = (async () => {
      try {
        const page = await this.api.listNotesPage(this.slug(), {
          includeHidden: true,
          limit: pageSize,
          offset: this.notes().length,
          sort: 'recent',
        });
        this.notes.update((current) => {
          const seen = new Set(current.map((item) => item.id));
          const merged = [...current];
          for (const item of page.notes) {
            if (!seen.has(item.id)) merged.push(item);
          }
          return merged;
        });
        this.totalNotes.set(Math.max(page.total, this.notes().length));
        this.hasMoreNotes.set(page.hasMore);
        if (!page.hasMore) this.fullLoaded = true;
      } catch (err) {
        this.toast.error(toErrorMessage(err));
      } finally {
        this.loadingMore.set(false);
        this.loadMorePromise = null;
      }
    })();
    this.loadMorePromise = task;
    return task;
  }

  async ensureAllNotesLoaded(): Promise<void> {
    if (this.fullLoaded || !this.hasMoreNotes() || !this.slug()) return;
    if (this.loadAllPromise) return this.loadAllPromise;
    const task = (async () => {
      try {
        const notes = await this.api.listNotes(this.slug(), { includeHidden: true });
        this.notes.set(notes);
        this.totalNotes.set(notes.length);
        this.hasMoreNotes.set(false);
        this.fullLoaded = true;
        this.refreshCounters();
      } catch (err) {
        this.toast.error(toErrorMessage(err));
      } finally {
        this.loadAllPromise = null;
      }
    })();
    this.loadAllPromise = task;
    return task;
  }

  async loadSeasons(): Promise<void> {
    try {
      this.seasons.set(await this.api.getSeasonsStatus(this.slug()));
    } catch {
      this.seasons.set(null);
    }
  }

  async loadIntegrations(): Promise<void> {
    try {
      const integrations = await this.api.getIntegrations(this.slug());
      this.integrations.set(integrations);
      this.seasons.set(integrations.seasons);
    } catch {
      this.integrations.set(null);
      await this.loadSeasons();
    }
  }

  setFilter(patch: Partial<WorkspaceFilters>): void {
    this.filters.update((current) => {
      const next = { ...current, ...patch };
      const filtering = Boolean(
        next.tag || next.actorId || next.style || next.pinnedOnly || next.favoriteOnly || next.search.trim(),
      );
      if (filtering && this.hasMoreNotes()) {
        void this.ensureAllNotesLoaded();
      }
      return next;
    });
  }

  toggleTag(tag: string): void {
    const current = this.filters().tag;
    this.setFilter({ tag: current && isSameTag(current, tag) ? null : tag });
  }

  resetFilters(): void {
    this.filters.set({ ...DEFAULT_FILTERS });
  }

  applyFilterPreset(preset: BoardFilterPreset | null): void {
    if (!preset) {
      this.resetFilters();
      return;
    }
    this.setFilter({
      tag: preset.criteria.tag ?? null,
      actorId: preset.criteria.actorId ?? null,
      style: preset.criteria.style ?? null,
      pinnedOnly: Boolean(preset.criteria.pinnedOnly),
      favoriteOnly: Boolean(preset.criteria.favoriteOnly),
      search: preset.criteria.search ?? '',
    });
  }

  async saveFilterPresets(filterPresets: BoardFilterPreset[]): Promise<boolean> {
    return this.saveBoard({ filterPresets });
  }

  async saveDesktopConfig(patch: Partial<BoardDesktopConfig>): Promise<boolean> {
    const board = this.board();
    if (!board) return false;
    const next: BoardDesktopConfig = {
      ...board.desktopConfig,
      ...patch,
    };
    this.board.update((b) => (b ? { ...b, desktopConfig: next } : b));
    return this.saveBoard({ desktopConfig: next });
  }

  async arrangeNotes(moves: Array<{ note: BoardNoteView; x: number; y: number }>): Promise<void> {
    if (!moves.length) return;
    const byId = new Map(moves.map((m) => [m.note.id, m]));
    this.notes.update((list) =>
      list.map((item) => {
        const target = byId.get(item.id);
        return target ? { ...item, x: target.x, y: target.y } : item;
      }),
    );
    const results = await Promise.allSettled(
      moves.map((m) => this.api.moveNote(m.note.id, { x: m.x, y: m.y, bringToFront: false })),
    );
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0) {
      this.toast.error(`Не удалось сохранить координаты для ${failed} карточек`);
    }
  }

  selectActor(actorId: string | null): void {
    this.selectedActorId.set(actorId);
  }

  bringToFront(noteId: string): void {
    const list = this.notes();
    let maxZ = -Infinity;
    let maxCount = 0;
    let target: BoardNoteView | undefined;
    for (const note of list) {
      if (note.zIndex > maxZ) {
        maxZ = note.zIndex;
        maxCount = 1;
      } else if (note.zIndex === maxZ) {
        maxCount += 1;
      }
      if (note.id === noteId) target = note;
    }
    if (!target || (target.zIndex === maxZ && maxCount === 1)) return;
    const top = maxZ + 1;
    this.notes.update((curr) =>
      curr.map((note) => (note.id === noteId ? { ...note, zIndex: top } : note)),
    );
  }

  async createNote(input: CreateNoteInput): Promise<BoardNoteView | null> {
    if (!this.canPost()) {
      this.toast.error('Нет прав на добавление заметок');
      return null;
    }
    this.busy.set(true);
    try {
      const note = await this.api.createNote(this.slug(), {
        ...input,
        actorId: input.actorId ?? this.selectedActorId() ?? undefined,
        workstationUser: input.workstationUser ?? this.identity.workstation(),
      });
      this.notes.update((list) => [...list, note]);
      this.lastCreatedNoteId.set(note.id);
      this.totalNotes.update((n) => n + 1);
      if (this.hasMoreNotes()) {
        this.board.update((b) => (b ? { ...b, notesCount: b.notesCount + 1 } : b));
      }
      this.refreshCounters();
      this.toast.success('Заметка добавлена');
      return note;
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  async updateNote(noteId: string, patch: UpdateNoteInput): Promise<BoardNoteView | null> {
    this.busy.set(true);
    try {
      const note = await this.api.updateNote(noteId, patch);
      this.replaceNote(note);
      this.refreshCounters();
      this.toast.success('Заметка обновлена');
      return note;
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  async moveNote(note: BoardNoteView, x: number, y: number): Promise<void> {
    const before = note;
    let maxZ = 0;
    let maxCount = 0;
    for (const item of this.notes()) {
      if (item.zIndex > maxZ) {
        maxZ = item.zIndex;
        maxCount = 1;
      } else if (item.zIndex === maxZ) {
        maxCount += 1;
      }
    }
    const alreadyTop = note.zIndex === maxZ && maxCount === 1;
    const top = alreadyTop ? maxZ : maxZ + 1;
    this.notes.update((list) =>
      list.map((item) => (item.id === note.id ? { ...item, x, y, zIndex: top } : item)),
    );
    try {
      const result = await this.api.moveNote(note.id, { x, y, bringToFront: true });
      if (result.x === x && result.y === y && result.zIndex === top) return;
      this.notes.update((list) =>
        list.map((item) =>
          item.id === note.id ? { ...item, x: result.x, y: result.y, zIndex: result.zIndex } : item,
        ),
      );
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      this.notes.update((list) => list.map((item) => (item.id === note.id ? before : item)));
    }
  }

  async togglePin(note: BoardNoteView): Promise<void> {
    if (!this.canPin()) {
      this.toast.error('Нет прав закреплять заметки на этой доске');
      return;
    }
    const next = !note.isPinned;
    this.notes.update((list) =>
      list.map((item) =>
        item.id === note.id
          ? { ...item, isPinned: next, pinnedAt: next ? new Date().toISOString() : null }
          : item,
      ),
    );
    this.refreshCounters();
    try {
      const updated = await this.api.pinNote(note.id, next);
      this.replaceNote(updated);
      this.refreshCounters();
      this.toast.success(next ? 'Заметка закреплена' : 'Заметка откреплена');
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      await this.reloadNotes(true);
    }
  }

  async toggleFavorite(note: BoardNoteView): Promise<void> {
    if (!this.canPin()) {
      this.toast.error('Нет прав добавлять заметки в избранное на этой доске');
      return;
    }
    const next = !note.isFavorite;
    this.notes.update((list) =>
      list.map((item) =>
        item.id === note.id
          ? { ...item, isFavorite: next, favoritedAt: next ? new Date().toISOString() : null }
          : item,
      ),
    );
    this.refreshCounters();
    try {
      const updated = await this.api.favoriteNote(note.id, next);
      this.replaceNote(updated);
      this.refreshCounters();
      this.toast.success(next ? 'Добавлено в избранное ⭐' : 'Убрано из избранного');
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      await this.reloadNotes(true);
    }
  }

  async toggleTodo(note: BoardNoteView, todoId: string): Promise<void> {
    const items = note.todoItems.map((item) =>
      item.id === todoId
        ? { ...item, completed: !item.completed, completedAt: !item.completed ? new Date().toISOString() : null }
        : item,
    );
    const optimistic: BoardNoteView = { ...note, todoItems: items, todoStats: computeTodoProgress(items) };
    this.replaceNote(optimistic);
    try {
      const updated = await this.api.toggleTodo(note.id, todoId);
      this.replaceNote(updated);
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      await this.reloadNotes(true);
    }
  }

  async deleteNote(noteId: string): Promise<void> {
    const targetSlug = this.slug();
    const snapshot = this.notes();
    const index = snapshot.findIndex((note) => note.id === noteId);
    const target = index >= 0 ? snapshot[index] : null;
    this.notes.update((list) => list.filter((note) => note.id !== noteId));
    this.refreshCounters();
    try {
      const result = await this.api.deleteNote(noteId);
      if (this.slug() !== targetSlug) return;
      if (result.hidden && target) {
        const hiddenNote: BoardNoteView = { ...target, hiddenAt: new Date().toISOString() };
        this.notes.update((list) => this.insertNoteAt(list, hiddenNote, index));
        this.refreshCounters();
        this.toast.show('Убрали из дневника', 'success', 6000, {
          label: 'Отменить',
          onAction: () => {
            void this.restoreNote(hiddenNote);
          },
        });
        return;
      }
      this.totalNotes.update((n) => Math.max(0, n - 1));
      if (this.hasMoreNotes()) {
        this.board.update((b) => (b ? { ...b, notesCount: Math.max(0, b.notesCount - 1) } : b));
      }
      if (target) {
        const toastId = this.toast.show('Сообщение удалено', 'success', 6000, {
          label: 'Отменить',
          onAction: () => {
            void this.restoreDeletedNote(noteId);
          },
        });
        this.undoStack = [...this.undoStack.slice(-19), { note: target, index, boardSlug: targetSlug, toastId }];
        this.syncUndoState();
      } else {
        this.toast.success('Сообщение удалено');
      }
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      if (this.slug() === targetSlug) {
        this.notes.set(snapshot);
        this.refreshCounters();
      }
    }
  }

  async restoreDeletedNote(noteId: string): Promise<BoardNoteView | null> {
    if (this.restoringIds.has(noteId)) return null;
    const entryIndex = this.undoStack.findIndex((item) => item.note.id === noteId);
    const entry = entryIndex >= 0 ? this.undoStack[entryIndex] : null;
    if (entry) {
      this.undoStack = this.undoStack.filter((_, idx) => idx !== entryIndex);
      this.syncUndoState();
      this.toast.dismiss(entry.toastId);
    }

    const targetSlug = entry?.boardSlug ?? this.slug();
    const snapshot = this.notes();
    const hadOptimistic = Boolean(entry && this.slug() === targetSlug && !snapshot.some((n) => n.id === noteId));
    if (hadOptimistic && entry) {
      this.notes.update((list) => this.insertNoteAt(list, entry.note, entry.index));
      this.totalNotes.update((n) => n + 1);
      if (this.hasMoreNotes()) {
        this.board.update((b) => (b ? { ...b, notesCount: b.notesCount + 1 } : b));
      }
      this.refreshCounters();
    }

    this.restoringIds.add(noteId);
    try {
      const restored = await this.api.restoreDeletedNote(noteId);
      if (this.slug() === targetSlug) {
        const exists = this.notes().some((item) => item.id === restored.id);
        if (exists) {
          this.replaceNote(restored);
        } else {
          this.notes.update((list) => this.insertNoteAt(list, restored, entry?.index ?? list.length));
          this.totalNotes.update((n) => n + 1);
          if (this.hasMoreNotes()) {
            this.board.update((b) => (b ? { ...b, notesCount: b.notesCount + 1 } : b));
          }
        }
        this.refreshCounters();
      }
      this.toast.success('Сообщение восстановлено');
      return restored;
    } catch (err) {
      if (hadOptimistic && this.slug() === targetSlug) {
        this.notes.set(snapshot);
        this.totalNotes.update((n) => Math.max(0, n - 1));
        if (this.hasMoreNotes()) {
          this.board.update((b) => (b ? { ...b, notesCount: Math.max(0, b.notesCount - 1) } : b));
        }
        this.refreshCounters();
      }
      this.toast.error(toErrorMessage(err));
      return null;
    } finally {
      this.restoringIds.delete(noteId);
    }
  }

  async undoLastDelete(): Promise<boolean> {
    const slug = this.slug();
    for (let i = this.undoStack.length - 1; i >= 0; i -= 1) {
      if (this.undoStack[i].boardSlug === slug) {
        const restored = await this.restoreDeletedNote(this.undoStack[i].note.id);
        return Boolean(restored);
      }
    }
    return false;
  }

  async toggleBoardFavorite(): Promise<void> {
    const current = this.board();
    if (!current || this.togglingBoardFavorite) return;
    this.togglingBoardFavorite = true;
    const next = !current.isFavorite;
    this.board.set({
      ...current,
      isFavorite: next,
      favoritedAt: next ? new Date().toISOString() : null,
    });
    try {
      const updated = await this.api.favoriteBoard(current.slug, next);
      if (this.slug() === current.slug) {
        this.board.set(updated);
        this.refreshCounters();
      }
      this.toast.success(next ? 'Доска добавлена в избранное ⭐' : 'Доска убрана из избранного');
    } catch (err) {
      if (this.slug() === current.slug) {
        this.board.set(current);
      }
      this.toast.error(toErrorMessage(err));
    } finally {
      this.togglingBoardFavorite = false;
    }
  }

  async saveBoard(patch: UpdateBoardInput): Promise<boolean> {
    this.busy.set(true);
    try {
      const board = await this.api.updateBoard(this.slug(), patch);
      this.board.set(board);
      this.refreshCounters();
      void this.loadIntegrations();
      this.toast.success('Доска обновлена');
      return true;
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  async addMember(member: BoardMemberInput): Promise<boolean> {
    try {
      await this.api.addMember(this.slug(), member);
      const board = await this.api.getBoard(this.slug());
      this.board.set(board);
      this.toast.success('Участник добавлен');
      return true;
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      return false;
    }
  }

  async removeMember(profileId: string): Promise<boolean> {
    try {
      await this.api.removeMember(this.slug(), profileId);
      const board = await this.api.getBoard(this.slug());
      this.board.set(board);
      this.toast.success('Участник удалён');
      return true;
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      return false;
    }
  }

  async syncSeasons(): Promise<void> {
    this.busy.set(true);
    try {
      const result = await this.api.syncSeasons(this.slug());
      const target = result.mode?.startsWith('TIMELINES') ? 'TimeLines' : 'Lemon Seasons';
      this.toast.success(`${target}: синхронизировано ${result.synced}, ошибок ${result.failed}`);
      await Promise.all([this.loadIntegrations(), this.reloadNotes()]);
    } catch (err) {
      this.toast.error(toErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  uploadMedia(file: File, caption?: string): Promise<UploadedMedia> {
    return this.api.uploadMedia(file, caption);
  }

  async reloadNotes(silent = false): Promise<void> {
    try {
      if (this.hasMoreNotes()) {
        const page = await this.api.listNotesPage(this.slug(), {
          includeHidden: true,
          limit: Math.max(20, this.notes().length),
          offset: 0,
          sort: 'recent',
        });
        this.notes.set(page.notes);
        this.totalNotes.set(page.total);
        this.hasMoreNotes.set(page.hasMore);
        if (!page.hasMore) this.fullLoaded = true;
      } else {
        const notes = await this.api.listNotes(this.slug(), { includeHidden: true });
        this.notes.set(notes);
        this.totalNotes.set(notes.length);
      }
      this.refreshCounters();
    } catch (err) {
      if (!silent) this.toast.error(toErrorMessage(err));
    }
  }

  /** Pull the linked TimeLine into a `TIMELINE` board and refresh the local snapshot. */
  async syncTimelines(silent = false, full = false): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const result = await this.api.syncTimelines(this.slug(), full);
      this.board.set(result.board);
      await this.reloadNotes(true);
      if (silent) return;
      if (result.report.synced) {
        this.toast.success(
          `TimeLines: перенесено ${result.report.imported}, обновлено ${result.report.updated}`,
        );
      } else {
        this.toast.error(`TimeLines: ${result.report.error ?? 'ошибка синхронизации'}`);
      }
    } catch (err) {
      if (!silent) this.toast.error(toErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  async hideNote(note: BoardNoteView): Promise<void> {
    try {
      const updated = await this.api.setNoteHidden(note.id, true);
      this.replaceNote(updated);
      this.refreshCounters();
      this.toast.show('Убрали из дневника', 'success', 6000, {
        label: 'Отменить',
        onAction: () => {
          void this.restoreNote(updated);
        },
      });
    } catch (err) {
      this.toast.error(toErrorMessage(err));
    }
  }

  async restoreNote(note: BoardNoteView): Promise<void> {
    try {
      const updated = await this.api.setNoteHidden(note.id, false);
      this.replaceNote(updated);
      this.refreshCounters();
      this.toast.success('Запись вернулась в дневник');
    } catch (err) {
      this.toast.error(toErrorMessage(err));
    }
  }

  private insertNoteAt(list: BoardNoteView[], note: BoardNoteView, index: number): BoardNoteView[] {
    if (list.some((item) => item.id === note.id)) {
      return list.map((item) => (item.id === note.id ? note : item));
    }
    const clamped = Math.max(0, Math.min(index, list.length));
    return [...list.slice(0, clamped), note, ...list.slice(clamped)];
  }

  private clearUndoStack(): void {
    for (const entry of this.undoStack) {
      this.toast.dismiss(entry.toastId);
    }
    this.undoStack = [];
    this.syncUndoState();
  }

  private syncUndoState(): void {
    const slug = this.slug();
    this.canUndoDelete.set(this.undoStack.some((entry) => entry.boardSlug === slug));
  }

  private replaceNote(note: BoardNoteView): void {
    this.notes.update((list) => list.map((item) => (item.id === note.id ? note : item)));
  }

  private refreshCounters(): void {
    if (this.hasMoreNotes()) return;
    const notes = this.notes();
    this.board.update((board) =>
      board
        ? {
            ...board,
            notesCount: notes.filter((note) => !note.hiddenAt).length,
            pinnedCount: notes.filter((note) => note.isPinned && !note.hiddenAt).length,
            favoriteCount: notes.filter((note) => note.isFavorite && !note.hiddenAt).length,
          }
        : board,
    );
  }
}

