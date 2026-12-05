import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-toast-host',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pointer-events-none fixed bottom-5 left-1/2 z-[95] flex -translate-x-1/2 flex-col items-center gap-2">
      @for (toast of toasts(); track toast.id) {
        <button
          type="button"
          class="toast pointer-events-auto max-w-[92vw] text-left"
          [class.toast--error]="toast.kind === 'error'"
          [class.toast--success]="toast.kind === 'success'"
          (click)="dismiss(toast.id)"
        >
          <span aria-hidden="true">{{ toast.kind === 'error' ? '⚠️' : toast.kind === 'success' ? '✅' : '💬' }}</span>
          <span>{{ toast.text }}</span>
        </button>
      }
    </div>
  `,
})
export class ToastHostComponent {
  private readonly service = inject(ToastService);
  readonly toasts = this.service.toasts;

  dismiss(id: number): void {
    this.service.dismiss(id);
  }
}
