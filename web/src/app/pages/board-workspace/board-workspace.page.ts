import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, WritableSignal, computed, effect, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import {
  BoardCrossRefView,
  BoardMemberInput,
  BoardNoteView,
  NoteStyle,
  UpdateBoardInput,
  UpdateNoteInput,
  computeCelestialOrb,
} from '@lemon/boards-sdk';
import { ChatSendEvent } from '@lemon/universe-ui';
import { BoardCelestialOrbComponent } from '../../boards/board-celestial-orb.component';
import { BoardChatDockComponent } from '../../boards/board-chat-dock.component';
import { BoardChromeRestoreComponent } from '../../boards/board-chrome-restore.component';
import { BoardHeaderSubstrateComponent } from '../../boards/board-header-substrate.component';
import { BoardHorizontalDaytimeBarComponent } from '../../boards/board-horizontal-daytime-bar.component';
import { BoardFeedViewComponent } from '../../boards/board-feed-view.component';
import {
  BoardHorizontalTimelineComponent,
  HorizontalAddRequest,
  TimelineInspectRequest,
} from '../../boards/board-horizontal-timeline.component';
import { BoardMessageHistoryComponent } from '../../boards/board-message-history.component';
import { BoardSearchIslandComponent } from '../../boards/board-search-island.component';
import { BoardWorkspaceStore } from '../../core/board-workspace.store';
import { HorizontalDayTimeService } from '../../core/horizontal-daytime.service';
import { BoardViewMode, persistBoardViewMode, readBoardViewMode, viewModeToBoardMode } from '../../core/board-view-mode';
import { persistBoardHeaderLayout, readBoardHeaderLayout } from '../../core/board-chrome';
import { ToastService } from '../../core/toast.service';
import { BoardCanvasComponent } from '../../boards/board-canvas.component';
import { BoardMacroDockComponent } from '../../boards/board-macro-dock.component';
import { BoardMacroKind } from '../../boards/board-macro-dock.component';
import { boardStyleVars, defaultEventAt } from '../../core/board-style.utils';
import { BoardSettingsModalComponent } from '../../boards/board-settings-modal.component';
import { BoardResourcesPanelComponent } from '../../boards/board-resources-panel.component';
import { BoardHeaderPanel, BoardStatsView, BoardTopbarComponent } from '../../boards/board-topbar.component';
import { BoardToolbarComponent } from '../../boards/board-toolbar.component';
import { NoteEditModalComponent } from '../../boards/note-edit-modal.component';
import { PinnedTrayComponent } from '../../boards/pinned-tray.component';
import { ComposerPoint, QuickNoteComposerComponent } from '../../boards/quick-note-composer.component';
import { TimelineBoardViewComponent } from '../../boards/timeline-board-view.component';
import { TimelineNoteModalComponent } from '../../boards/timeline-note-modal.component';
import { BoardSceneryComponent } from '../../shared/board-scenery.component';

interface ComposerPrefill {
  style: NoteStyle;
  content: string;
  tags: string;
  todoText: string;
  eventAt: string | null;
}

const EMPTY_PREFILL: ComposerPrefill = { style: 'MESSAGE', content: '', tags: '', todoText: '', eventAt: null };

const MACRO_PREFILL: Record<BoardMacroKind, ComposerPrefill> = {
  AUDIO: { style: 'AUDIO', content: 'Новый трек', tags: 'музыка', todoText: '', eventAt: null },
  PHOTO: { style: 'PHOTO', content: 'Новый кадр', tags: 'фото', todoText: '', eventAt: null },
  VIDEO: { style: 'VIDEO', content: 'Новый клип', tags: 'видео', todoText: '', eventAt: null },
  CALENDAR: { style: 'CALENDAR', content: 'Новое событие', tags: 'календарь', todoText: '', eventAt: defaultEventAt() },
  TODO: { style: 'TODO', content: 'Новый чек-лист', tags: 'задачи', todoText: '', eventAt: null },
  IDEA: { style: 'IDEA', content: 'Новая идея', tags: 'идея', todoText: '', eventAt: null },
};

