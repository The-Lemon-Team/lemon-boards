import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import {
  BoardCrossRefView,
  BoardFilterPreset,
  BoardNoteView,
  CreateNoteInput,
  NoteStyle,
  UpdateBoardAttachmentInput,
  UpdateBoardInput,
  UpdateNoteInput,
  computeCelestialOrb,
  normalizeDesktopConfig,
  normalizeSimpleBoards,
} from '@lemon/boards-sdk';
import type { StackCreateNoteRequest, StackFolderOpenRequest } from '../../boards/board-desktop-widget.component';
import type { BoardAttachmentUploadEvent } from '../../boards/board-files-widget.component';
import type { HorizontalAddRequest, TimelineInspectRequest } from '../../boards/board-horizontal-timeline.component';
import type { BoardMacroKind } from '../../boards/board-macro-dock.component';
import type { BoardHeaderPanel, BoardStatsView } from '../../boards/board-topbar.component';
import { BoardWorkspaceHudComponent, WorkspaceHudMetrics } from '../../boards/board-workspace-hud.component';
import { BoardWorkspaceModalsComponent, StackFolderModalData } from '../../boards/board-workspace-modals.component';
import { BoardWorkspaceStageComponent } from '../../boards/board-workspace-stage.component';
import {
  CollectionPullPromptModalComponent,
  CollectionPullPromptRequest,
  CollectionPullPromptResult,
} from '../../boards/collection-pull-prompt-modal.component';
import type { ComposerPoint, QuickNoteSubmitEvent } from '../../boards/quick-note-composer.component';
import { AppThemeService } from '../../core/app-theme.service';
import { BoardCommentsUiService } from '../../core/board-comments-ui.service';
import { BoardDragDropService, TrashDropRequest } from '../../core/board-drag-drop.service';
import { BoardLikesUiService } from '../../core/board-likes-ui.service';
import type { NoteTransferDecision } from '../../boards/note-transfer-modal.component';
import { persistBoardHeaderLayout, readBoardHeaderLayout } from '../../core/board-chrome';
import { findSmartSlotForNewNote } from '../../core/board-columns.utils';
import { boardStyleVars } from '../../core/board-style.utils';
import { BoardViewMode, isBoardViewMode, persistBoardViewMode, readBoardViewMode } from '../../core/board-view-mode';
import { BoardWorkspaceStore, filterNotesByCriteria } from '../../core/board-workspace.store';
import {
  BoardChatSendEvent,
  ComposerPrefill,
  EMPTY_PREFILL,
  InspectModalPayload,
  InspectedModalData,
  MACRO_PREFILL,
  buildCenterComposerRequest,
  buildChatNoteInput,
  dispatchWorkspaceShortcut,
  prefillFromActiveFilters,
} from '../../core/board-workspace.types';
import { HorizontalDayTimeService } from '../../core/horizontal-daytime.service';
import { ToastService } from '../../core/toast.service';
import { QuestsBoardStore } from '../../quests/quests-board.store';
import type { GlobeAssignGeoRequest, GlobeCreateNoteRequest } from '../../lab/globe/board-globe-view.component';

