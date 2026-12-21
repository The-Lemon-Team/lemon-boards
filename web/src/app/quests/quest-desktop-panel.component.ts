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
import { BoardDesktopWidget, QuestDaySlot, QuestTemplateView } from '@lemon/boards-sdk';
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

/** Thin adapter embedding any of the 3 quest widgets inside `BoardDesktopWidgetComponent`. */
@Component({
  selector: 'app-quest-desktop-panel',
  standalone: true,
  imports: [
    QuestRoutineWidgetComponent,
    QuestChecklistWidgetComponent,
    QuestHabitTrackerWidgetComponent,
    QuestTaskLinkModalComponent,
    QuestEditorModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="p-2" data-no-drag>
      @if (!boardSlug()) {
        <p class="py-3 text-center text-[11px] opacity-60">Доска не определена</p>
      } @else if (store.loading() && !store.bundle()) {
        <p class="py-3 text-center text-[11px] opacity-60">Загружаем квесты…</p>
      } @else {
        @if (widget().kind === 'QUEST_ROUTINE') {
          <app-quest-routine-widget
            [runs]="store.bundle()?.routines ?? []"
            [canPost]="canPost()"
            [busy]="store.busy()"
            (toggle)="store.toggleRoutineOrHabit(boardSlug()!, $event)"
            (quickAdd)="onQuickAddRoutine($event)"
          />
        } @else if (widget().kind === 'QUEST_CHECKLIST') {
          <app-quest-checklist-widget
            [runs]="filteredChecklists()"
            [canPost]="canPost()"
            [busy]="store.busy()"
            (stepPatch)="onStepPatch($event)"
            (linkRequest)="linkModalTarget.set($event)"
            (publishNote)="store.publishRunToNote(boardSlug()!, $event)"
            (editTemplate)="openEditChecklist($event)"
          />
          @if (canPost()) {
            <button
              type="button"
              (click)="openCreateChecklist()"
              class="q-chip-btn mt-2 w-full rounded-full px-3 py-1.5 text-[11px] font-semibold"
            >
              + Новый чеклист
            </button>
          }
        } @else if (widget().kind === 'QUEST_HABIT_TREND') {
          <app-quest-habit-tracker-widget
            [runs]="store.bundle()?.habits ?? []"
            [canPost]="canPost()"
            [busy]="store.busy()"
            (toggleDay)="store.toggleRoutineOrHabit(boardSlug()!, $event.templateId, $event.dateKey)"
            (quickAdd)="onQuickAddHabit($event)"
            (linkRequest)="linkModalTarget.set($event)"
          />
        }

        @if (store.totalTemplates() === 0 && canPost()) {
          <button
            type="button"
            [disabled]="store.busy()"
            (click)="store.applyStarterPreset(boardSlug()!)"
            class="mt-2 w-full rounded-full px-3 py-1.5 text-[11px] font-bold text-white transition hover:opacity-90 disabled:opacity-45"
            [style.background]="'var(--board-accent, #7c3aed)'"
          >
            ✨ Стартовый набор квестов
          </button>
        }
      }
    </div>

    @if (linkModalTarget(); as target) {
      <app-quest-task-link-modal
        [boardSlug]="boardSlug()!"
        [target]="target"
        (closed)="linkModalTarget.set(null)"
      />
    }

    @if (editorOpen()) {
      <app-quest-editor-modal
        [boardSlug]="boardSlug()!"
        [defaultKind]="'CHECKLIST'"
        [editing]="editingTemplate()"
        (closed)="editorOpen.set(false)"
      />
    }
  `,
})
export class QuestDesktopPanelComponent {
  readonly store = inject(QuestsBoardStore);

  readonly boardSlug = input<string | null>(null);
  readonly widget = input.required<BoardDesktopWidget>();
  readonly canPost = input(true);

  readonly linkModalTarget = signal<QuestLinkRequestEvent | null>(null);
  readonly editorOpen = signal(false);
  readonly editingTemplate = signal<QuestTemplateView | null>(null);

  readonly filteredChecklists = computed(() => {
    const all = this.store.bundle()?.checklists ?? [];
    const ids = this.widget().questTemplateIds;
    if (!ids || ids.length === 0) return all;
    return all.filter((r) => ids.includes(r.templateId));
  });

  constructor() {
    effect(
      () => {
        const slug = this.boardSlug();
        if (slug) {
          untracked(() => void this.store.ensureLoaded(slug));
        }
      },
      { allowSignalWrites: true },
    );
  }

  onQuickAddRoutine(ev: { title: string; daySlot: QuestDaySlot }): void {
    const slug = this.boardSlug();
    if (!slug) return;
    void this.store.createTemplate(slug, {
      kind: 'ROUTINE',
      title: ev.title,
      daySlot: ev.daySlot,
      icon: ev.daySlot === 'MORNING' ? '🌅' : ev.daySlot === 'EVENING' ? '🌙' : '☀️',
    });
  }

  onQuickAddHabit(ev: { title: string; weeklyTargetDays: number }): void {
    const slug = this.boardSlug();
    if (!slug) return;
    void this.store.createTemplate(slug, {
      kind: 'HABIT_TREND',
      title: ev.title,
      weeklyTargetDays: ev.weeklyTargetDays,
      icon: '🔥',
    });
  }

  onStepPatch(ev: QuestStepPatchEvent): void {
    const slug = this.boardSlug();
    if (!slug) return;
    void this.store.updateStep(slug, ev.runId, ev.stepId, {
      status: ev.status,
      executionMode: ev.executionMode,
    });
  }

  openCreateChecklist(): void {
    this.editingTemplate.set(null);
    this.editorOpen.set(true);
  }

  openEditChecklist(templateId: string): void {
    const b = this.store.bundle();
    const run = b?.checklists.find((r) => r.templateId === templateId);
    this.editingTemplate.set(run?.template ?? null);
    this.editorOpen.set(true);
  }
}
