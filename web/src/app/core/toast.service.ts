import { Injectable, signal } from '@angular/core';

export type ToastKind = 'info' | 'success' | 'error';

export interface ToastAction {
  label: string;
  onAction: () => void | Promise<void>;
}

export interface ToastItem {
  id: number;
  text: string;
  kind: ToastKind;
  action?: ToastAction;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly items = signal<ToastItem[]>([]);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private counter = 0;
  readonly toasts = this.items.asReadonly();

  show(text: string, kind: ToastKind = 'info', ttlMs = 4200, action?: ToastAction): number {
    const id = ++this.counter;
    const dropped = this.items().slice(0, Math.max(0, this.items().length - 2));
    for (const item of dropped) {
      this.clearTimer(item.id);
    }
    this.items.update((list) => [...list.slice(-2), { id, text, kind, action }]);
    if (ttlMs > 0) {
      this.timers.set(
        id,
        setTimeout(() => this.dismiss(id), ttlMs),
      );
    }
    return id;
  }

  success(text: string): number {
    return this.show(text, 'success');
  }

  error(text: string): number {
    return this.show(text, 'error', 6000);
  }

  info(text: string): number {
    return this.show(text, 'info');
  }

  triggerAction(id: number): void {
    const target = this.items().find((item) => item.id === id);
    const action = target?.action;
    this.dismiss(id);
    if (action) {
      void action.onAction();
    }
  }

  dismiss(id: number): void {
    this.clearTimer(id);
    this.items.update((list) => list.filter((item) => item.id !== id));
  }

  private clearTimer(id: number): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }
}
