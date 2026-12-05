import { Injectable, computed, inject, signal } from '@angular/core';
import {
  BoardActor,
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
  search: string;
}

const DEFAULT_FILTERS: WorkspaceFilters = {
  tag: null,
  actorId: null,
  style: null,
  pinnedOnly: false,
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
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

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
      .filter((note) => note.isPinned)
      .sort((a, b) => (b.pinnedAt || '').localeCompare(a.pinnedAt || '')),
  );

  readonly visibleNotes = computed(() => {
    const filters = this.filters();
    return this.notes()
      .filter((note) => {
        if (note.hiddenAt) return false;
        if (filters.tag && !note.tags.some((tag) => isSameTag(tag, filters.tag!))) return false;
        if (filters.actorId && note.actorId !== filters.actorId) return false;
        if (filters.style && note.style !== filters.style) return false;
        if (filters.pinnedOnly && !note.isPinned) return false;
        if (filters.search) {
          const needle = filters.search.trim().toLowerCase();
          const haystack = `${note.content} ${note.tags.join(' ')} ${note.actorName}`.toLowerCase();
          if (needle && !haystack.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => a.zIndex - b.zIndex);
  });

  readonly tags = computed(() => {
    const counts = new Map<string, number>();
    for (const note of this.notes()) {
      for (const tag of note.tags) {
        const key = tag.toLowerCase();
        const existing = Array.from(counts.keys()).find((item) => item.toLowerCase() === key);
        counts.set(existing ?? tag, (counts.get(existing ?? tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  });

  readonly todoProgress = computed(() => computeTodoProgress(this.notes().flatMap((note) => note.todoItems)));
  readonly mediaCount = computed(() => this.notes().reduce((sum, note) => sum + note.media.length, 0));
  readonly hasActiveFilters = computed(() => {
    const filters = this.filters();
    return Boolean(filters.tag || filters.actorId || filters.style || filters.pinnedOnly || filters.search.trim());
  });
  readonly activeFilterCount = computed(() => {
    const filters = this.filters();
    return [filters.tag, filters.actorId, filters.style, filters.pinnedOnly ? 'pinned' : null].filter(
      Boolean,
    ).length;
  });
  readonly resourceCount = computed(() => {
    const board = this.board();
    if (!board) return 0;
    return Number(board.seasonsEnabled) + Number(board.timelinesEnabled);
  });

  async load(slug: string): Promise<void> {
    this.slug.set(slug);
    this.loading.set(true);
    this.error.set(null);
    this.filters.set({ ...DEFAULT_FILTERS });
    try {
      const [board, notes, actors] = await Promise.all([
        this.api.getBoard(slug),
        this.api.listNotes(slug, { includeHidden: true }),
        this.api.listActors().catch(() => [] as BoardActor[]),
      ]);
      this.board.set(board);
      this.notes.set(notes);
      this.actors.set(actors);
      this.selectedActorId.set(board.defaultActorId ?? actors[0]?.id ?? null);
      void this.loadIntegrations();
    } catch (err) {
      const message = toErrorMessage(err);
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.loading.set(false);
    }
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
    this.filters.update((current) => ({ ...current, ...patch }));
  }

  toggleTag(tag: string): void {
    const current = this.filters().tag;
    this.setFilter({ tag: current && isSameTag(current, tag) ? null : tag });
  }

  resetFilters(): void {
    this.filters.set({ ...DEFAULT_FILTERS });
  }

  selectActor(actorId: string | null): void {
    this.selectedActorId.set(actorId);
  }

  bringToFront(noteId: string): void {
    const top = this.notes().reduce((max, note) => Math.max(max, note.zIndex), 0) + 1;
    this.notes.update((list) =>
      list.map((note) => (note.id === noteId && note.zIndex !== top ? { ...note, zIndex: top } : note)),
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
    const top = this.notes().reduce((max, item) => Math.max(max, item.zIndex), 0) + 1;
    this.notes.update((list) =>
      list.map((item) => (item.id === note.id ? { ...item, x, y, zIndex: top } : item)),
    );
    try {
      const result = await this.api.moveNote(note.id, { x, y, bringToFront: true });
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
    const snapshot = this.notes();
    this.notes.update((list) => list.filter((note) => note.id !== noteId));
    this.refreshCounters();
    try {
      await this.api.deleteNote(noteId);
      this.toast.success('Заметка удалена');
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      this.notes.set(snapshot);
      this.refreshCounters();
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
      const notes = await this.api.listNotes(this.slug(), { includeHidden: true });
      this.notes.set(notes);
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
      this.toast.success('Убрали из дневника');
    } catch (err) {
      this.toast.error(toErrorMessage(err));
    }
  }

  async restoreNote(note: BoardNoteView): Promise<void> {
    try {
      const updated = await this.api.setNoteHidden(note.id, false);
      this.replaceNote(updated);
      this.toast.success('Запись вернулась в дневник');
    } catch (err) {
      this.toast.error(toErrorMessage(err));
    }
  }

  private replaceNote(note: BoardNoteView): void {
    this.notes.update((list) => list.map((item) => (item.id === note.id ? note : item)));
  }

  private refreshCounters(): void {
    const notes = this.notes();
    this.board.update((board) =>
      board
        ? { ...board, notesCount: notes.length, pinnedCount: notes.filter((note) => note.isPinned).length }
        : board,
    );
  }
}