@Component({
  selector: 'app-board-workspace-page',
  standalone: true,
  imports: [
    BoardTopbarComponent,
    BoardCanvasComponent,
    BoardCelestialOrbComponent,
    BoardHorizontalDaytimeBarComponent,
    BoardFeedViewComponent,
    BoardHorizontalTimelineComponent,
    TimelineBoardViewComponent,
    TimelineNoteModalComponent,
    BoardSceneryComponent,
    BoardMacroDockComponent,
    BoardSearchIslandComponent,
    BoardChromeRestoreComponent,
    BoardHeaderSubstrateComponent,
    BoardChatDockComponent,
    BoardMessageHistoryComponent,
    BoardResourcesPanelComponent,
    BoardToolbarComponent,
    PinnedTrayComponent,
    QuickNoteComposerComponent,
    NoteEditModalComponent,
    BoardSettingsModalComponent,
  ],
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
  private readonly canvas = viewChild(BoardCanvasComponent);
  private readonly topIsland = viewChild<ElementRef<HTMLElement>>('topIsland');
  private readonly chatDock = viewChild('chatDock', { read: ElementRef });
  private subscription?: Subscription;
  private focusTimer?: ReturnType<typeof setTimeout>;

  readonly store = inject(BoardWorkspaceStore);
  readonly dayTime = inject(HorizontalDayTimeService);
  readonly topIslandHeight = signal(172);
  readonly chatDockHeight = signal(184);
  readonly composerPoint = signal<ComposerPoint | null>(null);
  readonly composerPrefill = signal<ComposerPrefill>(EMPTY_PREFILL);
  readonly replyingNote = signal<BoardNoteView | null>(null);
  readonly editingNote = signal<BoardNoteView | null>(null);
  readonly inspectPayload = signal<{
    noteIds: string[];
    title: string;
    subtitle: string;
    initialIndex: number;
  } | null>(null);
  readonly settingsOpen = signal(false);
  readonly viewMode = signal<BoardViewMode>(readBoardViewMode());
  readonly headerPanel = signal<BoardHeaderPanel | null>(null);
  readonly headerCompact = signal(readBoardHeaderLayout() === 'compact');
  /** "Clean canvas": all islands, the header included, are hidden until the user restores them. */
  readonly chromeHidden = signal(false);
  readonly leftOpen = signal(typeof window === 'undefined' ? true : window.innerWidth >= 1200);
  readonly rightOpen = signal(typeof window === 'undefined' ? true : window.innerWidth >= 900);
  readonly chatOpen = signal(true);
  readonly focusedNoteId = signal<string | null>(null);

  readonly dayTheme = computed(() => {
    const board = this.store.board();
    if (!board) return null;
    return this.dayTime.resolveStyle(board.style);
  });

  readonly activeBoardStyle = computed(() => {
    const board = this.store.board();
    if (!board) return null;
    return this.dayTheme()?.style ?? board.style;
  });

  readonly dayNightFactor = computed(() => this.dayTheme()?.nightFactor ?? 0);

  readonly backdropOrb = computed(() => computeCelestialOrb(this.dayTime.visualMinutes(), 0, 24));

  readonly styleVars = computed<Record<string, string>>(() => {
    const style = this.activeBoardStyle();
    return style ? boardStyleVars(style) : {};
  });

  readonly topIslandClear = computed(() =>
    this.chromeHidden() ? 16 : Math.max(76, this.topIslandHeight() + 8),
  );

  // `.board-chat-dock` sits 12px above the bottom edge, so +36px reserves a 24px gap above it.
  readonly bottomIslandClear = computed(() =>
    this.chromeHidden() ? 24 : Math.max(64, this.chatDockHeight() + 36),
  );

  readonly stats = computed<BoardStatsView>(() => ({
    notes: this.store.board()?.notesCount ?? this.store.notes().length,
    pinned: this.store.pinnedNotes().length,
    media: this.store.mediaCount(),
    todo: this.store.todoProgress(),
  }));

  /** The feed is chronological (oldest first); coordinates are irrelevant there. */
  readonly feedNotes = computed(() =>
    [...this.store.visibleNotes()].sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    ),
  );

  readonly inspectedModal = computed(() => {
    const payload = this.inspectPayload();
    if (!payload) return null;
    const byId = new Map(this.store.notes().map((note) => [note.id, note]));
    const notes = payload.noteIds
      .map((id) => byId.get(id))
      .filter((note): note is BoardNoteView => Boolean(note));
    if (!notes.length) return null;
    return {
      notes,
      title: payload.title,
      subtitle: payload.subtitle,
      initialIndex: Math.min(payload.initialIndex, notes.length - 1),
    };
  });

  constructor() {
    this.observeElementHeight(() => this.topIsland()?.nativeElement, this.topIslandHeight);
    this.observeElementHeight(
      () => (this.chatDock()?.nativeElement as HTMLElement | undefined)?.querySelector<HTMLElement>('.board-chat-dock'),
      this.chatDockHeight,
    );
    effect(
      () => {
        this.dayTime.setBaseStyle(this.store.board()?.style ?? null);
      },
      { allowSignalWrites: true },
    );
  }

  private observeElementHeight(
    resolveElement: () => HTMLElement | null | undefined,
    heightSignal: WritableSignal<number>,
  ): void {
    effect((onCleanup) => {
      const target = resolveElement();
      if (!target) return;
      let rafId = 0;
      const measure = () => {
        const next = Math.round(target.getBoundingClientRect().height);
        if (next > 0 && next !== heightSignal()) {
          heightSignal.set(next);
        }
      };
      const scheduleMeasure = () => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          measure();
        });
      };
      scheduleMeasure();
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
      observer?.observe(target);
      onCleanup(() => {
        if (rafId) cancelAnimationFrame(rafId);
        observer?.disconnect();
      });
    });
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
      if (mode === 'board' || mode === 'horizontal') {
        void this.store.ensureAllNotesLoaded();
      }
    }
    void this.autoSyncTimeline();
  }

  /** A diary linked to TimeLines refreshes itself on open; no realtime channel exists between the apps. */
  private async autoSyncTimeline(): Promise<void> {
    const board = this.store.board();
    if (!board || !board.timelinesBoardSlug) return;
    if (board.boardKind !== 'TIMELINE' && !board.timelinesEnabled) return;
    const last = board.timelinesSyncedAt ? new Date(board.timelinesSyncedAt).getTime() : 0;
    if (Date.now() - last < 60_000) return;
    await this.store.syncTimelines(true);
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    if (this.focusTimer) clearTimeout(this.focusTimer);
    this.dayTime.setBaseStyle(null);
  }

  onCanvasClick(point: ComposerPoint): void {
    if (!this.store.canPost()) {
      this.toast.error('На этой доске у вас нет прав на добавление заметок');
      return;
    }
    this.composerPrefill.set(EMPTY_PREFILL);
    this.composerPoint.set(point);
  }

  onMacroPick(kind: BoardMacroKind): void {
    const board = this.store.board();
    if (!board) return;
    if (!this.store.canPost()) {
      this.toast.error('На этой доске у вас нет прав на добавление заметок');
      return;
    }
    this.composerPrefill.set(MACRO_PREFILL[kind]);
    this.composerPoint.set({
      x: Math.round(board.width / 2),
      y: Math.round(board.height / 2),
      clientX: Math.round(window.innerWidth / 2),
      clientY: Math.max(180, Math.round(window.innerHeight / 2) - 160),
    });
  }

  openComposerAtCenter(
    opts?: { dateKey?: string; time?: string; content?: string; tags?: string; style?: NoteStyle } | void,
  ): void {
    const board = this.store.board();
    if (!board) return;
    if (!this.store.canPost()) {
      this.toast.error('На этой доске у вас нет прав на добавление заметок');
      return;
    }
    const prefill =
      opts && typeof opts === 'object'
        ? {
            ...EMPTY_PREFILL,
            style: opts.style ?? EMPTY_PREFILL.style,
            content: opts.content ?? '',
            tags: opts.tags ?? '',
          }
        : EMPTY_PREFILL;
    this.composerPrefill.set(prefill);
    this.composerPoint.set({
      x: Math.round(board.width / 2),
      y: Math.round(board.height / 2),
      clientX: Math.round(window.innerWidth / 2),
      clientY: Math.max(180, Math.round(window.innerHeight / 2) - 120),
      dateKey: opts && typeof opts === 'object' ? opts.dateKey : undefined,
      time: opts && typeof opts === 'object' ? opts.time : undefined,
    });
  }

  openHorizontalComposer(req: HorizontalAddRequest): void {
    const board = this.store.board();
    if (!board) return;
    if (!this.store.canPost()) {
      this.toast.error('На этой доске у вас нет прав на добавление заметок');
      return;
    }
    this.composerPrefill.set(EMPTY_PREFILL);
    this.composerPoint.set({
      x: Math.round(board.width / 2),
      y: Math.round(board.height / 2),
      clientX: req.clientX,
      clientY: req.clientY,
      dateKey: req.dateKey,
      time: req.time,
    });
  }

  async onCreate(input: Parameters<BoardWorkspaceStore['createNote']>[0]): Promise<void> {
    const note = await this.store.createNote(input);
    if (note) {
      this.composerPoint.set(null);
      this.replyingNote.set(null);
    }
  }

  /** Chat composer writes a normal board note and links replyTo if active. */
  onChatSend(event: ChatSendEvent): void {
    const board = this.store.board();
    if (!board) return;
    const replyTarget = this.replyingNote();
    const slot = this.store.notes().length % 5;
    const offset = slot - 2;
    void this.store.createNote({
      x: Math.round(board.width / 2 + offset * 64),
      y: Math.round(board.height / 2 + offset * 38),
      content: event.text,
      style: 'MESSAGE',
      tags: event.tags,
      replyToNoteId: replyTarget?.id,
    });
    this.replyingNote.set(null);
  }

  onActorChange(actorId: string | null): void {
    this.store.selectActor(actorId);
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

  /** Collapses the header to one row (or restores the full three-row island). */
  toggleHeaderCompact(): void {
    const compact = !this.headerCompact();
    this.headerCompact.set(compact);
    persistBoardHeaderLayout(compact ? 'compact' : 'full');
    if (compact) this.headerPanel.set(null);
  }

  /** Hides the header, search, both rails and the chat dock, leaving a clean canvas. */
  hideAllPanels(): void {
    this.chromeHidden.set(true);
  }

  showAllPanels(): void {
    this.chromeHidden.set(false);
  }

  setViewMode(mode: BoardViewMode): void {
    const board = this.store.board();
    if (this.viewMode() === mode) return;
    this.viewMode.set(mode);
    this.applyModeChromeDefaults(mode);
    persistBoardViewMode(mode, board?.slug);
    this.composerPoint.set(null);
    this.replyingNote.set(null);
    if (mode === 'board' || mode === 'horizontal') {
      void this.store.ensureAllNotesLoaded();
    }
    if (mode === 'board') this.canvas()?.resetView();
    if (board && board.boardKind !== 'TIMELINE' && this.store.canManage()) {
      const nextBoardMode = viewModeToBoardMode(mode);
      if (board.boardMode !== nextBoardMode) {
        void this.store.saveBoard({ boardMode: nextBoardMode });
      }
    }
  }

  onSearch(search: string): void {
    this.store.setFilter({ search });
  }

  onEdit(note: BoardNoteView): void {
    this.editingNote.set(note);
  }

  async onSaveNote(patch: UpdateNoteInput): Promise<void> {
    const note = this.editingNote();
    if (!note) return;
    const updated = await this.store.updateNote(note.id, patch);
    if (updated) this.editingNote.set(null);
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
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    if (event.key.toLowerCase() !== 'z') return;
    const target = event.target as HTMLElement | null;
    if (target && (target.closest('input, textarea, select') || target.isContentEditable)) return;
    if (this.composerPoint() || this.editingNote() || this.settingsOpen() || this.inspectedModal()) return;
    if (!this.store.canUndoDelete()) return;
    event.preventDefault();
    void this.store.undoLastDelete();
  }

  onPin(note: BoardNoteView): void {
    void this.store.togglePin(note);
  }

  onFavorite(note: BoardNoteView): void {
    void this.store.toggleFavorite(note);
  }

  onReply(note: BoardNoteView): void {
    this.replyingNote.set(note);
    this.chatOpen.set(true);
  }

  onCrossRefClick(ref: BoardCrossRefView): void {
    void this.router.navigate(['/boards', ref.targetBoardSlug]);
  }

  openInspectModal(req: TimelineInspectRequest): void {
    this.inspectPayload.set({
      noteIds: req.notes.map((note) => note.id),
      title: req.title,
      subtitle: req.subtitle,
      initialIndex: req.initialIndex,
    });
  }

  onTimelineRefresh(): void {
    void this.store.syncTimelines();
  }

  onTimelineRefreshFull(): void {
    void this.store.syncTimelines(false, true);
  }

  onTimelineHide(note: BoardNoteView): void {
    void this.store.hideNote(note);
  }

  onTimelineRestore(note: BoardNoteView): void {
    void this.store.restoreNote(note);
  }

  onTodoToggle(event: { note: BoardNoteView; todoId: string }): void {
    void this.store.toggleTodo(event.note, event.todoId);
  }

  focusNote(note: BoardNoteView): void {
    this.focusedNoteId.set(note.id);
    if (this.viewMode() !== 'board') {
      this.openInspectModal({
        notes: [note],
        initialIndex: 0,
        title: note.title || note.actorName,
        subtitle: `${note.dateKey} · ${note.time}`,
      });
    } else {
      this.canvas()?.centerOnNote(note);
    }
    if (this.focusTimer) clearTimeout(this.focusTimer);
    this.focusTimer = setTimeout(() => this.focusedNoteId.set(null), 2400);
  }

  async saveSettings(patch: UpdateBoardInput): Promise<void> {
    const saved = await this.store.saveBoard(patch);
    if (saved) this.settingsOpen.set(false);
  }

  async addMember(member: BoardMemberInput): Promise<void> {
    await this.store.addMember(member);
  }

  async removeMember(profileId: string): Promise<void> {
    await this.store.removeMember(profileId);
  }

  private resetOverlays(): void {
    this.canvas()?.resetView();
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
    const wide = typeof window === 'undefined' ? true : window.innerWidth >= 1200;
    this.leftOpen.set(mode === 'board' && wide);
    this.rightOpen.set(mode === 'board' && (typeof window === 'undefined' ? true : window.innerWidth >= 900));
    this.chatOpen.set(mode !== 'diary');
  }
}


