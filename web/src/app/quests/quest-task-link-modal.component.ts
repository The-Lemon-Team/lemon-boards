import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { QuestLinkRequestEvent } from './quest-checklist-widget.component';
import {
  QuestsApiService,
  TasksBridgeBoardSummary,
  TasksBridgeTaskSummary,
} from './quests-api.service';
import { QuestsBoardStore } from './quests-board.store';

/**
 * Uses native `<dialog>` top-layer (`showModal()`) so it never gets trapped inside
 * transformed Desktop widget containers and always sits above board topbars & chat docks.
 */
@Component({
  selector: 'app-quest-task-link-modal',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialogEl
      class="q-native-dialog"
      [attr.data-board-dark]="isDark() ? 'true' : 'false'"
      (cancel)="onCancel($event)"
      (click)="onBackdropClick($event)"
    >
      <div
        class="q-modal-panel w-full max-w-lg rounded-3xl p-4 shadow-2xl"
        (click)="$event.stopPropagation()"
      >
        <header class="flex items-start justify-between gap-2 pb-3">
          <div class="min-w-0">
            <h3 class="truncate text-sm font-bold">Связать с Lemon Tasks</h3>
            <p class="truncate text-[11px] opacity-70">
              {{ target().templateTitle }}
              @if (target().stepTitle) {
                <span> · {{ target().stepTitle }}</span>
              }
            </p>
          </div>
          <button
            type="button"
            (click)="closeDialog()"
            class="q-chip-btn shrink-0 rounded-full px-2 py-0.5 text-xs"
            aria-label="Закрыть"
          >
            ✕
          </button>
        </header>

        @if (loading()) {
          <p class="py-8 text-center text-xs opacity-70">Проверяем доступность Lemon Tasks…</p>
        } @else if (!reachable()) {
          <div class="rounded-2xl border border-dashed p-4 text-center text-xs" [style.border-color]="'var(--q-border)'">
            <p class="font-semibold">Lemon Tasks (:3030) сейчас недоступен</p>
            <p class="mt-1 opacity-70">Квесты продолжают работать автономно. Запустите сервис позже для привязки.</p>
          </div>
        } @else {
          <div class="q-tabs mb-3 flex gap-1 rounded-full p-1 text-xs font-semibold">
            <button
              type="button"
              (click)="tab.set('link')"
              class="q-tab flex-1 rounded-full px-3 py-1 transition"
              [class.q-tab--active]="tab() === 'link'"
            >
              Выбрать задачу / todo
            </button>
            <button
              type="button"
              (click)="tab.set('create')"
              class="q-tab flex-1 rounded-full px-3 py-1 transition"
              [class.q-tab--active]="tab() === 'create'"
            >
              Создать в Tasks
            </button>
          </div>

          @if (tab() === 'link') {
            <div class="space-y-2.5">
              <div class="flex gap-2">
                <input
                  type="text"
                  [(ngModel)]="searchQuery"
                  (keyup.enter)="reloadTasks()"
                  placeholder="Поиск задачи по ключу или названию…"
                  class="q-input min-w-0 flex-1 rounded-full px-3 py-1.5 text-xs focus:outline-none"
                />
                <button
                  type="button"
                  (click)="reloadTasks()"
                  class="q-chip-btn shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold"
                >
                  Найти
                </button>
              </div>

              <div class="max-h-64 space-y-2 overflow-y-auto pr-1">
                @for (task of tasks(); track task.id) {
                  <div class="q-card rounded-2xl p-2.5 text-xs">
                    <div class="flex items-center justify-between gap-2">
                      <div class="min-w-0 flex-1">
                        <span class="font-mono text-[10px] font-bold opacity-70">{{ task.key }}</span>
                        <p class="truncate font-semibold">{{ task.title }}</p>
                      </div>
                      <button
                        type="button"
                        (click)="linkTask(task, null)"
                        class="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold text-white"
                        [style.background]="'var(--board-accent, #7c3aed)'"
                      >
                        Вся задача
                      </button>
                    </div>
                    @if (task.todoItems.length > 0) {
                      <div class="mt-2 space-y-1 border-t pt-1.5" [style.border-color]="'var(--q-border)'">
                        @for (todo of task.todoItems; track todo.id) {
                          <div class="flex items-center justify-between gap-2 text-[11px]">
                            <span class="truncate opacity-80">
                              {{ todo.completed ? '☑' : '☐' }} {{ todo.title }}
                            </span>
                            <button
                              type="button"
                              (click)="linkTask(task, todo.id)"
                              class="q-chip-btn shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            >
                              Этот пункт
                            </button>
                          </div>
                        }
                      </div>
                    }
                  </div>
                } @empty {
                  <p class="py-4 text-center text-xs opacity-65">Задачи не найдены</p>
                }
              </div>
            </div>
          } @else {
            <form class="space-y-3 text-xs" (ngSubmit)="createInTasks()">
              <label class="block space-y-1">
                <span class="font-semibold opacity-75">Доска в Lemon Tasks</span>
                <select
                  [(ngModel)]="selectedBoardId"
                  name="tasksBoardId"
                  class="q-input w-full rounded-xl px-3 py-2 text-xs"
                >
                  @for (b of boards(); track b.id) {
                    <option [value]="b.id">{{ b.title }} ({{ b.keyPrefix }})</option>
                  }
                </select>
              </label>

              <label class="block space-y-1">
                <span class="font-semibold opacity-75">Название задачи</span>
                <input
                  type="text"
                  [(ngModel)]="newTitle"
                  name="createTitle"
                  class="q-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </label>

              @if (!target().stepId) {
                <label class="flex items-center gap-2 text-[11px]">
                  <input type="checkbox" [(ngModel)]="includeStepsAsTodos" name="includeSteps" />
                  <span>Добавить шаги чеклиста как пункты todo</span>
                </label>
              }

              <div class="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  (click)="closeDialog()"
                  class="q-chip-btn rounded-full px-3 py-1.5 font-semibold"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  [disabled]="!selectedBoardId || !newTitle.trim() || submitting()"
                  class="rounded-full px-4 py-1.5 font-bold text-white disabled:opacity-40"
                  [style.background]="'var(--board-accent, #7c3aed)'"
                >
                  Создать и связать
                </button>
              </div>
            </form>
          }
        }
      </div>
    </dialog>
  `,
})
export class QuestTaskLinkModalComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly api = inject(QuestsApiService);
  private readonly store = inject(QuestsBoardStore);
  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogEl');

  readonly boardSlug = input.required<string>();
  readonly target = input.required<QuestLinkRequestEvent>();
  readonly closed = output<void>();

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly reachable = signal(false);
  readonly tab = signal<'link' | 'create'>('link');
  readonly boards = signal<TasksBridgeBoardSummary[]>([]);
  readonly tasks = signal<TasksBridgeTaskSummary[]>([]);
  readonly isDark = signal(false);

  searchQuery = '';
  selectedBoardId = '';
  newTitle = '';
  includeStepsAsTodos = true;

  async ngOnInit(): Promise<void> {
    this.isDark.set(Boolean(document.querySelector('[data-board-dark="true"]')));
    this.newTitle = this.target().stepTitle || this.target().templateTitle;
    try {
      const [boardsRes, tasksRes] = await Promise.all([
        this.api.listTasksBoards(),
        this.api.searchTasks(),
      ]);
      this.reachable.set(boardsRes.reachable || tasksRes.reachable);
      this.boards.set(boardsRes.boards);
      this.tasks.set(tasksRes.tasks);
      if (boardsRes.boards.length > 0) {
        this.selectedBoardId = boardsRes.boards[0].id;
      }
    } catch {
      this.reachable.set(false);
    } finally {
      this.loading.set(false);
    }
  }

  ngAfterViewInit(): void {
    const dlg = this.dialogRef()?.nativeElement;
    if (dlg && !dlg.open) {
      dlg.showModal();
    }
  }

  ngOnDestroy(): void {
    const dlg = this.dialogRef()?.nativeElement;
    if (dlg?.open) dlg.close();
  }

  onCancel(ev: Event): void {
    ev.preventDefault();
    this.closeDialog();
  }

  onBackdropClick(ev: MouseEvent): void {
    if (ev.target === this.dialogRef()?.nativeElement) {
      this.closeDialog();
    }
  }

  closeDialog(): void {
    const dlg = this.dialogRef()?.nativeElement;
    if (dlg?.open) dlg.close();
    this.closed.emit();
  }

  async reloadTasks(): Promise<void> {
    const res = await this.api.searchTasks(this.searchQuery);
    this.reachable.set(res.reachable);
    this.tasks.set(res.tasks);
  }

  async linkTask(task: TasksBridgeTaskSummary, todoId: string | null): Promise<void> {
    const t = this.target();
    this.submitting.set(true);
    try {
      const ok = await this.store.linkToTask(this.boardSlug(), {
        templateId: t.templateId,
        stepId: t.stepId ?? null,
        taskId: task.id,
        taskKey: task.key,
        boardId: task.boardId,
        todoId,
        title: task.title,
      });
      if (ok) this.closeDialog();
    } finally {
      this.submitting.set(false);
    }
  }

  async createInTasks(): Promise<void> {
    const t = this.target();
    this.submitting.set(true);
    try {
      const ok = await this.store.createAndLinkTask(this.boardSlug(), {
        templateId: t.templateId,
        stepId: t.stepId ?? null,
        tasksBoardId: this.selectedBoardId,
        title: this.newTitle.trim(),
        includeStepsAsTodos: this.includeStepsAsTodos,
      });
      if (ok) this.closeDialog();
    } finally {
      this.submitting.set(false);
    }
  }
}
