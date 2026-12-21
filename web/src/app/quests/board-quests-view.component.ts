import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { BoardView, QuestDaySlot, QuestTemplateView } from '@lemon/boards-sdk';
import {
  QuestChecklistWidgetComponent,
  QuestLinkRequestEvent,
  QuestStepPatchEvent,
} from './quest-checklist-widget.component';
import { QuestEditorModalComponent } from './quest-editor-modal.component';
import { QuestHabitTrackerWidgetComponent } from './quest-habit-tracker-widget.component';
import { QuestRoutineWidgetComponent } from './quest-routine-widget.component';
import { QuestTaskLinkModalComponent } from './quest-task-link-modal.component';
import { QuestsBoardStore } from './quests-board.store';

@Component({
  selector: 'app-board-quests-view',
  standalone: true,
  imports: [
    QuestRoutineWidgetComponent,
    QuestChecklistWidgetComponent,
    QuestHabitTrackerWidgetComponent,
    QuestTaskLinkModalComponent,
    QuestEditorModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-quests-view.component.html',
  styleUrl: './board-quests-view.component.css',
})
export class BoardQuestsViewComponent {
  readonly store = inject(QuestsBoardStore);

  readonly board = input.required<BoardView>();
  readonly canPost = input(true);
  readonly initialDateKey = input<string | null>(null);

  readonly linkModalTarget = signal<QuestLinkRequestEvent | null>(null);
  readonly editorOpen = signal(false);
  readonly editingTemplate = signal<QuestTemplateView | null>(null);

  private readonly loadKey = computed(() => `${this.board().slug}::${this.initialDateKey() ?? ''}`);

  constructor() {
    effect(
      () => {
        void this.loadKey();
        const slug = this.board().slug;
        const dk = this.initialDateKey();
        untracked(() => void this.store.ensureLoaded(slug, dk || undefined));
      },
      { allowSignalWrites: true },
    );
  }

  onQuickAddRoutine(ev: { title: string; daySlot: QuestDaySlot }): void {
    void this.store.createTemplate(this.board().slug, {
      kind: 'ROUTINE',
      title: ev.title,
      daySlot: ev.daySlot,
      icon: ev.daySlot === 'MORNING' ? '🌅' : ev.daySlot === 'EVENING' ? '🌙' : '☀️',
    });
  }

  onQuickAddHabit(ev: { title: string; weeklyTargetDays: number }): void {
    void this.store.createTemplate(this.board().slug, {
      kind: 'HABIT_TREND',
      title: ev.title,
      weeklyTargetDays: ev.weeklyTargetDays,
      icon: '🔥',
    });
  }

  onStepPatch(ev: QuestStepPatchEvent): void {
    void this.store.updateStep(this.board().slug, ev.runId, ev.stepId, {
      status: ev.status,
      executionMode: ev.executionMode,
    });
  }

  openCreate(): void {
    this.editingTemplate.set(null);
    this.editorOpen.set(true);
  }

  openEdit(templateId: string): void {
    const b = this.store.bundle();
    const run = b?.checklists.find((r) => r.templateId === templateId);
    this.editingTemplate.set(run?.template ?? null);
    this.editorOpen.set(true);
  }
}
