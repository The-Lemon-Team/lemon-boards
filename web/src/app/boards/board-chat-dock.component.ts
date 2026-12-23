import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { BoardActor, BoardView, CreateNoteMediaInput } from '@lemon/boards-sdk';
import { ChatComposerActor, ChatComposerComponent, ChatSendEvent } from '@lemon/universe-ui';
import { BoardsApiService, toErrorMessage } from '../core/boards-api.service';
import { boardActorToComposerActor } from '../core/board-chat.utils';
import { BoardViewMode } from '../core/board-view-mode';
import { BoardChatSendEvent } from '../core/board-workspace.types';
import { extractImageFilesFromClipboard, uploadMediaBatch } from '../core/clipboard-media.utils';
import { ToastService } from '../core/toast.service';
import { BoardMacroKind } from './board-macro-dock.component';

const MINI_MACROS: ReadonlyArray<{ kind: BoardMacroKind; icon: string; title: string }> = [
  { kind: 'AUDIO', icon: '🎧', title: 'Музыка' },
  { kind: 'PHOTO', icon: '🖼️', title: 'Фото' },
  { kind: 'VIDEO', icon: '🎬', title: 'Видео' },
  { kind: 'CALENDAR', icon: '📅', title: 'Календарь' },
  { kind: 'TODO', icon: '✅', title: 'Todolist' },
  { kind: 'IDEA', icon: '💡', title: 'Идея' },
];

/**
 * Unified bottom chat island across Board, Feed, Horizontal, and Desktop views.
 * Provides quick macros, media upload, Ctrl+V screenshot paste, and message composer.
 */
@Component({
  selector: 'app-board-chat-dock',
  standalone: true,
  imports: [ChatComposerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-chat-dock.component.html',
})
export class BoardChatDockComponent {
  private readonly api = inject(BoardsApiService);
  private readonly toast = inject(ToastService);

  readonly board = input.required<BoardView>();
  readonly actors = input<BoardActor[]>([]);
  readonly selectedActorId = input<string | null>(null);
  readonly viewMode = input<BoardViewMode | null>(null);
  readonly canPost = input(true);
  readonly busy = input(false);
  readonly collapsed = input(false);

  readonly send = output<BoardChatSendEvent>();
  readonly toggle = output<void>();
  readonly actorChange = output<string | null>();
  readonly pickMacro = output<BoardMacroKind>();
  readonly openNoteComposer = output<void>();

  readonly miniMacros = MINI_MACROS;
  readonly media = signal<CreateNoteMediaInput[]>([]);
  readonly uploading = signal(false);

  readonly chatActors = computed<ChatComposerActor[]>(() =>
    this.actors().map(boardActorToComposerActor),
  );

  readonly modeLabel = computed(() => {
    const board = this.board();
    const active = this.viewMode();
    const spaceMode =
      active === 'feed' || (!active && board.boardMode === 'VERTICAL_TIMELINE')
        ? 'Вертикальный'
        : active === 'horizontal' || (!active && board.boardMode === 'HORIZONTAL_TIMELINE')
          ? 'Горизонтальный'
          : active === 'diary' || (!active && board.boardMode === 'DIARY')
            ? 'Дневник'
            : active === 'desktop' || (!active && board.boardMode === 'DESKTOP')
              ? 'Рабочий стол'
              : active === 'quests' || (!active && board.boardMode === 'QUESTS')
                ? 'Квесты'
                : active === 'globe' || (!active && board.boardMode === 'GLOBE')
                  ? 'Глобус'
                  : 'Простая';
    return spaceMode;
  });

  onHeadClick(): void {
    if (this.collapsed()) this.toggle.emit();
  }

  onToggleClick(event: Event): void {
    event.stopPropagation();
    this.toggle.emit();
  }

  onComposerSend(event: ChatSendEvent): void {
    const media = this.media();
    this.media.set([]);
    this.send.emit({
      ...event,
      actorId: (event as BoardChatSendEvent).actorId ?? this.selectedActorId(),
      media: media.length ? media : undefined,
    });
  }

  sendMediaOnly(): void {
    const media = this.media();
    if (!media.length || this.busy() || this.uploading()) return;
    this.media.set([]);
    this.send.emit({
      text: '',
      tags: [],
      actorId: this.selectedActorId(),
      media,
    });
  }

  onMiniMacroClick(event: Event, kind: BoardMacroKind): void {
    event.stopPropagation();
    this.pickMacro.emit(kind);
  }

  onNewNoteClick(event: Event): void {
    event.stopPropagation();
    this.openNoteComposer.emit();
  }

  async onFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    await this.uploadFiles(files);
  }

  async onPaste(event: ClipboardEvent): Promise<void> {
    if (!this.canPost()) return;
    const files = extractImageFilesFromClipboard(event);
    if (!files.length) return;
    event.preventDefault();
    await this.uploadFiles(files);
  }

  removeMedia(index: number): void {
    this.media.update((list) => list.filter((_, i) => i !== index));
  }

  private async uploadFiles(files: readonly File[]): Promise<void> {
    this.uploading.set(true);
    try {
      const uploaded = await uploadMediaBatch(this.api, files);
      if (uploaded.length) {
        this.media.update((list) => [...list, ...uploaded]);
      }
    } catch (err) {
      this.toast.error(toErrorMessage(err));
    } finally {
      this.uploading.set(false);
    }
  }
}
