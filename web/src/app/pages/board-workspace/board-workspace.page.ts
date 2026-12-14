import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import {
  BoardCrossRefView,
  BoardFilterPreset,
  BoardNoteView,
  NoteStyle,
  UpdateBoardInput,
  UpdateNoteInput,
  computeCelestialOrb,
} from '@lemon/boards-sdk';
import { ChatSendEvent } from '@lemon/universe-ui';
import type { ColumnAddRequest } from '../../boards/board-canvas.component';
import type { HorizontalAddRequest, TimelineInspectRequest } from '../../boards/board-horizontal-timeline.component';
import type { BoardMacroKind } from '../../boards/board-macro-dock.component';
import type { BoardHeaderPanel, BoardStatsView } from '../../boards/board-topbar.component';
import { BoardWorkspaceHudComponent, WorkspaceHudMetrics } from '../../boards/board-workspace-hud.component';
import { BoardWorkspaceModalsComponent } from '../../boards/board-workspace-modals.component';
import { BoardWorkspaceStageComponent } from '../../boards/board-workspace-stage.component';
import type { ComposerPoint } from '../../boards/quick-note-composer.component';
import { persistBoardHeaderLayout, readBoardHeaderLayout } from '../../core/board-chrome';
import { findSmartSlotForNewNote } from '../../core/board-columns.utils';
import { boardStyleVars } from '../../core/board-style.utils';
import { BoardViewMode, persistBoardViewMode, readBoardViewMode, viewModeToBoardMode } from '../../core/board-view-mode';
import { BoardWorkspaceStore } from '../../core/board-workspace.store';
import {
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

@Component({
  selector: 'app-board-workspace-page',
  standalone: true,
  imports: [RouterLink, BoardWorkspaceHudComponent, BoardWorkspaceStageComponent, BoardWorkspaceModalsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [BoardWorkspaceStore],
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

  readonly store = inject(BoardWorkspaceStore);
  readonly dayTime = inject(HorizontalDayTimeService);
  readonly hudMetrics = signal<WorkspaceHudMetrics>({ topClear: 180, headerClear: 110, bottomClear: 220 });
  readonly composerPoint = signal<ComposerPoint | null>(null);
  readonly composerPrefill = signal<ComposerPrefill>(EMPTY_PREFILL);
  readonly replyingNote = signal<BoardNoteView | null>(null);
  readonly editingNote = signal<BoardNoteView | null>(null);
  readonly inspectPayload = signal<InspectModalPayload | null>(null);
  readonly settingsOpen = signal(false);
  readonly viewMode = signal<BoardViewMode>(readBoardViewMode());
  readonly headerPanel = signal<BoardHeaderPanel | null>(null);
  readonly headerCompact = signal(readBoardHeaderLayout() === 'compact');
  readonly chromeHidden = signal(false);
  readonly leftOpen = signal(false);
  readonly rightOpen = signal(false);
  readonly chatOpen = signal(false);
  readonly focusedNoteId = signal<string | null>(null);

  readonly dayTheme = computed(() => {
    const board = this.store.board();
    return board ? this.dayTime.resolveStyle(board.style) : null;
  });
  readonly activeBoardStyle = computed(() => this.dayTheme()?.style ?? this.store.board()?.style ?? null);
  readonly dayNightFactor = computed(() => this.dayTheme()?.nightFactor ?? 0);
  readonly backdropOrb = computed(() => computeCelestialOrb(this.dayTime.visualMinutes(), 0, 24));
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

  constructor() {
    effect(() => this.dayTime.setBaseStyle(this.store.board()?.style ?? null), { allowSignalWrites: true });
  }

  ngOnInit(): void {
    this.subscription = this.route.paramMap.subscribe((params) => {
      const slug = params.get('slug');
      if (!slug) return;
      this.resetOverlays();
      void this.loadWorkspace(slug);
    });
  }

  private async loadWorkspace(slug: string): Promise<void> {
    await this.store.load(slug);
    const loaded = this.store.board();
    if (loaded) {
      const mode = readBoardViewMode(loaded.slug, loaded.boardMode, loaded.boardKind);
      this.viewMode.set(mode);
      this.applyModeChromeDefaults(mode);
      if (mode === 'board' || mode === 'horizontal' || mode === 'desktop') void this.store.ensureAllNotesLoaded();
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

  onAddInColumn(req: ColumnAddRequest): void {
    const base: ComposerPrefill = req.style ? { ...EMPTY_PREFILL, style: req.style } : EMPTY_PREFILL;
    this.openComposer(base, { x: req.x, y: req.y, clientX: req.clientX, clientY: req.clientY }, Boolean(req.style));
  }

  onCanvasNoteMoved(event: { note: BoardNoteView; x: number; y: number; style?: NoteStyle }): void {
    void this.store.moveNote(event.note, event.x, event.y);
    if (event.style && event.style !== event.note.style) void this.store.updateNote(event.note.id, { style: event.style });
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

  async onCreate(input: Parameters<BoardWorkspaceStore['createNote']>[0]): Promise<void> {
    const filters = this.store.filters();
    const note = await this.store.createNote({
      ...input,
      actorId: input.actorId ?? filters.actorId ?? undefined,
      isFavorite: input.isFavorite ?? (filters.favoriteOnly || undefined),
      isPinned: input.isPinned ?? (filters.pinnedOnly || undefined),
    });
    if (note) {
      this.composerPoint.set(null);
      this.replyingNote.set(null);
    }
  }

  onChatSend(event: ChatSendEvent): void {
    const board = this.store.board();
    if (!board) return;
    const payload = buildChatNoteInput(board, this.store.visibleNotes(), this.store.filters(), event, this.replyingNote()?.id);
    void this.store.createNote(payload);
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
    const board = this.store.board();
    if (this.viewMode() === mode) return;
    this.viewMode.set(mode);
    this.applyModeChromeDefaults(mode);
    persistBoardViewMode(mode, board?.slug);
    this.composerPoint.set(null);
    this.replyingNote.set(null);
    if (mode === 'board' || mode === 'horizontal' || mode === 'desktop') void this.store.ensureAllNotesLoaded();
    if (mode === 'board') this.stage()?.resetBoardView();
    if (board && board.boardKind !== 'TIMELINE' && this.store.canManage()) {
      const nextBoardMode = viewModeToBoardMode(mode);
      if (board.boardMode !== nextBoardMode) void this.store.saveBoard({ boardMode: nextBoardMode });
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
    const modalOpen = Boolean(this.composerPoint() || this.editingNote() || this.settingsOpen() || this.inspectedModal());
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
    void this.router.navigate(['/boards', ref.targetBoardSlug]);
  }

  openInspectModal(req: TimelineInspectRequest): void {
    this.inspectPayload.set({ noteIds: req.notes.map((n) => n.id), title: req.title, subtitle: req.subtitle, initialIndex: req.initialIndex });
  }

  openNoteInspect(note: BoardNoteView): void {
    const subtitle = note.dateKey ? `${note.dateKey}${note.time ? ` · ${note.time.slice(0, 5)}` : ''}` : note.workstationUser || '';
    this.openInspectModal({ notes: [note], initialIndex: 0, title: note.title || note.actorName, subtitle });
  }

  focusNote(note: BoardNoteView): void {
    this.focusedNoteId.set(note.id);
    if (this.viewMode() !== 'board') {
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
