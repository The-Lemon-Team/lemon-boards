import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { BoardThemePreset } from '@lemon/boards-sdk';
import { BoardsApiService } from '../core/boards-api.service';
import {
  DEFAULT_BOARD_POSTERS,
  defaultPosterForPreset,
  downloadBoardPoster,
  resolveBoardPosterUrl,
} from '../core/board-style.utils';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-board-poster-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-poster-picker.component.html',
})
export class BoardPosterPickerComponent {
  private readonly api = inject(BoardsApiService);
  private readonly toast = inject(ToastService);

  readonly preset = input.required<BoardThemePreset>();
  readonly posterUrl = input<string | null>(null);
  readonly boardTitle = input('board');

  readonly posterChange = output<string | null>();

  readonly defaults = DEFAULT_BOARD_POSTERS;
  readonly uploading = signal(false);

  readonly activePosterUrl = computed(() =>
    resolveBoardPosterUrl({ preset: this.preset(), posterUrl: this.posterUrl() }),
  );

  readonly isCustomUploaded = computed(() => {
    const current = this.posterUrl()?.trim();
    if (!current) return false;
    return !this.defaults.some((item) => item.url === current);
  });

  readonly themeDefaultUrl = computed(() => defaultPosterForPreset(this.preset()));

  async onFileSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.toast.error('Выберите изображение (PNG, JPG, WebP или SVG)');
      return;
    }
    this.uploading.set(true);
    try {
      const uploaded = await this.api.uploadMedia(file, `Постер доски ${this.boardTitle()}`);
      this.posterChange.emit(uploaded.url);
      this.toast.success('Постер загружен');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Не удалось загрузить постер');
    } finally {
      this.uploading.set(false);
    }
  }

  async downloadCurrent(): Promise<void> {
    await downloadBoardPoster(this.activePosterUrl(), this.boardTitle());
  }
}
