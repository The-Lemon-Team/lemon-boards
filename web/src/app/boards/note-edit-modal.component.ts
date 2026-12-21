import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import {
  ACCENT_COLORS,
  AccentColor,
  BoardActor,
  BoardNoteView,
  CreateNoteMediaInput,
  NOTE_ACCENT_TOKENS,
  NOTE_STYLES,
  NoteGeoLocation,
  NoteStyle,
  TodoPriority,
  UpdateNoteInput,
  computeTodoProgress,
  normalizeTags,
} from '@lemon/boards-sdk';
import { BoardsApiService } from '../core/boards-api.service';
import { NOTE_STYLE_META, toActorSelectOptions, toDatetimeLocalValue } from '../core/board-style.utils';
import { extractImageFilesFromClipboard, uploadMediaBatch } from '../core/clipboard-media.utils';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';
import { ToastService } from '../core/toast.service';
import { CloudThemedSelectComponent } from '@lemon/universe-ui';
import { NoteGeoPickerComponent } from '../lab/globe/note-geo-picker.component';

interface TodoRow {
  key: number;
  id?: string;
  title: string;
  completed: boolean;
  priority: TodoPriority;
}

@Component({
  selector: 'app-note-edit-modal',
  standalone: true,
  imports: [ModalOverlayDirective, CloudThemedSelectComponent, NoteGeoPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './note-edit-modal.component.html',
})
export class NoteEditModalComponent implements OnInit {
  private readonly api = inject(BoardsApiService);
  private readonly toast = inject(ToastService);

  readonly note = input.required<BoardNoteView>();
  readonly actors = input<BoardActor[]>([]);
  readonly busy = input(false);

  readonly save = output<UpdateNoteInput>();
  readonly deleted = output<string>();
  readonly closed = output<void>();

  readonly styles: readonly NoteStyle[] = NOTE_STYLES;
  readonly accents: readonly AccentColor[] = ACCENT_COLORS;
  readonly accentTokens = NOTE_ACCENT_TOKENS;
  readonly styleMeta = NOTE_STYLE_META;
  readonly toDatetimeLocalValue = toDatetimeLocalValue;
  readonly priorities: TodoPriority[] = ['LOW', 'MEDIUM', 'HIGH'];

  readonly title = signal('');
  readonly content = signal('');
  readonly style = signal<NoteStyle>('MESSAGE');
  readonly accent = signal<AccentColor>('lavender');
  readonly tagsText = signal('');
  readonly pinned = signal(false);
  readonly favorite = signal(false);
  readonly dateKey = signal('');
  readonly time = signal('');
  readonly linkTitle = signal('');
  readonly linkUrl = signal('');
  readonly eventAt = signal<string | null>(null);
  readonly geo = signal<NoteGeoLocation | null>(null);
  readonly actorId = signal('');
  readonly media = signal<CreateNoteMediaInput[]>([]);
  readonly todoRows = signal<TodoRow[]>([]);
  readonly uploading = signal(false);
  private nextKey = 1;

  readonly todoStats = computed(() => computeTodoProgress(this.todoRows()));
  readonly actorOptions = computed(() =>
    toActorSelectOptions(this.actors(), { value: '', label: 'Без персонажа', emoji: '✨' }),
  );

  ngOnInit(): void {
    const note = this.note();
    this.title.set(note.title ?? '');
    this.content.set(note.content);
    this.style.set(note.style);
    this.accent.set(note.accentColor);
    this.tagsText.set(note.tags.join(', '));
    this.pinned.set(note.isPinned);
    this.favorite.set(note.isFavorite);
    this.dateKey.set(note.dateKey ?? '');
    this.time.set(note.time ?? '');
    this.linkTitle.set(note.linkTitle ?? '');
    this.linkUrl.set(note.linkUrl ?? '');
    this.eventAt.set(note.eventAt);
    this.geo.set(note.geo ?? null);
    const matchedActor =
      (note.actorId && this.actors().find((a) => a.id === note.actorId)) ||
      this.actors().find((a) => a.name.toLowerCase() === (note.actorName || '').trim().toLowerCase());
    this.actorId.set(matchedActor?.id ?? note.actorId ?? '');
    this.media.set(
      note.media.map((item) => ({
        id: item.id,
        mediaAssetId: item.mediaAssetId,
        url: item.url,
        thumbnailUrl: item.thumbnailUrl,
        filename: item.filename,
        mimeType: item.mimeType,
        sizeBytes: item.sizeBytes,
        kind: item.kind,
        durationSeconds: item.durationSeconds,
        width: item.width,
        height: item.height,
        caption: item.caption,
      })),
    );
    this.todoRows.set(
      note.todoItems.map((item) => ({
        key: this.nextKey++,
        id: item.id,
        title: item.title,
        completed: item.completed,
        priority: item.priority,
      })),
    );
  }

  setTitle(event: Event): void {
    this.title.set((event.target as HTMLInputElement).value);
  }

  setDateKey(event: Event): void {
    this.dateKey.set((event.target as HTMLInputElement).value);
  }

  setTime(event: Event): void {
    this.time.set((event.target as HTMLInputElement).value);
  }

  setContent(event: Event): void {
    this.content.set((event.target as HTMLTextAreaElement).value);
  }

  setTags(event: Event): void {
    this.tagsText.set((event.target as HTMLInputElement).value);
  }

  setLinkTitle(event: Event): void {
    this.linkTitle.set((event.target as HTMLInputElement).value);
  }

  setLinkUrl(event: Event): void {
    this.linkUrl.set((event.target as HTMLInputElement).value);
  }

  setEventAt(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.eventAt.set(value ? new Date(value).toISOString() : null);
  }

  setActor(event: Event): void {
    this.actorId.set((event.target as HTMLSelectElement).value);
  }

  addTodo(): void {
    this.todoRows.update((rows) => [
      ...rows,
      { key: this.nextKey++, title: '', completed: false, priority: 'MEDIUM' },
    ]);
  }

  updateTodoTitle(key: number, event: Event): void {
    const title = (event.target as HTMLInputElement).value;
    this.todoRows.update((rows) => rows.map((row) => (row.key === key ? { ...row, title } : row)));
  }

  updateTodoPriority(key: number, event: Event): void {
    const priority = (event.target as HTMLSelectElement).value as TodoPriority;
    this.todoRows.update((rows) => rows.map((row) => (row.key === key ? { ...row, priority } : row)));
  }

  toggleTodo(key: number): void {
    this.todoRows.update((rows) =>
      rows.map((row) => (row.key === key ? { ...row, completed: !row.completed } : row)),
    );
  }

  removeTodo(key: number): void {
    this.todoRows.update((rows) => rows.filter((row) => row.key !== key));
  }

  async onFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    await this.uploadFiles(files);
  }

  async onPaste(event: ClipboardEvent): Promise<void> {
    const files = extractImageFilesFromClipboard(event);
    if (!files.length) return;
    event.preventDefault();
    await this.uploadFiles(files);
  }

  private async uploadFiles(files: readonly File[]): Promise<void> {
    this.uploading.set(true);
    try {
      const uploaded = await uploadMediaBatch(this.api, files);
      if (uploaded.length) {
        this.media.update((list) => [...list, ...uploaded]);
      }
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      this.uploading.set(false);
    }
  }

  removeMedia(index: number): void {
    this.media.update((list) => list.filter((_, itemIndex) => itemIndex !== index));
  }

  submit(): void {
    const patch: UpdateNoteInput = {
      title: this.title().trim() || null,
      content: this.content().trim(),
      style: this.style(),
      accentColor: this.accent(),
      tags: normalizeTags(this.tagsText()),
      isPinned: this.pinned(),
      isFavorite: this.favorite(),
      dateKey: this.dateKey().trim() || undefined,
      time: this.time().trim() || undefined,
      linkTitle: this.linkTitle().trim() || null,
      linkUrl: this.linkUrl().trim() || null,
      eventAt: this.style() === 'CALENDAR' ? this.eventAt() : null,
      geo: this.geo(),
      actorId: this.actorId() || null,
      media: this.media(),
      todoItems: this.todoRows()
        .filter((row) => row.title.trim())
        .map((row) => ({ id: row.id, title: row.title.trim(), completed: row.completed, priority: row.priority })),
    };
    this.save.emit(patch);
  }
}
