import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { BoardMemberInput, BoardNoteView, NoteStyle, UpdateBoardInput, UpdateNoteInput } from '@lemon/boards-sdk';
import { BoardWorkspaceStore } from '../../core/board-workspace.store';
import { ToastService } from '../../core/toast.service';
import { BoardCanvasComponent } from '../../boards/board-canvas.component';
import { BoardMacroDockComponent } from '../../boards/board-macro-dock.component';
import { BoardMacroKind } from '../../boards/board-macro-dock.component';
import { defaultEventAt } from '../../core/board-style.utils';
import { BoardSettingsModalComponent } from '../../boards/board-settings-modal.component';
import { BoardStatsView, BoardTopbarComponent } from '../../boards/board-topbar.component';
import { BoardToolbarComponent } from '../../boards/board-toolbar.component';
import { NoteEditModalComponent } from '../../boards/note-edit-modal.component';
import { PinnedTrayComponent } from '../../boards/pinned-tray.component';
import { ComposerPoint, QuickNoteComposerComponent } from '../../boards/quick-note-composer.component';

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
    BoardToolbarComponent,
    BoardCanvasComponent,
    BoardMacroDockComponent,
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
  private subscription?: Subscription;
  private focusTimer?: ReturnType<typeof setTimeout>;

  readonly store = inject(BoardWorkspaceStore);
  readonly composerPoint = signal<ComposerPoint | null>(null);
  readonly composerPrefill = signal<ComposerPrefill>(EMPTY_PREFILL);
  readonly editingNote = signal<BoardNoteView | null>(null);
  readonly settingsOpen = signal(false);
  readonly pinnedOpen = signal(false);
  readonly focusedNoteId = signal<string | null>(null);

  readonly stats = computed<BoardStatsView>(() => ({
    notes: this.store.notes().length,
    pinned: this.store.pinnedNotes().length,
    media: this.store.mediaCount(),
    todo: this.store.todoProgress(),
  }));

  ngOnInit(): void {
    this.subscription = this.route.paramMap.subscribe((params) => {
      const slug = params.get('slug');
      if (!slug) return;
      this.resetOverlays();
      void this.store.load(slug);
    });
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

  onTodoToggle(event: { note: BoardNoteView; todoId: string }): void {
    void this.store.toggleTodo(event.note, event.todoId);
  }

  focusNote(note: BoardNoteView): void {
    this.pinnedOpen.set(false);
    this.focusedNoteId.set(note.id);
    if (this.focusTimer) clearTimeout(this.focusTimer);
    this.focusTimer = setTimeout(() => {
      const element = document.querySelector(`[data-note-id="${CSS.escape(note.id)}"]`);
      element?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    }, 30);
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
    this.composerPoint.set(null);
    this.editingNote.set(null);
    this.settingsOpen.set(false);
    this.pinnedOpen.set(false);
    this.focusedNoteId.set(null);
  }
}


