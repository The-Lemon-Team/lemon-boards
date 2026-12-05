import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { BoardView } from '@lemon/boards-sdk';
import { BoardsApiService } from '../core/boards-api.service';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';
import { ToastService } from '../core/toast.service';

/**
 * Crude TimeLine integration: paste a link, get a read-only diary board with the whole
 * history mirrored in. Privacy and the agent flag are inherited from the TimeLine.
 */
@Component({
  selector: 'app-timeline-board-create-modal',
  standalone: true,
  imports: [ModalOverlayDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './timeline-board-create-modal.component.html',
})
export class TimelineBoardCreateModalComponent {
  private readonly api = inject(BoardsApiService);
  private readonly toast = inject(ToastService);

  readonly created = output<BoardView>();
  readonly closed = output<void>();

  readonly link = signal('');
  readonly title = signal('');
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly canSubmit = computed(() => this.link().trim().length > 0 && !this.saving());

  setLink(event: Event): void {
    this.link.set((event.target as HTMLInputElement).value);
  }

  setTitle(event: Event): void {
    this.title.set((event.target as HTMLInputElement).value);
  }

  async submit(): Promise<void> {
    if (!this.canSubmit()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const result = await this.api.createBoardFromTimelines({
        link: this.link().trim(),
        title: this.title().trim() || undefined,
      });
      this.created.emit(result.board);
      if (result.report.synced) {
        this.toast.success(`Дневник создан, перенесено записей: ${result.report.imported}`);
      } else {
        this.toast.error(`Доска создана, но TimeLine не ответил: ${result.report.error ?? 'ошибка'}`);
      }
      this.closed.emit();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : String(err));
    } finally {
      this.saving.set(false);
    }
  }
}
