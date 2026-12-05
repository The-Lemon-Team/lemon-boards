import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { BoardMemberInput, BoardNoteView, NoteStyle, UpdateBoardInput, UpdateNoteInput } from '@lemon/boards-sdk';
import { ChatSendEvent } from '@lemon/universe-ui';
import { BoardChatDockComponent } from '../../boards/board-chat-dock.component';
import { BoardChromeRestoreComponent } from '../../boards/board-chrome-restore.component';
import { BoardFeedViewComponent } from '../../boards/board-feed-view.component';
import { BoardMessageHistoryComponent } from '../../boards/board-message-history.component';
import { BoardSearchIslandComponent } from '../../boards/board-search-island.component';
import { BoardWorkspaceStore } from '../../core/board-workspace.store';
import { BoardViewMode, persistBoardViewMode, readBoardViewMode } from '../../core/board-view-mode';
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
    BoardFeedViewComponent,
    TimelineBoardViewComponent,
    BoardSceneryComponent,
    BoardMacroDockComponent,
    BoardSearchIslandComponent,
    BoardChromeRestoreComponent,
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
  templateUrl: './board-workspace.page.html',
})
export class BoardWorkspacePage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly canvas = viewChild(BoardCanvasComponent);
  private subscription?: Subscription;
  private focusTimer?: ReturnType<typeof setTimeout>;

  readonly store = inject(BoardWorkspaceStore);
  readonly isTimeline = computed(() => this.store.board()?.boardKind === 'TIMELINE');
  readonly composerPoint = signal<ComposerPoint | null>(null);
  readonly composerPrefill = signal<ComposerPrefill>(EMPTY_PREFILL);
  readonly editingNote = signal<BoardNoteView | null>(null);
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

  readonly styleVars = computed<Record<string, string>>(() => {
    const board = this.store.board();
    return board ? boardStyleVars(board.style) : {};
  });

  readonly stats = computed<BoardStatsView>(() => ({
    notes: this.store.notes().length,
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
    void this.autoSyncTimeline();
  }

  /** A diary refreshes itself on open; no realtime channel exists between the apps. */
  private async autoSyncTimeline(): Promise<void> {
    const board = this.store.board();
    if (!board || board.boardKind !== 'TIMELINE' || !board.timelinesBoardSlug) return;
    const last = board.timelinesSyncedAt ? new Date(board.timelinesSyncedAt).getTime() : 0;
    if (Date.now() - last < 60_000) return;
    await this.store.syncTimelines(true);
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    if (this.focusTimer) clearTimeout(this.focusTimer);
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

  openComposerAtCenter(): void {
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
      clientX: Math.round(window.innerWidth / 2),
      clientY: Math.max(180, Math.round(window.innerHeight / 2) - 120),
    });
  }

  async onCreate(input: Parameters<BoardWorkspaceStore['createNote']>[0]): Promise<void> {
    const note = await this.store.createNote(input);
    if (note) this.composerPoint.set(null);
  }

  /** Chat composer writes a normal board note at the canvas centre. */
  onChatSend(event: ChatSendEvent): void {
    const board = this.store.board();
    if (!board) return;
    // Spread consecutive chat messages around the centre instead of stacking them exactly.
    const slot = this.store.notes().length % 5;
    const offset = slot - 2;
    void this.store.createNote({
      x: Math.round(board.width / 2 + offset * 64),
      y: Math.round(board.height / 2 + offset * 38),
      content: event.text,
      style: 'MESSAGE',
      tags: event.tags,
    });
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
    if (this.viewMode() === mode) return;
    this.viewMode.set(mode);
    persistBoardViewMode(mode);
    this.composerPoint.set(null);
    if (mode === 'board') this.canvas()?.resetView();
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
    await this.store.deleteNote(noteId);
    if (this.editingNote()?.id === noteId) this.editingNote.set(null);
  }

  onPin(note: BoardNoteView): void {
    void this.store.togglePin(note);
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
    this.canvas()?.centerOnNote(note);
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
    this.editingNote.set(null);
    this.settingsOpen.set(false);
    this.headerPanel.set(null);
    this.headerCompact.set(readBoardHeaderLayout() === 'compact');
    this.chromeHidden.set(false);
    this.leftOpen.set(typeof window === 'undefined' ? true : window.innerWidth >= 1200);
    this.rightOpen.set(typeof window === 'undefined' ? true : window.innerWidth >= 900);
    this.chatOpen.set(true);
    this.focusedNoteId.set(null);
  }
}


