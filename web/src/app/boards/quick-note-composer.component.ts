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
  NoteStyle,
  normalizeTags,
} from '@lemon/boards-sdk';
import { BoardsApiService } from '../core/boards-api.service';
import { NOTE_STYLE_META, toDatetimeLocalValue } from '../core/board-style.utils';
import { ToastService } from '../core/toast.service';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';

export interface ComposerPoint {
  x: number;
  y: number;
  clientX: number;
  clientY: number;
  dateKey?: string;
  time?: string;
}

@Component({
  selector: 'app-quick-note-composer',
  standalone: true,
  imports: [ActorAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quick-note-composer.component.html',
  host: {
    '(document:keydown.escape)': 'onEscape($event)',
  },
})
export class QuickNoteComposerComponent implements OnInit {
  private readonly api = inject(BoardsApiService);
  private readonly toast = inject(ToastService);
  private readonly textarea = viewChild<ElementRef<HTMLTextAreaElement>>('contentInput');

  readonly point = input.required<ComposerPoint>();
  readonly board = input.required<BoardView>();
  readonly actors = input<BoardActor[]>([]);
  readonly busy = input(false);
  readonly actorId = model<string | null>(null);
  readonly initialStyle = input<NoteStyle>('MESSAGE');
  readonly initialContent = input('');
  readonly initialTags = input('');
  readonly initialTodoText = input('');
  readonly initialEventAt = input<string | null>(null);
  readonly replyToNote = input<BoardNoteView | null>(null);

  readonly create = output<CreateNoteInput>();
  readonly cancel = output<void>();

  readonly title = signal('');
  readonly content = signal('');
  readonly style = signal<NoteStyle>('MESSAGE');
  readonly accent = signal<AccentColor>('lavender');
  readonly tagsText = signal('');
  readonly todoText = signal('');
  readonly eventAt = signal<string | null>(null);
  readonly dateKey = signal('');
  readonly time = signal('');
  readonly linkTitle = signal('');
  readonly linkUrl = signal('');
  readonly pinned = signal(false);
  readonly favorite = signal(false);
  readonly showTodos = signal(false);
  readonly showLink = signal(false);
  readonly uploading = signal(false);
  readonly media = signal<CreateNoteMediaInput[]>([]);

  readonly styles: readonly NoteStyle[] = NOTE_STYLES;
  readonly accents: readonly AccentColor[] = ACCENT_COLORS;
  readonly accentTokens = NOTE_ACCENT_TOKENS;
  readonly styleMeta = NOTE_STYLE_META;
  readonly toDatetimeLocalValue = toDatetimeLocalValue;

  readonly selectedActor = computed<BoardActor | null>(
    () => this.actors().find((actor) => actor.id === this.actorId()) ?? this.actors()[0] ?? null,
  );
  readonly flipX = computed(() => this.point().clientX + 380 > window.innerWidth);
  readonly flipY = computed(() => this.point().clientY + 400 > window.innerHeight);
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
    if (this.initialStyle() === 'CALENDAR' && !this.eventAt()) {
      this.eventAt.set(new Date().toISOString());
    }
    if (this.point().dateKey) this.dateKey.set(this.point().dateKey!);
    if (this.point().time) this.time.set(this.point().time!);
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

  onActor(event: Event): void {
    this.actorId.set((event.target as HTMLSelectElement).value || null);
  }

  async onFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    if (!files.length) return;
    this.uploading.set(true);
    try {
      for (const file of files.slice(0, 4)) {
        const uploaded = await this.api.uploadMedia(file, this.content().slice(0, 120) || undefined);
        this.media.update((list) => [...list, uploaded]);
        if (this.style() === 'MESSAGE' || this.style() === 'STICKY' || this.style() === 'CLUSTER') {
          this.style.set(uploaded.kind === 'AUDIO' ? 'AUDIO' : uploaded.kind === 'VIDEO' ? 'VIDEO' : 'PHOTO');
        }
      }
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      this.uploading.set(false);
      input.value = '';
    }
  }

  removeMedia(index: number): void {
    this.media.update((list) => list.filter((_, itemIndex) => itemIndex !== index));
  }

  submit(): void {
    if (!this.canSubmit()) return;
    const todoItems = this.todoText()
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((title) => ({ title }));
    const replyTarget = this.replyToNote();
    const input: CreateNoteInput = {
      x: this.point().x,
      y: this.point().y,
      title: this.title().trim() || null,
      content: this.content().trim(),
      style: this.style(),
      accentColor: this.accent(),
      tags: normalizeTags(this.tagsText()),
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
      hasPin: true,
    };
    this.create.emit(input);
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
    // An open modal sits above the popover and owns Escape while it is visible.
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    event.stopPropagation();
    this.cancel.emit();
  }
}

