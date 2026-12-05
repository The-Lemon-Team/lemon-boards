import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { BoardTodoStats } from '@lemon/boards-sdk';

@Component({
  selector: 'app-todo-progress',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-center gap-2">
      <div class="todo-track flex-1" role="progressbar" [attr.aria-valuenow]="stats().percent" aria-valuemin="0" aria-valuemax="100">
        <div class="todo-fill" [style.width.%]="stats().percent"></div>
      </div>
      <span class="font-mono text-[10px] font-medium" [style.color]="'var(--board-ink-muted)'">
        {{ stats().completed }}/{{ stats().total }} · {{ stats().percent }}%
      </span>
    </div>
  `,
})
export class TodoProgressComponent {
  readonly stats = input.required<BoardTodoStats>();
}
