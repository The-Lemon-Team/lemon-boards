import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  ACCENT_COLORS,
  NOTE_STYLES,
  AccentColor,
  BoardActor,
  BoardNoteView,
  BoardView,
  CreateNoteInput,
  CreateNoteMediaInput,
  NOTE_ACCENT_TOKENS,
  NoteGeoLocation,
  NoteStyle,
  SimpleBoardTab,
  normalizeTags,
} from '@lemon/boards-sdk';
import { BoardsApiService } from '../core/boards-api.service';
import { NOTE_STYLE_META, toActorSelectOptions, toDatetimeLocalValue } from '../core/board-style.utils';
import { CloudThemedSelectComponent } from '@lemon/universe-ui';
import { extractInlineHashtags, extractTodoItemsFromText } from '../core/board-workspace.types';
import {
  extractImageFilesFromClipboard,
  inferStyleFromMedia,
  uploadMediaBatch,
} from '../core/clipboard-media.utils';
import { ToastService } from '../core/toast.service';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';
import { NoteGeoPickerComponent } from '../globe/note-geo-picker.component';

export interface ComposerPoint {
  x: number;
  y: number;
  clientX: number;
  clientY: number;
  dateKey?: string;
  time?: string;
}

export interface QuickNoteSubmitEvent {
  input: CreateNoteInput;
  pinToSimpleBoardIds: string[];
}

