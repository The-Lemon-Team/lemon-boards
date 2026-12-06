import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-toast-host',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pointer-events-none fixed bottom-5 left-1/2 z-[95] flex -translate-x-1/2 flex-col items-center gap-2">
      @for (toast of toasts(); track toast.id) {
        <div
          class="toast pointer-events-auto max-w-[92vw]"
          [class.toast--error]="toast.kind === 'error'"
          [class.toast--success]="toast.kind === 'success'"
          role="status"
        >
          <span aria-hidden="true">{{ toast.kind === 'error' ? '⚠️' : toast.kind === 'success' ? '✅' : '💬' }}</span>
          <span class="toast__text">{{ toast.text }}</span>
          @if (toast.action; as action) {
            <button type="button" class="toast__action" (click)="runAction(toast.id)">{{ action.label }}</button>
          }
          <button type="button" class="toast__close" (click)="dismiss(toast.id)" aria-label="Закрыть">✕</button>
        </div>
      }
    </div>
  `,
})
export class ToastHostComponent {
  private readonly service = inject(ToastService);
  readonly toasts = this.service.toasts;

  runAction(id: number): void {
    this.service.triggerAction(id);
  }

  dismiss(id: number): void {
    this.service.dismiss(id);
  }
}
