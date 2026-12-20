import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import {
  BOARD_CANVAS_SIZE_PRESETS,
  BoardActor,
  BoardFolderView,
  BoardPrivacy,
  BoardThemePreset,
  BoardView,
  CreateBoardInput,
} from '@lemon/boards-sdk';
import { AppThemeService } from '../core/app-theme.service';
import { BoardsApiService } from '../core/boards-api.service';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';
import { PRESET_META, presetPeek, resolveBoardPosterUrl, toActorSelectOptions } from '../core/board-style.utils';
import { ToastService } from '../core/toast.service';
import { BoardPosterPickerComponent } from './board-poster-picker.component';
import { CloudThemedSelectComponent } from '@lemon/universe-ui';

type BoardSizeId = (typeof BOARD_CANVAS_SIZE_PRESETS)[number]['id'];

const SIZE_OPTIONS = BOARD_CANVAS_SIZE_PRESETS.map((item) => ({
  ...item,
  hint: `${item.width} × ${item.height}`,
}));

@Component({
  selector: 'app-board-create-modal',
  standalone: true,
  imports: [ModalOverlayDirective, BoardPosterPickerComponent, CloudThemedSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-create-modal.component.html',
})
export class BoardCreateModalComponent {
  private readonly api = inject(BoardsApiService);
  private readonly appTheme = inject(AppThemeService);
  private readonly toast = inject(ToastService);

  readonly actors = input<BoardActor[]>([]);
  readonly folders = input<BoardFolderView[]>([]);
  readonly initialFolderId = input<string | null>(null);
  readonly created = output<BoardView>();
  readonly closed = output<void>();

  readonly presets = computed(() => {
    const isDark = this.appTheme.isDark();
    return PRESET_META.map((item) => ({
      ...item,
      peek: presetPeek(item.id, isDark),
    }));
  });
  readonly sizes = SIZE_OPTIONS;

  readonly title = signal('');
  readonly description = signal('');
  readonly preset = signal<BoardThemePreset>('pastel-day');
  readonly posterUrl = signal<string | null>(null);
  readonly privacy = signal<BoardPrivacy>('PRIVATE');
  readonly allowAgents = signal(true);
  readonly size = signal<BoardSizeId>('standard');
  readonly defaultActorId = signal<string>('');
  readonly folderIds = signal<string[] | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly preview = computed(() => presetPeek(this.preset(), this.appTheme.isDark()));
  readonly previewPoster = computed(() =>
    resolveBoardPosterUrl({ preset: this.preset(), posterUrl: this.posterUrl() }),
  );
  readonly dimensions = computed(
    () => SIZE_OPTIONS.find((item) => item.id === this.size()) ?? SIZE_OPTIONS[0],
  );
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
      boardMode: 'SIMPLE',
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

