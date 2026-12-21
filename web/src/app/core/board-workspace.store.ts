import { Injectable, NgZone, OnDestroy, computed, inject, signal } from '@angular/core';
import { registerRealActorAvatars } from '@lemon/universe-ui';
import {
  BoardActor,
  BoardAttachmentItem,
  BoardDesktopConfig,
  BoardDesktopWidget,
  BoardFilterPreset,
  BoardFilterPresetCriteria,
  BoardMemberInput,
  BoardNoteSort,
  BoardNoteView,
  BoardSatellite,
  BoardView,
  CreateBoardAttachmentInput,
  CreateNoteInput,
  NoteLikeCadence,
  NoteStyle,
  SimpleBoardPlacement,
  SimpleBoardTab,
  TransferNoteInput,
  TransferNoteResult,
  UpdateBoardAttachmentInput,
  UpdateBoardInput,
  UpdateNoteInput,
  canManageBoardMembers,
  canPinNotes,
  canPostToBoard,
  clampNotePosition,
  computeTodoProgress,
  defaultSimpleBoardTab,
  isSameTag,
  normalizeDesktopConfig,
  normalizeSatellites,
  normalizeSimpleBoards,
} from '@lemon/boards-sdk';
import { arrangeGridPlacements, findSmartSlotForNewNote } from './board-columns.utils';
import { sortNotesByMode } from './board-likes.utils';
import {
  BoardIntegrations,
  BoardSeasonsStatus,
  BoardsApiService,
  UploadedMedia,
  toErrorMessage,
} from './boards-api.service';
import { IdentityService } from './identity.service';
import { isBoardPerfEnabled, perfCount, perfMeasure, perfRecordDuration } from './board-perf-monitor.service';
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
  const presetCriteria = criteria as BoardFilterPresetCriteria;
  const requiredTags = Array.from(
    new Set(
      [...(presetCriteria.tags ?? []), ...(criteria.tag ? [criteria.tag] : [])]
        .map((t) => t.trim().replace(/^#+/, ''))
        .filter(Boolean),
    ),
  );
  const excludeTags = (presetCriteria.excludeTags ?? [])
    .map((t) => t.trim().replace(/^#+/, ''))
    .filter(Boolean);
  const hasAny = Boolean(
    requiredTags.length ||
      excludeTags.length ||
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
    if (requiredTags.length) {
      for (const reqTag of requiredTags) {
        if (!note.tags.some((tag) => isSameTag(tag, reqTag))) return false;
      }
    }
    if (excludeTags.length) {
      for (const exTag of excludeTags) {
        if (note.tags.some((tag) => isSameTag(tag, exTag))) return false;
      }
    }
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

const LIVE_POLL_INTERVAL_MS = 12_000;

function isSameNoteSnapshot(a: BoardNoteView, b: BoardNoteView): boolean {
  return (
    a.id === b.id &&
    a.updatedAt === b.updatedAt &&
    a.x === b.x &&
    a.y === b.y &&
    a.zIndex === b.zIndex &&
    a.isPinned === b.isPinned &&
    a.isFavorite === b.isFavorite &&
    a.hiddenAt === b.hiddenAt &&
    a.likesCount === b.likesCount &&
    a.commentsCount === b.commentsCount &&
    a.content === b.content &&
    a.title === b.title &&
    (a.crossRefs?.length ?? 0) === (b.crossRefs?.length ?? 0)
  );
}

function reconcileNotesList(
  prev: readonly BoardNoteView[],
  incoming: BoardNoteView[],
): { changed: boolean; next: BoardNoteView[] } {
  if (prev.length === 0) {
    return { changed: incoming.length > 0, next: incoming };
  }
  const prevById = new Map<string, BoardNoteView>();
  for (const note of prev) prevById.set(note.id, note);

  let changed = prev.length !== incoming.length;
  const next = new Array<BoardNoteView>(incoming.length);
  for (let i = 0; i < incoming.length; i += 1) {
    const item = incoming[i];
    const existing = prevById.get(item.id);
    if (existing && isSameNoteSnapshot(existing, item)) {
      next[i] = existing;
      if (!changed && prev[i] !== existing) changed = true;
    } else {
      next[i] = item;
      changed = true;
    }
  }
  return { changed, next };
}

@Injectable()
export class BoardWorkspaceStore implements OnDestroy {
  private readonly ngZone = inject(NgZone);
  private readonly api = inject(BoardsApiService);
  private readonly toast = inject(ToastService);
  private readonly identity = inject(IdentityService);

  readonly slug = signal('');
  readonly board = signal<BoardView | null>(null);
  readonly allBoards = signal<BoardView[]>([]);
  readonly notes = signal<BoardNoteView[]>([]);
  readonly actors = signal<BoardActor[]>([]);
  readonly seasons = signal<BoardSeasonsStatus | null>(null);
  readonly integrations = signal<BoardIntegrations | null>(null);
  readonly filters = signal<WorkspaceFilters>({ ...DEFAULT_FILTERS });
  readonly noteSort = signal<BoardNoteSort>('canvas');
  readonly likeCadenceFilter = signal<NoteLikeCadence | null>(null);
  readonly selectedActorId = signal<string | null>(null);
  readonly loading = signal(false);
  readonly loadingMore = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly totalNotes = signal(0);
  readonly hasMoreNotes = signal(false);
  readonly lastCreatedNoteId = signal<string | null>(null);
  readonly liveNewNoteIds = signal<string[]>([]);
  readonly livePollingEnabled = signal(true);
  readonly activeSimpleBoardId = signal<string>('main');
  readonly activeCollectionFilterId = signal<string | null>(null);
  readonly canUndoDelete = signal(false);
  private fullLoaded = false;
  private loadMorePromise: Promise<void> | null = null;
  private loadAllPromise: Promise<void> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private pollingInFlight = false;
  private lastNotesEtag: string | null = null;
  private undoStack: DeletedNoteUndoEntry[] = [];
  private readonly restoringIds = new Set<string>();
  private togglingBoardFavorite = false;
  private boardSaveSeq = 0;
  private boardSaveChain: Promise<void> = Promise.resolve();

  readonly selectedActor = computed(() => {
    const id = this.selectedActorId();
    return this.actors().find((actor) => actor.id === id) ?? null;
  });

  readonly isOwnBoard = computed(() => {
    const board = this.board();
    if (!board) return true;
    return !board.ownerProfileId || board.ownerProfileId === this.identity.identity().profileId;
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

  readonly simpleBoards = computed<SimpleBoardTab[]>(() => {
    const board = this.board();
    if (!board) return [];
    const tabs = normalizeSimpleBoards(board.simpleBoards, board.width, board.height);
    if (this.hasMoreNotes()) return tabs;
    const presentIds = new Set(this.notes().map((n) => n.id));
    return tabs.map((tab) => ({
      ...tab,
      pinnedNoteIds: tab.pinnedNoteIds.filter((id) => presentIds.has(id)),
    }));
  });

  readonly activeSimpleBoard = computed<SimpleBoardTab | null>(() => {
    const tabs = this.simpleBoards();
    const id = this.activeSimpleBoardId();
    return tabs.find((tab) => tab.id === id) ?? tabs[0] ?? null;
  });

  readonly favoriteNotes = computed(() =>
    this.notes()
      .filter((note) => note.isFavorite && !note.hiddenAt)
      .sort((a, b) => (b.favoritedAt || '').localeCompare(a.favoritedAt || '')),
  );

  readonly visibleNotes = computed(() =>
    perfMeasure('store.visibleNotes', () => {
      let list = filterNotesByCriteria(this.notes(), this.filters());
      const colId = this.activeCollectionFilterId();
      if (colId) {
        const col = this.simpleBoards().find((tab) => tab.id === colId);
        if (col) {
          const allowed = new Set(col.pinnedNoteIds);
          list = list.filter((note) => allowed.has(note.id));
        }
      }
      const cadence = this.likeCadenceFilter();
      if (cadence) {
        list = list.filter((note) => note.likeCadence === cadence);
      }
      const sort = this.noteSort();
      return sort !== 'canvas' ? sortNotesByMode(list, sort) : list;
    }),
  );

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
      this.activeCollectionFilterId() ||
        filters.tag ||
        filters.actorId ||
        filters.style ||
        filters.pinnedOnly ||
        filters.favoriteOnly ||
        filters.search.trim(),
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
    this.lastNotesEtag = null;
    this.clearUndoStack();
    try {
      if (loadAll) {
        const [board, page, actors] = await Promise.all([
          this.api.getBoard(slug),
          this.api.listNotesPage(slug, { includeHidden: true }),
          this.api.listActors().catch(() => [] as BoardActor[]),
        ]);
        this.board.set(board);
        this.notes.set(page.notes);
        this.lastNotesEtag = page.etag ?? null;
        this.totalNotes.set(page.notes.length);
        this.hasMoreNotes.set(false);
        this.fullLoaded = true;
        registerRealActorAvatars(actors);
        this.actors.set(actors);
        this.selectedActorId.set(this.resolveDefaultActorId(board, actors));
        this.restoreActiveSimpleBoard(board);
      } else {
        const [board, page, actors] = await Promise.all([
          this.api.getBoard(slug),
          this.api.listNotesPage(slug, { includeHidden: true, limit: 20, offset: 0, sort: 'recent' }),
          this.api.listActors().catch(() => [] as BoardActor[]),
        ]);
        this.board.set(board);
        this.notes.set(page.notes);
        this.lastNotesEtag = page.etag ?? null;
        this.totalNotes.set(page.total);
        this.hasMoreNotes.set(page.hasMore);
        this.fullLoaded = !page.hasMore;
        registerRealActorAvatars(actors);
        this.actors.set(actors);
        this.selectedActorId.set(this.resolveDefaultActorId(board, actors));
        this.restoreActiveSimpleBoard(board);
      }
      void this.loadIntegrations();
      void this.loadAllBoards();
      this.startLivePolling();
    } catch (err) {
      const message = toErrorMessage(err);
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.loading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.stopLivePolling();
  }

  acknowledgeLiveNotes(noteIds?: readonly string[]): void {
    if (!noteIds?.length) {
      this.liveNewNoteIds.set([]);
      return;
    }
    const ack = new Set(noteIds);
    this.liveNewNoteIds.update((list) => list.filter((id) => !ack.has(id)));
  }

  toggleLivePolling(): void {
    const next = !this.livePollingEnabled();
    this.livePollingEnabled.set(next);
    if (next) {
      this.startLivePolling();
    } else {
      this.stopLivePolling();
    }
  }

  private startLivePolling(): void {
    this.stopLivePolling();
    if (typeof window === 'undefined' || !this.livePollingEnabled()) return;
    this.ngZone.runOutsideAngular(() => {
      this.pollTimer = setInterval(() => {
        void this.pollUpdates();
      }, LIVE_POLL_INTERVAL_MS);
    });
  }

  private stopLivePolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async pollUpdates(): Promise<void> {
    if (
      this.pollingInFlight ||
      !this.livePollingEnabled() ||
      !this.slug() ||
      this.loading() ||
      this.busy()
    ) {
      return;
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    this.pollingInFlight = true;
    const pollT0 = isBoardPerfEnabled() ? performance.now() : 0;
    const prevIds = new Set(this.notes().map((n) => n.id));
    try {
      const changed = await this.reloadNotes(true, { useEtag: true });
      if (!changed) {
        if (isBoardPerfEnabled()) {
          perfRecordDuration('poll.tick.304', performance.now() - pollT0, 0);
          perfCount('poll.noNewNotes');
        }
        return;
      }
      const arrived = this.notes()
        .filter((n) => !prevIds.has(n.id))
        .map((n) => n.id);
      if (isBoardPerfEnabled()) {
        const approxBytes = JSON.stringify(this.notes()).length;
        perfRecordDuration('poll.tick', performance.now() - pollT0, approxBytes);
        if (arrived.length === 0) perfCount('poll.noNewNotes');
      }
      if (arrived.length) {
        this.ngZone.run(() => {
          this.liveNewNoteIds.update((current) =>
            Array.from(new Set([...current, ...arrived])).slice(-100),
          );
        });
      }
    } finally {
      this.pollingInFlight = false;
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
    this.noteSort.set('canvas');
    this.likeCadenceFilter.set(null);
    this.activeCollectionFilterId.set(null);
  }

  setNoteSort(sort: BoardNoteSort): void {
    this.noteSort.set(sort);
  }

  setLikeCadenceFilter(cadence: NoteLikeCadence | null): void {
    this.likeCadenceFilter.set(cadence);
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

  async saveDesktopConfig(
    patch: Partial<BoardDesktopConfig>,
    opts?: { silent?: boolean },
  ): Promise<boolean> {
    const board = this.board();
    if (!board) return false;
    const base = normalizeDesktopConfig(board.desktopConfig, board.width, board.height);
    const next: BoardDesktopConfig = {
      ...base,
      ...patch,
    };
    this.board.update((b) => (b ? { ...b, desktopConfig: next } : b));
    return this.saveBoard({ desktopConfig: next }, { silent: opts?.silent ?? true });
  }

  async saveSatellites(
    satellites: BoardSatellite[],
    opts?: { silent?: boolean },
  ): Promise<boolean> {
    const board = this.board();
    if (!board) return false;
    const normalized = normalizeSatellites(satellites, board.width, board.height);
    this.board.update((b) => (b ? { ...b, satellites: normalized } : b));
    return this.saveBoard({ satellites: normalized }, { silent: opts?.silent ?? true });
  }

  private restoreActiveSimpleBoard(board: BoardView): void {
    this.activeCollectionFilterId.set(null);
    const tabs = normalizeSimpleBoards(board.simpleBoards, board.width, board.height);
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(`lemon-boards:simple-board:${board.slug}`);
    } catch {
      saved = null;
    }
    const target = tabs.find((tab) => tab.id === saved) ?? tabs[0];
    if (target) this.activeSimpleBoardId.set(target.id);
  }

  setCollectionFilter(id: string | null): void {
    if (!id) {
      this.activeCollectionFilterId.set(null);
      return;
    }
    if (!this.simpleBoards().some((tab) => tab.id === id)) return;
    this.activeCollectionFilterId.set(id);
    this.selectSimpleBoard(id);
  }

  selectSimpleBoard(id: string): void {
    const board = this.board();
    if (!board) return;
    const tabs = this.simpleBoards();
    if (!tabs.some((tab) => tab.id === id)) return;
    this.activeSimpleBoardId.set(id);
    try {
      localStorage.setItem(`lemon-boards:simple-board:${board.slug}`, id);
    } catch {
      // ignore storage quota errors
    }
  }

  async saveSimpleBoards(tabs: SimpleBoardTab[], opts?: { silent?: boolean }): Promise<boolean> {
    const board = this.board();
    if (!board) return false;
    const normalized = normalizeSimpleBoards(tabs, board.width, board.height);
    this.board.update((b) => (b ? { ...b, simpleBoards: normalized } : b));
    return this.saveBoard({ simpleBoards: normalized }, { silent: opts?.silent ?? true });
  }

  async createSimpleBoard(title: string, icon = '📌'): Promise<SimpleBoardTab | null> {
    const board = this.board();
    const cleanTitle = title.trim().slice(0, 48);
    if (!board || !cleanTitle) return null;
    const current = this.simpleBoards();
    if (current.length >= 16) {
      this.toast.error('Можно создать не более 16 коллекций');
      return null;
    }
    const id = `sb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const base = defaultSimpleBoardTab(board.width, board.height);
    const created: SimpleBoardTab = {
      id,
      title: cleanTitle,
      icon: icon.trim().slice(0, 8) || '📌',
      pinnedNoteIds: [],
      placements: {},
      widgets: base.widgets,
    };
    const ok = await this.saveSimpleBoards([...current, created], { silent: true });
    if (ok) {
      this.selectSimpleBoard(created.id);
      this.toast.success(`Создана коллекция «${created.title}»`);
    }
    return ok ? created : null;
  }

  async createTopSimpleBoard(
    title: string,
    icon: string,
    noteIds: string[],
    criteria?: BoardFilterPresetCriteria | null,
  ): Promise<SimpleBoardTab | null> {
    const board = this.board();
    const cleanTitle = title.trim().slice(0, 48);
    if (!board || !cleanTitle) return null;
    const current = this.simpleBoards();
    if (current.length >= 16) {
      this.toast.error('Можно создать не более 16 коллекций');
      return null;
    }
    const id = `sb-top-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const byId = new Map(this.notes().map((n) => [n.id, n]));
    const pinnedNotes = noteIds
      .map((nid) => byId.get(nid))
      .filter((n): n is BoardNoteView => Boolean(n))
      .slice(0, 24);
    const placements = arrangeGridPlacements(pinnedNotes, board.width, board.height);
    const topWidget: BoardDesktopWidget = {
      id: `widget-top-${Date.now().toString(36)}`,
      kind: 'TOP_LIKED_STACK',
      title: cleanTitle,
      x: Math.round(board.width / 2),
      y: Math.round(Math.min(board.height - 120, Math.max(460, board.height * 0.54))),
      width: 340,
      presetId: null,
      criteria: criteria ?? null,
      location: null,
    };
    const created: SimpleBoardTab = {
      id,
      title: cleanTitle,
      icon: icon.trim().slice(0, 8) || '🏆',
      pinnedNoteIds: pinnedNotes.map((n) => n.id),
      placements,
      widgets: [topWidget],
    };
    const ok = await this.saveSimpleBoards([...current, created], { silent: true });
    if (ok) {
      this.selectSimpleBoard(created.id);
      this.toast.success(`Создан топ в коллекции «${created.title}»`);
    }
    return ok ? created : null;
  }

  async renameSimpleBoard(id: string, title: string, icon?: string): Promise<boolean> {
    const cleanTitle = title.trim().slice(0, 48);
    if (!cleanTitle) return false;
    const next = this.simpleBoards().map((tab) =>
      tab.id === id ? { ...tab, title: cleanTitle, icon: icon?.trim().slice(0, 8) || tab.icon } : tab,
    );
    return this.saveSimpleBoards(next, { silent: true });
  }

  async deleteSimpleBoard(id: string): Promise<boolean> {
    const current = this.simpleBoards();
    if (current.length <= 1) {
      this.toast.error('Должна остаться хотя бы одна коллекция');
      return false;
    }
    const next = current.filter((tab) => tab.id !== id);
    if (this.activeSimpleBoardId() === id && next[0]) {
      this.selectSimpleBoard(next[0].id);
    }
    if (this.activeCollectionFilterId() === id) {
      this.activeCollectionFilterId.set(null);
    }
    const ok = await this.saveSimpleBoards(next, { silent: true });
    if (ok) this.toast.success('Коллекция удалена');
    return ok;
  }

  async toggleNoteOnSimpleBoard(
    note: BoardNoteView,
    simpleBoardId?: string,
    explicitPos?: { x: number; y: number },
  ): Promise<void> {
    const board = this.board();
    if (!board) return;
    const tabs = this.simpleBoards();
    const target = tabs.find((tab) => tab.id === (simpleBoardId ?? this.activeSimpleBoardId())) ?? tabs[0];
    if (!target) return;
    const alreadyPinned = target.pinnedNoteIds.includes(note.id);
    let nextPinned: string[];
    let nextPlacements: Record<string, SimpleBoardPlacement>;

    if (alreadyPinned && !explicitPos) {
      nextPinned = target.pinnedNoteIds.filter((id) => id !== note.id);
      nextPlacements = { ...target.placements };
      delete nextPlacements[note.id];
    } else {
      nextPinned = alreadyPinned ? target.pinnedNoteIds : [...target.pinnedNoteIds, note.id];
      const byId = new Map(this.notes().map((n) => [n.id, n]));
      const pinnedNotes = target.pinnedNoteIds
        .map((id) => {
          const item = byId.get(id);
          if (!item) return null;
          const pos = target.placements[id];
          return pos ? { ...item, x: pos.x, y: pos.y } : item;
        })
        .filter((item): item is BoardNoteView => Boolean(item));
      const rawPos =
        explicitPos ??
        target.placements[note.id] ??
        findSmartSlotForNewNote(board.width, board.height, pinnedNotes, note.style);
      const clamped = clampNotePosition({
        x: rawPos.x,
        y: rawPos.y,
        boardWidth: board.width,
        boardHeight: board.height,
        noteWidth: note.width,
      });
      nextPlacements = { ...target.placements, [note.id]: { x: clamped.x, y: clamped.y } };
    }

    const nextTabs = tabs.map((tab) =>
      tab.id === target.id ? { ...tab, pinnedNoteIds: nextPinned, placements: nextPlacements } : tab,
    );
    await this.saveSimpleBoards(nextTabs, { silent: true });
  }

  async moveNoteOnSimpleBoard(simpleBoardId: string, note: BoardNoteView, x: number, y: number): Promise<void> {
    const board = this.board();
    if (!board) return;
    const clamped = clampNotePosition({
      x,
      y,
      boardWidth: board.width,
      boardHeight: board.height,
      noteWidth: note.width,
    });
    const nextTabs = this.simpleBoards().map((tab) => {
      if (tab.id !== simpleBoardId) return tab;
      const pinnedNoteIds = tab.pinnedNoteIds.includes(note.id)
        ? tab.pinnedNoteIds
        : [...tab.pinnedNoteIds, note.id];
      return {
        ...tab,
        pinnedNoteIds,
        placements: { ...tab.placements, [note.id]: { x: clamped.x, y: clamped.y } },
      };
    });
    await this.saveSimpleBoards(nextTabs, { silent: true });
  }

  async setSimpleBoardNotes(
    simpleBoardId: string,
    pinnedNoteIds: string[],
    placements?: Record<string, SimpleBoardPlacement>,
  ): Promise<boolean> {
    const nextTabs = this.simpleBoards().map((tab) =>
      tab.id === simpleBoardId
        ? {
            ...tab,
            pinnedNoteIds,
            placements: placements ?? tab.placements,
          }
        : tab,
    );
    return this.saveSimpleBoards(nextTabs, { silent: true });
  }

  async saveSimpleBoardWidgets(simpleBoardId: string, widgets: BoardDesktopWidget[]): Promise<boolean> {
    const nextTabs = this.simpleBoards().map((tab) =>
      tab.id === simpleBoardId ? { ...tab, widgets } : tab,
    );
    return this.saveSimpleBoards(nextTabs, { silent: true });
  }

  /**
   * Adds a live reference (noteId) to a target collection without duplicating the parent note,
   * optionally removing it from a source collection in one atomic save.
   */
  async linkNoteToCollection(
    note: BoardNoteView,
    collectionId: string,
    opts?: { pos?: { x: number; y: number }; removeFromCollectionId?: string | null; silent?: boolean },
  ): Promise<'added' | 'moved' | 'exists' | 'error'> {
    const board = this.board();
    if (!board) return 'error';
    const tabs = this.simpleBoards();
    const target = tabs.find((t) => t.id === collectionId);
    if (!target) return 'error';

    const alreadyInTarget = target.pinnedNoteIds.includes(note.id);
    const removeId = opts?.removeFromCollectionId && opts.removeFromCollectionId !== collectionId
      ? opts.removeFromCollectionId
      : null;

    if (alreadyInTarget && !removeId && !opts?.pos) {
      return 'exists';
    }

    const pos = opts?.pos
      ? clampNotePosition({
          x: opts.pos.x,
          y: opts.pos.y,
          boardWidth: board.width,
          boardHeight: board.height,
          noteWidth: note.width,
        })
      : target.placements[note.id] ?? { x: note.x, y: note.y };

    const nextTabs = tabs.map((tab) => {
      if (tab.id === collectionId) {
        const pinnedNoteIds = alreadyInTarget ? tab.pinnedNoteIds : [...tab.pinnedNoteIds, note.id];
        return {
          ...tab,
          pinnedNoteIds,
          placements: { ...tab.placements, [note.id]: { x: pos.x, y: pos.y } },
        };
      }
      if (removeId && tab.id === removeId) {
        const nextPlacements = { ...tab.placements };
        delete nextPlacements[note.id];
        return {
          ...tab,
          pinnedNoteIds: tab.pinnedNoteIds.filter((id) => id !== note.id),
          placements: nextPlacements,
        };
      }
      return tab;
    });

    const ok = await this.saveSimpleBoards(nextTabs, { silent: opts?.silent ?? true });
    if (!ok) return 'error';
    return removeId ? 'moved' : alreadyInTarget ? 'exists' : 'added';
  }

  async unlinkNoteFromCollection(noteId: string, collectionId: string): Promise<boolean> {
    const tabs = this.simpleBoards();
    const target = tabs.find((t) => t.id === collectionId);
    if (!target || !target.pinnedNoteIds.includes(noteId)) return false;
    const nextTabs = tabs.map((tab) => {
      if (tab.id !== collectionId) return tab;
      const nextPlacements = { ...tab.placements };
      delete nextPlacements[noteId];
      return {
        ...tab,
        pinnedNoteIds: tab.pinnedNoteIds.filter((id) => id !== noteId),
        placements: nextPlacements,
      };
    });
    return this.saveSimpleBoards(nextTabs, { silent: true });
  }

  async addNoteToManualStack(opts: {
    source: 'board' | 'desktop';
    widgetId: string;
    noteId: string;
    simpleBoardId?: string;
  }): Promise<boolean> {
    const board = this.board();
    if (!board) return false;
    if (opts.source === 'desktop') {
      const cfg = normalizeDesktopConfig(board.desktopConfig, board.width, board.height);
      const nextWidgets = cfg.widgets.map((w) => {
        if (w.id !== opts.widgetId || w.kind !== 'MANUAL_STACK') return w;
        const ids = w.noteIds ?? [];
        if (ids.includes(opts.noteId)) return w;
        return { ...w, noteIds: [opts.noteId, ...ids] };
      });
      return this.saveDesktopConfig({ widgets: nextWidgets });
    }
    const targetTabId = opts.simpleBoardId ?? this.activeSimpleBoardId();
    const tab = this.simpleBoards().find((t) => t.id === targetTabId);
    if (!tab) return false;
    const nextWidgets = tab.widgets.map((w) => {
      if (w.id !== opts.widgetId || w.kind !== 'MANUAL_STACK') return w;
      const ids = w.noteIds ?? [];
      if (ids.includes(opts.noteId)) return w;
      return { ...w, noteIds: [opts.noteId, ...ids] };
    });
    return this.saveSimpleBoardWidgets(tab.id, nextWidgets);
  }

  async removeNoteFromManualStack(opts: {
    source: 'board' | 'desktop';
    widgetId: string;
    noteId: string;
    simpleBoardId?: string;
  }): Promise<boolean> {
    const board = this.board();
    if (!board) return false;
    if (opts.source === 'desktop') {
      const cfg = normalizeDesktopConfig(board.desktopConfig, board.width, board.height);
      const nextWidgets = cfg.widgets.map((w) => {
        if (w.id !== opts.widgetId || w.kind !== 'MANUAL_STACK') return w;
        return { ...w, noteIds: (w.noteIds ?? []).filter((id) => id !== opts.noteId) };
      });
      return this.saveDesktopConfig({ widgets: nextWidgets });
    }
    const targetTabId = opts.simpleBoardId ?? this.activeSimpleBoardId();
    const tab = this.simpleBoards().find((t) => t.id === targetTabId);
    if (!tab) return false;
    const nextWidgets = tab.widgets.map((w) => {
      if (w.id !== opts.widgetId || w.kind !== 'MANUAL_STACK') return w;
      return { ...w, noteIds: (w.noteIds ?? []).filter((id) => id !== opts.noteId) };
    });
    return this.saveSimpleBoardWidgets(tab.id, nextWidgets);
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
    this.identity.setPreferredActorId(actorId);
  }

  private resolveDefaultActorId(board: BoardView, actors: BoardActor[]): string | null {
    const preferred = this.identity.preferredActorId();
    if (preferred && actors.some((a) => a.id === preferred)) {
      return preferred;
    }
    const profileName = this.identity.profileName().trim().toLowerCase();
    const profileId = this.identity.identity().profileId.trim().toLowerCase();
    const matchedByIdentity = actors.find(
      (a) =>
        a.id.toLowerCase() === profileId ||
        a.handle.toLowerCase() === profileName ||
        a.name.trim().toLowerCase() === profileName,
    );
    if (matchedByIdentity) {
      return matchedByIdentity.id;
    }
    return board.defaultActorId ?? actors[0]?.id ?? null;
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

  async createNote(
    input: CreateNoteInput,
    opts?: { pinToSimpleBoardIds?: string[] },
  ): Promise<BoardNoteView | null> {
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
      if (opts?.pinToSimpleBoardIds?.length) {
        const board = this.board();
        if (board) {
          const ids = new Set(opts.pinToSimpleBoardIds);
          const nextTabs = this.simpleBoards().map((tab) => {
            if (!ids.has(tab.id)) return tab;
            const pinnedNoteIds = tab.pinnedNoteIds.includes(note.id)
              ? tab.pinnedNoteIds
              : [...tab.pinnedNoteIds, note.id];
            return {
              ...tab,
              pinnedNoteIds,
              placements: { ...tab.placements, [note.id]: { x: note.x, y: note.y } },
            };
          });
          void this.saveSimpleBoards(nextTabs, { silent: true });
        }
      }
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

  async loadAllBoards(): Promise<void> {
    try {
      const list = await this.api.listBoards(false);
      this.allBoards.set(list);
    } catch {
      // Non-critical list refresh; ignore transient background failures.
    }
  }

  async transferNote(
    note: BoardNoteView,
    input: TransferNoteInput,
    targetLabel?: string,
  ): Promise<TransferNoteResult | null> {
    if (!this.canPost()) {
      this.toast.error('Нет прав на изменение заметок этой доски');
      return null;
    }
    this.busy.set(true);
    try {
      const res = await this.api.transferNote(note.id, input);
      const currentSlug = this.slug();
      if (res.removedFromSource && res.sourceBoardSlug === currentSlug) {
        this.notes.update((list) => list.filter((n) => n.id !== note.id));
        this.totalNotes.update((n) => Math.max(0, n - 1));
        this.board.update((b) => {
          if (!b) return b;
          const nextDesktop = normalizeDesktopConfig(b.desktopConfig, b.width, b.height);
          const nextTabs = normalizeSimpleBoards(b.simpleBoards, b.width, b.height).map((tab) => {
            const placements = { ...tab.placements };
            delete placements[note.id];
            return {
              ...tab,
              pinnedNoteIds: tab.pinnedNoteIds.filter((id) => id !== note.id),
              placements,
            };
          });
          return {
            ...b,
            notesCount: Math.max(0, b.notesCount - 1),
            desktopConfig: {
              ...nextDesktop,
              pinnedNoteIds: nextDesktop.pinnedNoteIds.filter((id) => id !== note.id),
            },
            simpleBoards: nextTabs,
          };
        });
        this.refreshCounters();
      } else if (res.targetBoardSlug === currentSlug) {
        const board = await this.api.getBoard(currentSlug);
        this.board.set(board);
        if (res.mode === 'copy') {
          this.notes.update((list) => (list.some((n) => n.id === res.note.id) ? list : [...list, res.note]));
          this.totalNotes.update((n) => n + 1);
        } else {
          this.replaceNote(res.note);
        }
        this.refreshCounters();
      }
      void this.loadAllBoards();
      const label = targetLabel ? `«${targetLabel}»` : res.targetBoardSlug;
      if (res.mode === 'move') {
        this.toast.success(`Сообщение перенесено в ${label}`);
      } else {
        this.toast.success(
          `Сообщение скопировано в ${label}${res.parentLinkCreated ? ' со связью на родителя' : ''}`,
        );
      }
      return res;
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

  async saveBoard(patch: UpdateBoardInput, opts?: { silent?: boolean }): Promise<boolean> {
    const slug = this.slug();
    if (!slug) return false;
    const seq = ++this.boardSaveSeq;
    const run = async (): Promise<boolean> => {
      if (!opts?.silent) this.busy.set(true);
      try {
        const board = await this.api.updateBoard(slug, patch);
        if (seq === this.boardSaveSeq && this.slug() === slug) {
          this.board.set(board);
          this.refreshCounters();
        }
        if (!opts?.silent) {
          void this.loadIntegrations();
          this.toast.success('Доска обновлена');
        }
        return true;
      } catch (err) {
        this.toast.error(toErrorMessage(err));
        return false;
      } finally {
        if (!opts?.silent) this.busy.set(false);
      }
    };
    const next = this.boardSaveChain.then(run, run);
    this.boardSaveChain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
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

  async addBoardAttachment(
    file: File,
    opts?: { title?: string; description?: string; category?: string; pinned?: boolean },
  ): Promise<BoardAttachmentItem | null> {
    if (!this.canPost()) {
      this.toast.error('Нет прав прикреплять файлы к этой доске');
      return null;
    }
    const slug = this.slug();
    if (!slug) return null;
    this.busy.set(true);
    try {
      const uploaded = await this.api.uploadMedia(file, opts?.title || file.name);
      const input: CreateBoardAttachmentInput = {
        mediaAssetId: uploaded.mediaAssetId,
        url: uploaded.url,
        thumbnailUrl: uploaded.thumbnailUrl,
        filename: uploaded.filename || file.name,
        mimeType: uploaded.mimeType || file.type || null,
        sizeBytes: uploaded.sizeBytes ?? file.size,
        kind: uploaded.kind,
        title: opts?.title?.trim() || null,
        description: opts?.description?.trim() || null,
        category: opts?.category?.trim() || null,
        pinned: Boolean(opts?.pinned),
      };
      const updated = await this.api.addBoardAttachment(slug, input);
      this.board.set(updated);
      this.toast.success(`Файл «${input.filename}» закреплён за доской`);
      return updated.attachments[0] ?? null;
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  async updateBoardAttachment(attachmentId: string, patch: UpdateBoardAttachmentInput): Promise<boolean> {
    if (!this.canPost()) {
      this.toast.error('Нет прав изменять файлы этой доски');
      return false;
    }
    try {
      const updated = await this.api.updateBoardAttachment(this.slug(), attachmentId, patch);
      this.board.set(updated);
      return true;
    } catch (err) {
      this.toast.error(toErrorMessage(err));
      return false;
    }
  }

  async removeBoardAttachment(attachmentId: string): Promise<boolean> {
    if (!this.canPost()) {
      this.toast.error('Нет прав удалять файлы с этой доски');
      return false;
    }
    try {
      const updated = await this.api.removeBoardAttachment(this.slug(), attachmentId);
      this.board.set(updated);
      this.toast.success('Файл откреплён от доски');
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

  async reloadNotes(silent = false, opts?: { useEtag?: boolean }): Promise<boolean> {
    try {
      const ifNoneMatch = opts?.useEtag ? this.lastNotesEtag : null;
      if (this.hasMoreNotes()) {
        const page = await this.api.listNotesPage(
          this.slug(),
          {
            includeHidden: true,
            limit: Math.max(20, this.notes().length),
            offset: 0,
            sort: 'recent',
          },
          { ifNoneMatch },
        );
        if (page.notModified) return false;
        this.lastNotesEtag = page.etag ?? null;
        const { changed, next } = reconcileNotesList(this.notes(), page.notes);
        if (!changed && page.total === this.totalNotes() && page.hasMore === this.hasMoreNotes()) {
          return false;
        }
        this.ngZone.run(() => {
          if (changed) this.notes.set(next);
          if (page.total !== this.totalNotes()) this.totalNotes.set(page.total);
          if (page.hasMore !== this.hasMoreNotes()) this.hasMoreNotes.set(page.hasMore);
          if (!page.hasMore) this.fullLoaded = true;
          this.refreshCounters();
        });
        return changed;
      } else {
        const page = await this.api.listNotesPage(
          this.slug(),
          { includeHidden: true },
          { ifNoneMatch },
        );
        if (page.notModified) return false;
        this.lastNotesEtag = page.etag ?? null;
        const { changed, next } = reconcileNotesList(this.notes(), page.notes);
        if (!changed && page.notes.length === this.totalNotes()) {
          return false;
        }
        this.ngZone.run(() => {
          if (changed) this.notes.set(next);
          if (page.notes.length !== this.totalNotes()) this.totalNotes.set(page.notes.length);
          this.refreshCounters();
        });
        return changed;
      }
    } catch (err) {
      if (!silent) this.toast.error(toErrorMessage(err));
      return false;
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

  applyUpdatedNote(note: BoardNoteView): void {
    this.replaceNote(note);
    this.refreshCounters();
  }

  private replaceNote(note: BoardNoteView): void {
    this.notes.update((list) => list.map((item) => (item.id === note.id ? note : item)));
  }

  private refreshCounters(): void {
    if (this.hasMoreNotes()) return;
    const current = this.board();
    if (!current) return;
    const notes = this.notes();
    let notesCount = 0;
    let pinnedCount = 0;
    let favoriteCount = 0;
    for (const note of notes) {
      if (note.hiddenAt) continue;
      notesCount += 1;
      if (note.isPinned) pinnedCount += 1;
      if (note.isFavorite) favoriteCount += 1;
    }
    if (
      current.notesCount === notesCount &&
      current.pinnedCount === pinnedCount &&
      current.favoriteCount === favoriteCount
    ) {
      return;
    }
    perfCount('store.boardRefChurn');
    this.board.update((board) =>
      board
        ? {
            ...board,
            notesCount,
            pinnedCount,
            favoriteCount,
          }
        : board,
    );
  }
}

