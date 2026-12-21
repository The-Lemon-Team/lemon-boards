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
  templateUrl: './quest-task-link-modal.component.html',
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
  private backdropMouseDown = false;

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
    if (!this.submitting()) this.closeDialog();
  }

  onBackdropMouseDown(ev: MouseEvent): void {
    this.backdropMouseDown = ev.target === this.dialogRef()?.nativeElement;
  }

  onBackdropClick(ev: MouseEvent): void {
    const startedOnBackdrop = this.backdropMouseDown;
    this.backdropMouseDown = false;
    if (startedOnBackdrop && ev.target === this.dialogRef()?.nativeElement && !this.submitting()) {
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