@Component({
  selector: 'app-board-workspace-page',
  standalone: true,
  imports: [
    RouterLink,
    BoardWorkspaceHudComponent,
    BoardWorkspaceStageComponent,
    BoardWorkspaceModalsComponent,
    CollectionPullPromptModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [BoardWorkspaceStore, BoardLikesUiService, BoardCommentsUiService, BoardDragDropService],
  host: {
    '(document:keydown)': 'onDocumentKeydown($event)',
  },
  templateUrl: './board-workspace.page.html',
})
export class BoardWorkspacePage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly stage = viewChild(BoardWorkspaceStageComponent);
  private subscription?: Subscription;
  private focusTimer?: ReturnType<typeof setTimeout>;
  private loadedSlug: string | null = null;

  readonly store = inject(BoardWorkspaceStore);
  private readonly questsStore = inject(QuestsBoardStore);
  private lastQuestsNoteVer = 0;
  readonly likesUi = inject(BoardLikesUiService);
  readonly commentsUi = inject(BoardCommentsUiService);
  readonly dnd = inject(BoardDragDropService);
  readonly appTheme = inject(AppThemeService);
  readonly dayTime = inject(HorizontalDayTimeService);
  readonly hudMetrics = signal<WorkspaceHudMetrics>({ topClear: 180, headerClear: 110, bottomClear: 220 });
  readonly composerPoint = signal<ComposerPoint | null>(null);
  readonly composerPrefill = signal<ComposerPrefill>(EMPTY_PREFILL);
  readonly pendingManualStackTarget = signal<{ source: 'board' | 'desktop'; widgetId: string; simpleBoardId?: string } | null>(null);
  readonly pendingCollectionLinkId = signal<string | null>(null);
  readonly collectionPullPrompt = signal<CollectionPullPromptRequest | null>(null);
  readonly replyingNote = signal<BoardNoteView | null>(null);
  readonly editingNote = signal<BoardNoteView | null>(null);
  readonly inspectPayload = signal<InspectModalPayload | null>(null);
  readonly folderModalRequest = signal<StackFolderOpenRequest | null>(null);
  readonly settingsOpen = signal(false);
  readonly viewMode = signal<BoardViewMode>(readBoardViewMode());
  readonly headerPanel = signal<BoardHeaderPanel | null>(null);
  readonly headerCompact = signal(readBoardHeaderLayout() === 'compact');
  readonly chromeHidden = signal(false);
  readonly leftOpen = signal(false);
  readonly rightOpen = signal(false);
  readonly chatOpen = signal(false);
  readonly focusedNoteId = signal<string | null>(null);
  readonly questInitialDateKey = signal<string | null>(null);

  readonly dayTheme = computed(() => {
    const board = this.store.board();
    if (!board || this.viewMode() !== 'horizontal') return null;
    return this.dayTime.resolveStyle(board.style);
  });
  readonly activeBoardStyle = computed(() => {
    const board = this.store.board();
    if (!board) return null;
    if (this.viewMode() === 'horizontal') {
      return this.dayTheme()?.style ?? board.style;
    }
    return this.appTheme.resolveBoardStyle(board.style);
  });
  readonly dayNightFactor = computed(() => {
    if (this.viewMode() === 'horizontal') {
      return this.dayTheme()?.nightFactor ?? 0;
    }
    return this.activeBoardStyle()?.isDark ? 1 : 0;
  });
  readonly backdropOrb = computed(() => {
    if (this.viewMode() === 'horizontal') {
      return computeCelestialOrb(this.dayTime.visualMinutes(), 0, 24);
    }
    return computeCelestialOrb(this.activeBoardStyle()?.isDark ? 0 : 720, 0, 24);
  });
  readonly styleVars = computed<Record<string, string>>(() => {
    const style = this.activeBoardStyle();
    return style ? boardStyleVars(style) : {};
  });
  readonly stats = computed<BoardStatsView>(() => ({
    notes: this.store.board()?.notesCount ?? this.store.notes().length,
    pinned: this.store.pinnedNotes().length,
    media: this.store.mediaCount(),
    todo: this.store.todoProgress(),
  }));
  readonly feedNotes = computed(() =>
    [...this.store.visibleNotes()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)),
  );
  readonly inspectedModal = computed<InspectedModalData | null>(() => {
    const payload = this.inspectPayload();
    if (!payload) return null;
    const byId = new Map(this.store.notes().map((note) => [note.id, note]));
    const notes = payload.noteIds.map((id) => byId.get(id)).filter((n): n is BoardNoteView => Boolean(n));
    return notes.length
      ? { notes, title: payload.title, subtitle: payload.subtitle, initialIndex: Math.min(payload.initialIndex, notes.length - 1) }
      : null;
  });
  readonly folderModal = computed<StackFolderModalData | null>(() => {
    const req = this.folderModalRequest();
    const board = this.store.board();
    if (!req || !board) return null;
    const isSimple = req.source === 'simple-board';
    const simpleTabs = normalizeSimpleBoards(board.simpleBoards, board.width, board.height);
    const simpleTab = isSimple ? (simpleTabs.find((t) => t.id === req.simpleBoardId) ?? simpleTabs[0]) : null;
    const cfg = isSimple ? null : normalizeDesktopConfig(board.desktopConfig, board.width, board.height);
    const widget = (isSimple ? simpleTab?.widgets : cfg?.widgets)?.find((w) => w.id === req.widgetId);
    const base = (
      widget?.kind === 'ALL_NOTES_STACK' || widget?.kind === 'MANUAL_STACK' || widget?.kind === 'COLLECTION_STACK'
        ? this.store.notes()
        : this.store.visibleNotes()
    ).filter((n) => !n.hiddenAt);
    const ordered = [...base].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    let filtered = ordered;
    const linkedCollection =
      widget?.kind === 'COLLECTION_STACK'
        ? ((widget.collectionId ? simpleTabs.find((t) => t.id === widget.collectionId) : null) ?? simpleTabs[0] ?? null)
        : null;
    if (widget?.kind === 'COLLECTION_STACK') {
      const byId = new Map(base.map((n) => [n.id, n]));
      filtered = (linkedCollection?.pinnedNoteIds ?? [])
        .map((id) => byId.get(id))
        .filter((n): n is BoardNoteView => Boolean(n));
    } else if (widget?.kind === 'MANUAL_STACK') {
      const byId = new Map(base.map((n) => [n.id, n]));
      filtered = (widget.noteIds ?? [])
        .map((id) => byId.get(id))
        .filter((n): n is BoardNoteView => Boolean(n));
    } else if (widget?.kind === 'ALL_NOTES_STACK' && widget.hideStacked) {
      const widgets = isSimple ? (simpleTab?.widgets ?? []) : (cfg?.widgets ?? []);
      const stackedIds = new Set<string>();
      for (const w of widgets) {
        if (w.kind === 'MANUAL_STACK' && w.noteIds?.length) {
          for (const id of w.noteIds) stackedIds.add(id);
        }
      }
      if (stackedIds.size) filtered = ordered.filter((n) => !stackedIds.has(n.id));
    } else if (widget?.kind === 'TOP_LIKED_STACK') {
      filtered = [...ordered]
        .filter((n) => n.likesCount > 0)
        .sort(
          (a, b) =>
            b.likesCount - a.likesCount ||
            b.likedDaysCount - a.likedDaysCount ||
            (b.lastLikedAt || '').localeCompare(a.lastLikedAt || ''),
        );
    } else if (widget?.kind === 'FILTER_STACK') {
      const preset = widget.presetId
        ? (board.filterPresets ?? []).find((p) => p.id === widget.presetId) ?? null
        : null;
      const criteria = preset?.criteria ?? widget.criteria;
      if (criteria) filtered = filterNotesByCriteria(ordered, criteria);
    }
    const isFilterStack = widget?.kind === 'FILTER_STACK';
    const isManualStack = widget?.kind === 'MANUAL_STACK';
    const isCollectionStack = widget?.kind === 'COLLECTION_STACK';
    const activeDesktopCol = !isSimple && this.store.activeCollectionFilterId()
      ? simpleTabs.find((t) => t.id === this.store.activeCollectionFilterId()) ?? null
      : null;
    const canCreateInStack = isFilterStack || isManualStack || isCollectionStack || widget?.kind === 'ALL_NOTES_STACK';
    return {
      title: widget?.title || req.title,
      subtitle: isFilterStack
        ? 'Живой поток по фильтру · только чтение (создавайте сообщения прямо сюда)'
        : isCollectionStack
          ? `Стопка коллекции «${linkedCollection?.title || widget?.title}» · живые ссылки на родительские сообщения`
          : isManualStack
            ? 'Простая стопка · ручная подборка сообщений'
            : req.subtitle,
      notes: filtered,
      pinnedIds: isSimple
        ? (simpleTab?.pinnedNoteIds ?? [])
        : (activeDesktopCol?.pinnedNoteIds ?? cfg?.pinnedNoteIds ?? []),
      surfaceActive: isSimple || Boolean(activeDesktopCol) ? true : Boolean(cfg?.hideNotes),
      readOnlyStack: isFilterStack,
      canRemoveFromStack: isManualStack || isCollectionStack,
      canCreateInStack,
      placeLabel: isSimple ? '📤 На холст' : '📤 На стол',
      removeLabel: '📥 В стопку',
    };
  });

  constructor() {
    effect(() => this.dayTime.setBaseStyle(this.store.board()?.style ?? null), { allowSignalWrites: true });
    effect(() => {
      const b = this.store.board();
      this.dnd.configureContext({
        boardSlug: b?.slug ?? '',
        activeSimpleBoardId: this.viewMode() === 'board' ? this.store.activeSimpleBoardId() : null,
        onTrashDrop: (req) => this.handleTrashDrop(req),
        onRevealLeftRail: () => this.leftOpen.set(true),
      });
    });
    effect(
      () => {
        const ver = this.questsStore.boardNotesVersion();
        if (ver > this.lastQuestsNoteVer) {
          this.lastQuestsNoteVer = ver;
          const slug = this.store.board()?.slug;
          if (slug) void this.store.reloadNotes(true);
        }
      },
      { allowSignalWrites: true },
    );
    effect(
      (onCleanup) => {
        if (this.viewMode() !== 'horizontal') return;
        this.dayTime.acquireConsumer();
        onCleanup(() => this.dayTime.releaseConsumer());
      },
      { allowSignalWrites: true },
    );
  }

  ngOnInit(): void {
    this.subscription = this.route.paramMap.subscribe((params) => {
      const slug = params.get('slug');
      if (!slug) return;
      const qp = this.route.snapshot.queryParamMap;
      const queryMode = qp.get('mode');
      const queryDate = qp.get('date');
      if (queryDate && /^\d{4}-\d{2}-\d{2}$/.test(queryDate)) {
        this.questInitialDateKey.set(queryDate);
      }
      const rawMode = params.get('mode') || queryMode;
      const routeMode = isBoardViewMode(rawMode) ? rawMode : null;
      if (slug === this.loadedSlug) {
        if (routeMode && routeMode !== this.viewMode()) {
          this.applyLocalViewMode(routeMode, false);
        }
        return;
      }
      this.loadedSlug = slug;
      this.resetOverlays();
      void this.loadWorkspace(slug, routeMode);
    });
  }

  private async loadWorkspace(slug: string, routeMode: BoardViewMode | null): Promise<void> {
    await this.store.load(slug);
    if (this.loadedSlug !== slug) return;
    const loaded = this.store.board();
    if (loaded) {
      const mode = routeMode ?? readBoardViewMode(loaded.slug, loaded.boardMode, loaded.boardKind);
      this.applyLocalViewMode(mode, false);
    }
    void this.autoSyncTimeline();
  }

  private async autoSyncTimeline(): Promise<void> {
    const board = this.store.board();
    if (!board?.timelinesBoardSlug || (board.boardKind !== 'TIMELINE' && !board.timelinesEnabled)) return;
    const last = board.timelinesSyncedAt ? new Date(board.timelinesSyncedAt).getTime() : 0;
    if (Date.now() - last >= 60_000) await this.store.syncTimelines(true);
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    if (this.focusTimer) clearTimeout(this.focusTimer);
    this.dayTime.setBaseStyle(null);
  }

  private openComposer(rawPrefill: ComposerPrefill, point: ComposerPoint, keepStyle = false): void {
    if (!this.store.canPost()) {
      this.toast.error('На этой доске у вас нет прав на добавление заметок');
      return;
    }
    this.composerPrefill.set(prefillFromActiveFilters(rawPrefill, this.store.filters(), keepStyle));
    this.composerPoint.set(point);
  }

  onCanvasClick(point: ComposerPoint): void {
    this.openComposer(EMPTY_PREFILL, point);
  }

  onMacroPick(kind: BoardMacroKind): void {
    const board = this.store.board();
    if (!board) return;
    const base = MACRO_PREFILL[kind];
    const slot = findSmartSlotForNewNote(board.width, board.height, this.store.visibleNotes(), base.style);
    this.openComposer(base, { ...slot, clientX: Math.round(window.innerWidth / 2), clientY: Math.max(180, Math.round(window.innerHeight / 2) - 160) }, true);
  }

  openComposerAtCenter(opts?: { dateKey?: string; time?: string; content?: string; tags?: string; style?: NoteStyle } | void): void {
    const board = this.store.board();
    if (!board || !this.store.canPost()) {
      if (board) this.toast.error('На этой доске у вас нет прав на добавление заметок');
      return;
    }
    const req = buildCenterComposerRequest(board, this.store.visibleNotes(), this.store.filters(), opts);
    this.composerPrefill.set(req.prefill);
    this.composerPoint.set(req.point);
  }

  openHorizontalComposer(req: HorizontalAddRequest): void {
    const board = this.store.board();
    if (!board) return;
    this.openComposer(EMPTY_PREFILL, { x: Math.round(board.width / 2), y: Math.round(board.height / 2), clientX: req.clientX, clientY: req.clientY, dateKey: req.dateKey, time: req.time }, true);
  }

  onCreateNoteInStack(req: StackCreateNoteRequest): void {
    const board = this.store.board();
    if (!board || !this.store.canPost()) {
      if (board) this.toast.error('На этой доске у вас нет прав на добавление заметок');
      return;
    }
    this.folderModalRequest.set(null);
    if (req.widgetKind === 'MANUAL_STACK') {
      this.pendingManualStackTarget.set({
        source: req.source === 'desktop' ? 'desktop' : 'board',
        widgetId: req.widgetId,
        simpleBoardId: req.simpleBoardId,
      });
      this.pendingCollectionLinkId.set(null);
    } else if (req.widgetKind === 'COLLECTION_STACK') {
      this.pendingManualStackTarget.set(null);
      this.pendingCollectionLinkId.set(req.collectionId ?? null);
    } else {
      this.pendingManualStackTarget.set(null);
      this.pendingCollectionLinkId.set(null);
    }
    const tags = req.tags.join(', ');
    const slot = findSmartSlotForNewNote(board.width, board.height, this.store.visibleNotes(), req.style ?? 'MESSAGE');
    this.composerPrefill.set({
      ...EMPTY_PREFILL,
      style: req.style ?? 'MESSAGE',
      tags,
    });
    this.composerPoint.set({
      ...slot,
      clientX: Math.round(window.innerWidth / 2),
      clientY: Math.max(180, Math.round(window.innerHeight / 2) - 120),
    });
  }

  onCreateInFolderModal(): void {
    const req = this.folderModalRequest();
    const board = this.store.board();
    if (!req || !board) return;
    const isSimple = req.source === 'simple-board';
    const simpleTabs = normalizeSimpleBoards(board.simpleBoards, board.width, board.height);
    const simpleTab = isSimple ? (simpleTabs.find((t) => t.id === req.simpleBoardId) ?? simpleTabs[0]) : null;
    const cfg = isSimple ? null : normalizeDesktopConfig(board.desktopConfig, board.width, board.height);
    const widget = (isSimple ? simpleTab?.widgets : cfg?.widgets)?.find((w) => w.id === req.widgetId);
    if (!widget) return;
    const preset = widget.presetId
      ? (board.filterPresets ?? []).find((p) => p.id === widget.presetId) ?? null
      : null;
    const c = preset?.criteria ?? widget.criteria;
    const tags = c ? Array.from(new Set([...(c.tags ?? []), ...(c.tag ? [c.tag] : [])])) : [];
    this.onCreateNoteInStack({
      widgetId: widget.id,
      widgetKind: widget.kind,
      widgetTitle: widget.title,
      tags,
      style: c?.style ?? null,
      actorId: c?.actorId ?? null,
      collectionId: widget.kind === 'COLLECTION_STACK' ? (widget.collectionId ?? simpleTabs[0]?.id ?? null) : null,
      source: req.source,
      simpleBoardId: req.simpleBoardId,
    });
  }

  onRemoveFromFolderStack(note: BoardNoteView): void {
    const req = this.folderModalRequest();
    const board = this.store.board();
    if (!req || !board) return;
    const isSimple = req.source === 'simple-board';
    const simpleTabs = normalizeSimpleBoards(board.simpleBoards, board.width, board.height);
    const simpleTab = isSimple ? (simpleTabs.find((t) => t.id === req.simpleBoardId) ?? simpleTabs[0]) : null;
    const cfg = isSimple ? null : normalizeDesktopConfig(board.desktopConfig, board.width, board.height);
    const widget = (isSimple ? simpleTab?.widgets : cfg?.widgets)?.find((w) => w.id === req.widgetId);
    if (widget?.kind === 'COLLECTION_STACK') {
      const colId = widget.collectionId ?? simpleTabs[0]?.id;
      if (colId) {
        void this.store.unlinkNoteFromCollection(note.id, colId).then((ok) => {
          if (ok) this.toast.success('Ссылка убрана из коллекции');
        });
      }
      return;
    }
    void this.store.removeNoteFromManualStack({
      source: req.source === 'simple-board' ? 'board' : 'desktop',
      widgetId: req.widgetId,
      noteId: note.id,
      simpleBoardId: req.simpleBoardId,
    });
    this.toast.success('Сообщение убрано из простой стопки');
  }

  onBoardSizeChange(size: { width: number; height: number }): void {
    void this.store.saveBoard({ width: size.width, height: size.height }).then((ok) => {
      if (ok) this.toast.success(`Размер холста: ${size.width} × ${size.height}`);
    });
  }

  onSelectCollectionTab(id: string): void {
    if (this.viewMode() === 'board') {
      this.store.selectSimpleBoard(id);
    } else {
      this.store.setCollectionFilter(id);
    }
  }

  onSelectAllCollections(): void {
    this.store.setCollectionFilter(null);
  }

  onCloseComposer(): void {
    this.composerPoint.set(null);
    this.pendingManualStackTarget.set(null);
    this.pendingCollectionLinkId.set(null);
  }

  async onCreate(event: QuickNoteSubmitEvent | CreateNoteInput): Promise<void> {
    const payload = 'input' in event ? event.input : event;
    const manualTarget = this.pendingManualStackTarget();
    const collectionLinkId = this.pendingCollectionLinkId();
    // If creating directly inside a manual stack, keep it in the stack rather than pinning loose on canvas unless user checked collections.
    const basePinIds = 'input' in event
      ? (manualTarget ? [] : event.pinToSimpleBoardIds)
      : (this.store.activeCollectionFilterId() ? [this.store.activeCollectionFilterId()!] : undefined);
    const pinToSimpleBoardIds = collectionLinkId
      ? Array.from(new Set([...(basePinIds ?? []), collectionLinkId]))
      : basePinIds;
    const filters = this.store.filters();
    const note = await this.store.createNote(
      {
        ...payload,
        actorId: payload.actorId ?? filters.actorId ?? undefined,
        isFavorite: payload.isFavorite ?? (filters.favoriteOnly || undefined),
        isPinned: payload.isPinned ?? (filters.pinnedOnly || undefined),
      },
      pinToSimpleBoardIds?.length ? { pinToSimpleBoardIds } : undefined,
    );
    if (note) {
      if (manualTarget) {
        await this.store.addNoteToManualStack({
          source: manualTarget.source,
          widgetId: manualTarget.widgetId,
          noteId: note.id,
          simpleBoardId: manualTarget.simpleBoardId,
        });
      }
      this.composerPoint.set(null);
      this.pendingManualStackTarget.set(null);
      this.pendingCollectionLinkId.set(null);
      this.replyingNote.set(null);
    }
  }

  onChatSend(event: BoardChatSendEvent): void {
    const board = this.store.board();
    if (!board) return;
    const payload = buildChatNoteInput(board, this.store.visibleNotes(), this.store.filters(), event, this.replyingNote()?.id);
    const activeCol = this.viewMode() === 'board' ? this.store.activeSimpleBoardId() : this.store.activeCollectionFilterId();
    const pinIds = activeCol ? [activeCol] : undefined;
    void this.store.createNote(payload, pinIds ? { pinToSimpleBoardIds: pinIds } : undefined);
    this.replyingNote.set(null);
  }

  onAddFilterPreset(preset: BoardFilterPreset): void {
    const current = this.store.board()?.filterPresets ?? [];
    void this.store.saveFilterPresets([...current, preset]);
    this.store.applyFilterPreset(preset);
  }

  onRemoveFilterPreset(presetId: string): void {
    const current = this.store.board()?.filterPresets ?? [];
    if (this.store.activePresetId() === presetId) this.store.resetFilters();
    void this.store.saveFilterPresets(current.filter((p) => p.id !== presetId));
  }

  openSettings(): void {
    if (!this.store.canManage()) {
      this.toast.error('Настройки доступны владельцу и редакторам доски');
      return;
    }
    this.settingsOpen.set(true);
  }

  toggleHeaderPanel(panel: BoardHeaderPanel): void {
    this.headerPanel.update((current) => (current === panel ? null : panel));
  }

  toggleHeaderCompact(): void {
    const compact = !this.headerCompact();
    this.headerCompact.set(compact);
    persistBoardHeaderLayout(compact ? 'compact' : 'full');
    if (compact) this.headerPanel.set(null);
  }

  setViewMode(mode: BoardViewMode): void {
    if (this.viewMode() === mode) return;
    this.applyLocalViewMode(mode, true);
  }

  private applyLocalViewMode(mode: BoardViewMode, updateUrl: boolean): void {
    const board = this.store.board();
    this.viewMode.set(mode);
    this.applyModeChromeDefaults(mode);
    if (mode !== 'horizontal' && this.headerPanel() === 'daytime') {
      this.headerPanel.set(null);
    }
    persistBoardViewMode(mode, board?.slug);
    this.composerPoint.set(null);
    this.replyingNote.set(null);
    if (mode === 'board' || mode === 'horizontal' || mode === 'desktop' || mode === 'globe') {
      void this.store.ensureAllNotesLoaded();
    }
    if (mode === 'board') {
      this.store.setCollectionFilter(null);
      this.stage()?.resetBoardView();
    }
    if (updateUrl && board) {
      void this.router.navigate(['/boards', board.slug, mode], { replaceUrl: true });
    }
  }

  async onSaveNote(patch: UpdateNoteInput): Promise<void> {
    const note = this.editingNote();
    if (note && (await this.store.updateNote(note.id, patch))) this.editingNote.set(null);
  }

  async onDeleteNote(noteId: string): Promise<void> {
    if (this.editingNote()?.id === noteId) this.editingNote.set(null);
    if (this.replyingNote()?.id === noteId) this.replyingNote.set(null);
    const payload = this.inspectPayload();
    if (payload && payload.noteIds.includes(noteId)) {
      const remaining = payload.noteIds.filter((id) => id !== noteId);
      this.inspectPayload.set(remaining.length ? { ...payload, noteIds: remaining } : null);
    }
    await this.store.deleteNote(noteId);
  }

  onDocumentKeydown(event: KeyboardEvent): void {
    const modalOpen = Boolean(
      this.composerPoint() ||
        this.editingNote() ||
        this.settingsOpen() ||
        this.inspectedModal() ||
        this.folderModal(),
    );
    dispatchWorkspaceShortcut(event, modalOpen, {
      canUndo: this.store.canUndoDelete(),
      canNewNote: this.viewMode() !== 'feed' && this.store.canPost(),
      undo: () => void this.store.undoLastDelete(),
      newNote: () => this.openComposerAtCenter(),
    });
  }

  onReply(note: BoardNoteView): void {
    this.replyingNote.set(note);
    if (this.viewMode() === 'diary') {
      this.inspectPayload.set(null);
      this.stage()?.focusDiaryQuickAdd();
      return;
    }
    this.chatOpen.set(true);
  }

  onCrossRefClick(ref: BoardCrossRefView): void {
    const targetSlug = ref.targetBoardSlug?.trim();
    const currentSlug = this.store.board()?.slug;
    if (targetSlug && targetSlug !== currentSlug) {
      void this.router.navigate(['/boards', targetSlug]);
      return;
    }
    const local = this.store.notes().find((n) => n.id === ref.targetNoteId);
    if (local) {
      this.focusNote(local);
    }
  }

  switchBoardSlug(slug: string): void {
    const clean = slug.trim();
    if (!clean || clean === this.store.board()?.slug) return;
    void this.router.navigate(['/boards', clean, this.viewMode()]);
  }

  private handleTrashDrop(req: TrashDropRequest): void {
    if (req.payload.kind === 'note') {
      void this.onDeleteNote(req.payload.note.id);
      return;
    }
    const widget = req.payload.widget;
    const board = this.store.board();
    if (!board || !this.store.canManage()) return;
    if (req.payload.sourceView === 'desktop') {
      const cfg = normalizeDesktopConfig(board.desktopConfig, board.width, board.height);
      const next = cfg.widgets.filter((w) => w.id !== widget.id);
      void this.store.saveDesktopConfig({ widgets: next });
    } else {
      const tab = this.store.activeSimpleBoard();
      if (!tab) return;
      const next = tab.widgets.filter((w) => w.id !== widget.id);
      void this.store.saveSimpleBoardWidgets(tab.id, next);
    }
    this.toast.success(`«${widget.title}» убрано с рабочей зоны (сообщения сохранены)`);
  }

  async onConfirmNoteTransfer(decision: NoteTransferDecision): Promise<void> {
    const req = this.dnd.pendingTransfer();
    if (!req) return;
    const res = await this.store.transferNote(
      req.note,
      {
        mode: decision.mode,
        targetBoardSlug: req.targetBoardSlug,
        targetSimpleBoardId: req.targetSimpleBoardId,
        sourceSimpleBoardId: req.sourceSimpleBoardId,
        linkParent: decision.linkParent,
      },
      req.targetBoardTitle,
    );
    if (res) {
      this.dnd.clearTransferPrompt();
    }
  }

  async onUploadBoardFiles(event: BoardAttachmentUploadEvent): Promise<void> {
    for (const file of event.files) {
      await this.store.addBoardAttachment(file, {
        category: event.category || undefined,
      });
    }
  }

  onUpdateBoardAttachment(event: { id: string; patch: UpdateBoardAttachmentInput }): void {
    void this.store.updateBoardAttachment(event.id, event.patch);
  }

  onRemoveBoardAttachment(id: string): void {
    void this.store.removeBoardAttachment(id);
  }

  openInspectModal(req: TimelineInspectRequest): void {
    this.inspectPayload.set({ noteIds: req.notes.map((n) => n.id), title: req.title, subtitle: req.subtitle, initialIndex: req.initialIndex });
  }

  openNoteInspect(note: BoardNoteView): void {
    const subtitle = note.dateKey ? `${note.dateKey}${note.time ? ` · ${note.time.slice(0, 5)}` : ''}` : note.workstationUser || '';
    this.openInspectModal({ notes: [note], initialIndex: 0, title: note.title || note.actorName, subtitle });
  }

  toggleFolderNotePlace(note: BoardNoteView): void {
    const req = this.folderModalRequest();
    if (req?.source === 'simple-board') {
      void this.store.toggleNoteOnSimpleBoard(note, req.simpleBoardId);
      return;
    }
    const activeDesktopCol = this.store.activeCollectionFilterId();
    if (activeDesktopCol) {
      void this.store.toggleNoteOnSimpleBoard(note, activeDesktopCol);
      return;
    }
    this.toggleFolderNoteOnDesktop(note);
  }

  async onLinkNoteToCollection(event: {
    note: BoardNoteView;
    collectionId: string;
    removeFromCollectionId?: string | null;
    pos?: { x: number; y: number };
  }): Promise<void> {
    const col = this.store.simpleBoards().find((c) => c.id === event.collectionId);
    const outcome = await this.store.linkNoteToCollection(event.note, event.collectionId, {
      pos: event.pos,
      removeFromCollectionId: event.removeFromCollectionId,
      silent: true,
    });
    if (outcome === 'added') {
      this.toast.success(`🔗 Ссылка добавлена в «${col?.title || 'коллекцию'}»`);
    } else if (outcome === 'moved') {
      this.toast.success(`↗️ Перенесено в коллекцию «${col?.title || 'коллекцию'}»`);
    } else if (outcome === 'exists') {
      this.toast.success(`Уже есть в коллекции «${col?.title || 'коллекции'}»`);
    }
  }

  async onConfirmCollectionPullPrompt(res: CollectionPullPromptResult): Promise<void> {
    this.collectionPullPrompt.set(null);
    const board = this.store.board();
    if (!board) return;
    if (res.slot) {
      void this.store.moveNote(res.note, res.slot.x, res.slot.y);
    }
    if (res.action === 'desk-only') {
      const cfg = normalizeDesktopConfig(board.desktopConfig, board.width, board.height);
      if (!cfg.pinnedNoteIds.includes(res.note.id)) {
        await this.store.saveDesktopConfig({ pinnedNoteIds: [...cfg.pinnedNoteIds, res.note.id] });
      }
      return;
    }
    if (!res.targetCollectionId) return;
    await this.onLinkNoteToCollection({
      note: res.note,
      collectionId: res.targetCollectionId,
      removeFromCollectionId: res.action === 'move' ? res.sourceCollectionId : null,
      pos: res.slot ?? undefined,
    });
    if (this.viewMode() === 'desktop' && !this.store.activeCollectionFilterId()) {
      const cfg = normalizeDesktopConfig(board.desktopConfig, board.width, board.height);
      if (!cfg.pinnedNoteIds.includes(res.note.id)) {
        await this.store.saveDesktopConfig({ pinnedNoteIds: [...cfg.pinnedNoteIds, res.note.id] });
      }
    }
  }

  toggleFolderNoteOnDesktop(note: BoardNoteView): void {
    const board = this.store.board();
    if (!board) return;
    const cfg = normalizeDesktopConfig(board.desktopConfig, board.width, board.height);
    const exists = cfg.pinnedNoteIds.includes(note.id);
    const nextPinned = exists
      ? cfg.pinnedNoteIds.filter((id) => id !== note.id)
      : [...cfg.pinnedNoteIds, note.id];
    if (!exists) {
      const visible = this.store.visibleNotes().filter((n) => n.id !== note.id && cfg.pinnedNoteIds.includes(n.id));
      const collides = visible.some((n) => Math.abs(n.x - note.x) < 270 && Math.abs(n.y - note.y) < 190);
      if (collides) {
        const slot = findSmartSlotForNewNote(board.width, board.height, visible, note.style);
        void this.store.moveNote(note, slot.x, slot.y);
      }
    }
    void this.store.saveDesktopConfig({ hideNotes: true, pinnedNoteIds: nextPinned });
  }

  onGlobeCreateNote(req: GlobeCreateNoteRequest): void {
    const board = this.store.board();
    if (!board) return;
    const slot = findSmartSlotForNewNote(board.width, board.height, this.store.visibleNotes(), 'MESSAGE');
    this.openComposer(
      { ...EMPTY_PREFILL, geo: req.geo },
      { ...slot, clientX: req.clientX, clientY: req.clientY },
    );
  }

  async onGlobeAssignGeo(req: GlobeAssignGeoRequest): Promise<void> {
    const ok = await this.store.updateNote(req.note.id, { geo: req.geo });
    if (ok) {
      this.toast.success(req.geo ? '🌍 Координаты заметки сохранены на глобусе' : 'Координаты убраны с заметки');
    }
  }

  focusNote(note: BoardNoteView): void {
    this.focusedNoteId.set(note.id);
    if (this.viewMode() === 'globe' && note.geo) {
      this.stage()?.flyGlobeToNote(note);
    } else if (this.viewMode() !== 'board') {
      this.openInspectModal({ notes: [note], initialIndex: 0, title: note.title || note.actorName, subtitle: `${note.dateKey} · ${note.time}` });
    } else {
      this.stage()?.centerCanvasOnNote(note);
    }
    if (this.focusTimer) clearTimeout(this.focusTimer);
    this.focusTimer = setTimeout(() => this.focusedNoteId.set(null), 2400);
  }

  async saveSettings(patch: UpdateBoardInput): Promise<void> {
    if (await this.store.saveBoard(patch)) this.settingsOpen.set(false);
  }

  private resetOverlays(): void {
    this.stage()?.resetBoardView();
    this.composerPoint.set(null);
    this.replyingNote.set(null);
    this.editingNote.set(null);
    this.inspectPayload.set(null);
    this.folderModalRequest.set(null);
    this.settingsOpen.set(false);
    this.headerPanel.set(null);
    this.headerCompact.set(readBoardHeaderLayout() === 'compact');
    this.chromeHidden.set(false);
    this.applyModeChromeDefaults(this.viewMode());
    this.focusedNoteId.set(null);
  }

  private applyModeChromeDefaults(mode: BoardViewMode): void {
    this.leftOpen.set(false);
    this.rightOpen.set(false);
    this.chatOpen.set(mode === 'horizontal' || mode === 'desktop');
  }
}
