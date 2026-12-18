import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  BoardActor,
  BoardNoteView,
  BoardView,
  CreateNoteInput,
  CreateNoteMediaInput,
  NoteStyle,
  normalizeTags,
} from '@lemon/boards-sdk';
import { BoardsApiService, toErrorMessage } from '../core/boards-api.service';
import { NOTE_STYLE_META, toActorSelectOptions } from '../core/board-style.utils';
import { CloudThemedSelectComponent } from '@lemon/universe-ui';
import {
  extractImageFilesFromClipboard,
  inferStyleFromMedia,
  uploadMediaBatch,
} from '../core/clipboard-media.utils';
import { diaryDayLabel } from '../core/timeline-diary.utils';
import { ToastService } from '../core/toast.service';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';

export interface DiaryOpenComposerEvent {
  dateKey?: string;
  time?: string;
  content?: string;
  tags?: string;
  style?: NoteStyle;
}

const QUICK_STYLES: readonly NoteStyle[] = ['MESSAGE', 'IDEA', 'STICKY', 'CLUSTER'];

/**
 * Inline quick-add bar for Diary mode: single-line fast capture with Enter-to-send,
 * optional #tags / style / date-time controls, and smooth expansion & send feedback.
 */
@Component({
  selector: 'app-diary-quick-add',
  standalone: true,
  imports: [ActorAvatarComponent, CloudThemedSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './diary-quick-add.component.html',
})
export class DiaryQuickAddComponent implements OnDestroy {
  private readonly api = inject(BoardsApiService);
  private readonly toast = inject(ToastService);
  private readonly textInput = viewChild<ElementRef<HTMLTextAreaElement>>('textInput');
  private sendPulseTimer?: ReturnType<typeof setTimeout>;
  private lastResetToken = 0;

  readonly board = input.required<BoardView>();
  readonly actors = input<BoardActor[]>([]);
  readonly selectedActorId = input<string | null>(null);
  readonly busy = input(false);
  readonly defaultDateKey = input<string | null>(null);
  readonly inlineDayMode = input(false);
  readonly replyToNote = input<BoardNoteView | null>(null);
  readonly resetToken = input(0);
  readonly composerOpen = input(false);

  readonly create = output<CreateNoteInput>();
  readonly actorChange = output<string | null>();
  readonly clearReply = output<void>();
  readonly openFull = output<DiaryOpenComposerEvent>();
  readonly closeFull = output<void>();
  readonly cancel = output<void>();

  readonly content = signal('');
  readonly tagsText = signal('');
  readonly style = signal<NoteStyle>('MESSAGE');
  readonly customDateKey = signal<string | null>(null);
  readonly customTime = signal('');
  readonly showDatePicker = signal(false);
  readonly expanded = signal(false);
  readonly justSent = signal(false);
  readonly uploading = signal(false);
  readonly media = signal<CreateNoteMediaInput[]>([]);

  readonly quickStyles = QUICK_STYLES;
  readonly styleMeta = NOTE_STYLE_META;
  readonly actorOptions = computed(() => toActorSelectOptions(this.actors()));

  readonly selectedActor = computed<BoardActor | null>(
    () => this.actors().find((actor) => actor.id === this.selectedActorId()) ?? this.actors()[0] ?? null,
  );

  readonly effectiveDateKey = computed(() => this.customDateKey() ?? this.defaultDateKey());

  readonly targetDayLabel = computed(() => {
    const key = this.effectiveDateKey();
    return key ? diaryDayLabel(key) : 'Сегодня';
  });

  readonly hasCustomSchedule = computed(() =>
    Boolean(this.effectiveDateKey() || this.customTime().trim()),
  );

  readonly showExtras = computed(
    () =>
      this.expanded() ||
      this.inlineDayMode() ||
      this.composerOpen() ||
      Boolean(
        this.content().trim() ||
          this.tagsText().trim() ||
          this.media().length > 0 ||
          this.customDateKey() ||
          this.customTime() ||
          this.style() !== 'MESSAGE',
      ),
  );

  readonly canSubmit = computed(
    () => !this.busy() && !this.uploading() && Boolean(this.content().trim() || this.media().length > 0),
  );

  readonly placeholder = computed(() =>
    this.inlineDayMode()
      ? `Новая запись за ${this.targetDayLabel()}…`
      : 'Быстрая запись в дневник…',
  );

  constructor() {
    afterNextRender(() => {
      if (this.inlineDayMode()) {
        this.focus();
      }
    });

    effect(
      () => {
        const token = this.resetToken();
        if (token > this.lastResetToken) {
          this.lastResetToken = token;
          this.resetDraft();
        }
      },
      { allowSignalWrites: true },
    );
  }

  ngOnDestroy(): void {
    if (this.sendPulseTimer) clearTimeout(this.sendPulseTimer);
  }

  focus(): void {
    this.expanded.set(true);
    requestAnimationFrame(() => {
      this.textInput()?.nativeElement.focus();
    });
  }

  onFocus(): void {
    this.expanded.set(true);
  }

  onContentInput(event: Event): void {
    const el = event.target as HTMLTextAreaElement;
    this.content.set(el.value);
    this.syncTextareaHeight(el);
  }

  onTagsInput(event: Event): void {
    this.tagsText.set((event.target as HTMLInputElement).value);
  }

  onActorSelect(event: Event): void {
    this.actorChange.emit((event.target as HTMLSelectElement).value || null);
  }

  onDateInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.customDateKey.set(val || null);
  }

  onTimeInput(event: Event): void {
    this.customTime.set((event.target as HTMLInputElement).value);
  }

  clearSchedule(): void {
    this.customDateKey.set(null);
    this.customTime.set('');
    this.showDatePicker.set(false);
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
    this.expanded.set(true);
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
      this.toast.error(toErrorMessage(err));
    } finally {
      this.uploading.set(false);
    }
  }

  removeMedia(index: number): void {
    this.media.update((list) => list.filter((_, i) => i !== index));
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
      if (this.inlineDayMode()) {
        this.cancel.emit();
        return;
      }
      if (!this.content().trim() && !this.tagsText().trim()) {
        this.expanded.set(false);
        this.showDatePicker.set(false);
        this.textInput()?.nativeElement.blur();
      }
      return;
    }

    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.submit();
      return;
    }

    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
      event.preventDefault();
      this.submit();
    }
  }

  submit(): void {
    if (!this.canSubmit()) return;
    const board = this.board();
    const dateKey = this.effectiveDateKey()?.trim() || undefined;
    const time = this.customTime().trim() || undefined;
    this.triggerSendPulse();
    this.create.emit({
      x: Math.round(board.width / 2),
      y: Math.round(board.height / 2),
      content: this.content().trim(),
      style: this.style(),
      tags: normalizeTags(this.tagsText()),
      actorId: this.selectedActor()?.id ?? undefined,
      dateKey,
      time,
      replyToNoteId: this.replyToNote()?.id,
      media: this.media(),
      hasPin: true,
    });
  }

  requestFullComposer(): void {
    if (this.composerOpen()) {
      this.closeFull.emit();
      return;
    }
    this.openFull.emit({
      dateKey: this.effectiveDateKey() ?? undefined,
      time: this.customTime().trim() || undefined,
      content: this.content(),
      tags: this.tagsText(),
      style: this.style(),
    });
  }

  private triggerSendPulse(): void {
    this.justSent.set(true);
    if (this.sendPulseTimer) clearTimeout(this.sendPulseTimer);
    this.sendPulseTimer = setTimeout(() => this.justSent.set(false), 450);
  }

  private resetDraft(): void {
    this.content.set('');
    this.tagsText.set('');
    this.style.set('MESSAGE');
    this.media.set([]);
    this.customDateKey.set(null);
    this.customTime.set('');
    this.showDatePicker.set(false);
    if (!this.inlineDayMode()) {
      this.expanded.set(false);
    }
    const el = this.textInput()?.nativeElement;
    if (el) {
      el.value = '';
      el.style.height = 'auto';
    }
  }

  private syncTextareaHeight(el: HTMLTextAreaElement): void {
    el.style.height = 'auto';
    el.style.height = `${Math.min(168, Math.max(36, el.scrollHeight))}px`;
  }
}
