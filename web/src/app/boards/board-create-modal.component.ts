import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import {
  BoardActor,
  BoardFolderView,
  BoardMode,
  BoardPrivacy,
  BoardThemePreset,
  BoardView,
  CreateBoardInput,
} from '@lemon/boards-sdk';
import { BoardsApiService } from '../core/boards-api.service';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';
import { PRESET_META, presetPeek, resolveBoardPosterUrl, toActorSelectOptions } from '../core/board-style.utils';
import { ToastService } from '../core/toast.service';
import { BoardPosterPickerComponent } from './board-poster-picker.component';
import { CloudThemedSelectComponent } from '@lemon/universe-ui';

const BOARD_MODES: Array<{ id: BoardMode; icon: string; label: string; hint: string }> = [
  { id: 'SIMPLE', icon: '📌', label: 'Простая', hint: 'Холст + ⭐ избранные' },
  { id: 'VERTICAL_TIMELINE', icon: '🌬️', label: 'Воздух', hint: 'Вертикальная ось + чат' },
  { id: 'HORIZONTAL_TIMELINE', icon: '🌍', label: 'Земля', hint: 'Горизонтальный путь дня' },
  { id: 'DIARY', icon: '📓', label: 'Дневник', hint: 'Лента по дням и быстрая запись' },
  { id: 'DESKTOP', icon: '🖥️', label: 'Рабочий стол', hint: 'Виджеты, стопки и скрытие заметок' },
];

type BoardSize = 'compact' | 'standard' | 'wide';

const SIZES: Record<BoardSize, { width: number; height: number; label: string; hint: string }> = {
  compact: { width: 1440, height: 900, label: 'Компакт', hint: '1440 × 900' },
  standard: { width: 1920, height: 1080, label: 'Стандарт', hint: '1920 × 1080' },
  wide: { width: 2400, height: 1080, label: 'Широкий', hint: '2400 × 1080' },
};

@Component({
  selector: 'app-board-create-modal',
  standalone: true,
  imports: [ModalOverlayDirective, BoardPosterPickerComponent, CloudThemedSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-create-modal.component.html',
})
export class BoardCreateModalComponent {
  private readonly api = inject(BoardsApiService);
  private readonly toast = inject(ToastService);

  readonly actors = input<BoardActor[]>([]);
  readonly folders = input<BoardFolderView[]>([]);
  readonly initialFolderId = input<string | null>(null);
  readonly created = output<BoardView>();
  readonly closed = output<void>();

  readonly presets = PRESET_META;
  readonly presetPeek = presetPeek;
  readonly modes = BOARD_MODES;
  readonly sizes = Object.entries(SIZES).map(([id, value]) => ({ id: id as BoardSize, ...value }));

  readonly title = signal('');
  readonly description = signal('');
  readonly boardMode = signal<BoardMode>('SIMPLE');
  readonly preset = signal<BoardThemePreset>('pastel-day');
  readonly posterUrl = signal<string | null>(null);
  readonly privacy = signal<BoardPrivacy>('PRIVATE');
  readonly allowAgents = signal(true);
  readonly size = signal<BoardSize>('standard');
  readonly defaultActorId = signal<string>('');
  readonly folderIds = signal<string[] | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly preview = computed(() => presetPeek(this.preset()));
  readonly previewPoster = computed(() =>
    resolveBoardPosterUrl({ preset: this.preset(), posterUrl: this.posterUrl() }),
  );
  readonly dimensions = computed(() => SIZES[this.size()]);
  readonly canSubmit = computed(() => this.title().trim().length > 0 && !this.saving());
  readonly actorOptions = computed(() =>
    toActorSelectOptions(this.actors(), { value: '', label: 'Выбирать при каждой заметке', emoji: '✨' }),
  );

  setTitle(event: Event): void {
    this.title.set((event.target as HTMLInputElement).value);
  }

  setDescription(event: Event): void {
    this.description.set((event.target as HTMLTextAreaElement).value);
  }

  onActorValue(value: string | null): void {
    this.defaultActorId.set(value ?? '');
  }

  selectedFolderIds(): string[] {
    const chosen = this.folderIds();
    if (chosen !== null) return chosen;
    const init = this.initialFolderId();
    return init ? [init] : [];
  }

  toggleFolder(folderId: string): void {
    const current = this.selectedFolderIds();
    const next = current.includes(folderId)
      ? current.filter((id) => id !== folderId)
      : [...current, folderId];
    this.folderIds.set(next);
  }

  async submit(): Promise<void> {
    if (!this.canSubmit()) return;
    this.saving.set(true);
    this.error.set(null);
    const dimensions = this.dimensions();
    const chosenFolders = this.selectedFolderIds();
    const input: CreateBoardInput = {
      title: this.title().trim(),
      description: this.description().trim() || undefined,
      folderId: chosenFolders[0] ?? null,
      folderIds: chosenFolders,
      boardMode: this.boardMode(),
      style: { preset: this.preset(), posterUrl: this.posterUrl() },
      privacy: this.privacy(),
      allowAgents: this.allowAgents(),
      width: dimensions.width,
      height: dimensions.height,
      defaultActorId: this.defaultActorId() || undefined,
      // A fresh board starts standalone; Seasons/TimeLines are enabled in settings.
      seasonsEnabled: false,
      timelinesEnabled: false,
    };
    try {
      const board = await this.api.createBoard(input);
      this.created.emit(board);
      this.toast.success(`Доска «${board.title}» создана`);
      this.closed.emit();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : String(err));
    } finally {
      this.saving.set(false);
    }
  }
}