@Component({
  selector: 'app-quick-note-composer',
  standalone: true,
  imports: [ActorAvatarComponent, CloudThemedSelectComponent, NoteGeoPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quick-note-composer.component.html',
  host: {
    '(document:keydown.escape)': 'onEscape($event)',
  },
})
export class QuickNoteComposerComponent implements OnInit {
  private readonly api = inject(BoardsApiService);
  private readonly toast = inject(ToastService);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly textarea = viewChild<ElementRef<HTMLTextAreaElement>>('contentInput');

  readonly point = input.required<ComposerPoint>();
  readonly board = input.required<BoardView>();
  readonly actors = input<BoardActor[]>([]);
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly defaultSimpleBoardId = input<string | null>(null);
  readonly busy = input(false);
  readonly actorId = model<string | null>(null);
  readonly initialStyle = input<NoteStyle>('MESSAGE');
  readonly initialContent = input('');
  readonly initialTags = input('');
  readonly initialTodoText = input('');
  readonly initialEventAt = input<string | null>(null);
  readonly initialGeo = input<NoteGeoLocation | null>(null);
  readonly replyToNote = input<BoardNoteView | null>(null);

  readonly create = output<QuickNoteSubmitEvent>();
  readonly cancel = output<void>();

  readonly title = signal('');
  readonly content = signal('');
  readonly style = signal<NoteStyle>('MESSAGE');
  readonly accent = signal<AccentColor>('lavender');
  readonly tagsText = signal('');
  readonly todoText = signal('');
  readonly eventAt = signal<string | null>(null);
  readonly geo = signal<NoteGeoLocation | null>(null);
  readonly dateKey = signal('');
  readonly time = signal('');
  readonly linkTitle = signal('');
  readonly linkUrl = signal('');
  readonly pinned = signal(false);
  readonly favorite = signal(false);
  readonly showTodos = signal(false);
  readonly showLink = signal(false);
  readonly showGeo = signal(false);
  readonly uploading = signal(false);
  readonly media = signal<CreateNoteMediaInput[]>([]);
  readonly targetSimpleBoardIds = signal<string[]>([]);

  readonly styles: readonly NoteStyle[] = NOTE_STYLES;
  readonly accents: readonly AccentColor[] = ACCENT_COLORS;
  readonly accentTokens = NOTE_ACCENT_TOKENS;
  readonly styleMeta = NOTE_STYLE_META;
  readonly toDatetimeLocalValue = toDatetimeLocalValue;

  readonly selectedActor = computed<BoardActor | null>(
    () => this.actors().find((actor) => actor.id === this.actorId()) ?? this.actors()[0] ?? null,
  );
  readonly flipX = computed(() => this.point().clientX + 360 > window.innerWidth);
  readonly flipY = computed(() => this.point().clientY + (this.showGeo() ? 520 : 400) > window.innerHeight);
  readonly clampedLeft = computed(() => {
    const raw = this.point().clientX;
    const w = 340;
    return this.flipX()
      ? Math.max(w + 16, Math.min(window.innerWidth - 12, raw))
      : Math.max(12, Math.min(window.innerWidth - w - 12, raw));
  });
  readonly clampedTop = computed(() => {
    const raw = this.point().clientY;
    const estH = Math.min(this.showGeo() ? 520 : 400, window.innerHeight - 92);
    return this.flipY()
      ? Math.max(estH + 74, Math.min(window.innerHeight - 12, raw))
      : Math.max(74, Math.min(window.innerHeight - estH - 12, raw));
  });
  readonly canSubmit = computed(
    () =>
      !this.busy() &&
      !this.uploading() &&
      Boolean(this.content().trim() || this.media().length > 0 || this.todoText().trim()),
  );

  constructor() {
    afterNextRender(() => {
      const textarea = this.textarea()?.nativeElement;
      if (!textarea) return;
      textarea.focus();
      if (this.content()) textarea.select();
    });
  }

  ngOnInit(): void {
    this.style.set(this.initialStyle());
    if (this.initialContent()) this.content.set(this.initialContent());
    if (this.initialTags()) this.tagsText.set(this.initialTags());
    if (this.initialTodoText()) this.todoText.set(this.initialTodoText());
    if (this.initialStyle() === 'TODO') this.showTodos.set(true);
    if (this.initialEventAt()) this.eventAt.set(this.initialEventAt());
    if (this.initialGeo()) {
      this.geo.set(this.initialGeo());
      this.showGeo.set(true);
    }
    if (this.initialStyle() === 'CALENDAR' && !this.eventAt()) {
      this.eventAt.set(new Date().toISOString());
    }
    if (this.point().dateKey) this.dateKey.set(this.point().dateKey!);
    if (this.point().time) this.time.set(this.point().time!);
    const defaultSb = this.defaultSimpleBoardId();
    if (defaultSb && this.simpleBoards().some((sb) => sb.id === defaultSb)) {
      this.targetSimpleBoardIds.set([defaultSb]);
    }
  }

  toggleSimpleBoardTarget(id: string): void {
    this.targetSimpleBoardIds.update((list) =>
      list.includes(id) ? list.filter((item) => item !== id) : [...list, id],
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

  setTodoText(event: Event): void {
    this.todoText.set((event.target as HTMLTextAreaElement).value);
  }

  setEventAt(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.eventAt.set(value ? new Date(value).toISOString() : null);
  }

  setLinkTitle(event: Event): void {
    this.linkTitle.set((event.target as HTMLInputElement).value);
  }

  setLinkUrl(event: Event): void {
    this.linkUrl.set((event.target as HTMLInputElement).value);
  }

  readonly actorSelectOptions = computed(() =>
    toActorSelectOptions(this.actors(), { value: '', label: 'Без персонажа', emoji: '✨' }),
  );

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
      const uploaded = await uploadMediaBatch(this.api, files, this.content().slice(0, 120) || undefined);
      if (uploaded.length) {
        this.media.update((list) => [...list, ...uploaded]);
        this.style.update((cur) => inferStyleFromMedia(cur, uploaded));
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
    if (!this.canSubmit()) return;
    const explicitTodos = extractTodoItemsFromText(this.todoText());
    const todoItems =
      explicitTodos.length > 0
        ? explicitTodos
        : this.style() === 'TODO'
          ? extractTodoItemsFromText(this.content())
          : [];
    const replyTarget = this.replyToNote();
    const input: CreateNoteInput = {
      x: this.point().x,
      y: this.point().y,
      title: this.title().trim() || null,
      content: this.content().trim(),
      style: this.style(),
      accentColor: this.accent(),
      tags: normalizeTags([...normalizeTags(this.tagsText()), ...extractInlineHashtags(this.content())]),
      actorId: this.actorId() ?? undefined,
      isPinned: this.pinned(),
      isFavorite: this.favorite(),
      dateKey: this.dateKey().trim() || undefined,
      time: this.time().trim() || undefined,
      replyToNoteId: replyTarget?.id,
      media: this.media(),
      todoItems: todoItems.length ? todoItems : undefined,
      linkTitle: this.linkTitle().trim() || undefined,
      linkUrl: this.linkUrl().trim() || undefined,
      eventAt: this.style() === 'CALENDAR' ? this.eventAt() : null,
      geo: this.geo(),
      hasPin: true,
    };
    this.create.emit({ input, pinToSimpleBoardIds: this.targetSimpleBoardIds() });
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      this.submit();
    }
  }

  /** Escape closes the popover from anywhere on the page, not only while it is focused. */
  onEscape(event: KeyboardEvent): void {
    if (this.busy()) return;
    // An open modal outside this popover sits above it and owns Escape while visible.
    const hostEl = this.hostRef.nativeElement;
    const otherModalOpen = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]')).some(
      (el) => !hostEl.contains(el),
    );
    if (otherModalOpen) return;
    event.stopPropagation();
    this.cancel.emit();
  }
}

