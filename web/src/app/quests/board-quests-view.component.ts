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
  template: `
    <div class="quests-stage">
      <div class="quests-container">
        <!-- Header island -->
        <header class="quests-island quests-head">
          <div class="flex min-w-0 flex-wrap items-center gap-2">
            <span class="shrink-0 text-xl" aria-hidden="true">🎯</span>
            <div class="min-w-0">
              <h2 class="font-display text-base font-bold leading-tight">Квесты дня</h2>
              <p class="text-[11px] opacity-70">
                @if (store.bundle(); as b) {
                  Прогресс: {{ b.summary.overallPercent }}% · Рутина {{ b.summary.routineCompleted }}/{{ b.summary.routineTotal }} · Чеклисты {{ b.summary.checklistStepsCompleted }}/{{ b.summary.checklistStepsTotal }}
                } @else {
                  Ежедневный ритм, чеклисты и привычки
                }
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <!-- Date navigation -->
            <div class="q-chip-btn flex items-center gap-1 rounded-full px-1.5 py-0.5 text-xs">
              <button
                type="button"
                (click)="store.shiftDay(-1)"
                class="rounded-full px-1.5 py-0.5 hover:bg-black/10"
                title="Предыдущий день"
                aria-label="Предыдущий день"
              >
                ←
              </button>
              <button
                type="button"
                (click)="store.goToday()"
                class="rounded-full px-2 py-0.5 font-mono text-[11px] font-bold hover:bg-black/10"
                [title]="store.isToday() ? 'Сегодня' : 'Вернуться к сегодняшнему дню'"
              >
                {{ store.dateKey() }}
              </button>
              <button
                type="button"
                (click)="store.shiftDay(1)"
                class="rounded-full px-1.5 py-0.5 hover:bg-black/10"
                title="Следующий день"
                aria-label="Следующий день"
              >
                →
              </button>
            </div>

            @if (canPost()) {
              <button
                type="button"
                [disabled]="store.busy()"
                (click)="store.syncTasks(board().slug)"
                class="q-chip-btn rounded-full px-2.5 py-1 text-[11px] font-semibold"
                title="Подтянуть статусы связанных задач из Lemon Tasks"
              >
                🔄 Tasks
              </button>
              <button
                type="button"
                (click)="openCreate()"
                class="rounded-full px-3 py-1 text-[11px] font-bold text-white transition hover:opacity-90"
                [style.background]="'var(--board-accent, #7c3aed)'"
              >
                + Квест
              </button>
            }
          </div>
        </header>

        @if (store.error(); as err) {
          <div class="quests-island q-badge--down text-xs">
            {{ err }}
          </div>
        }

        @if (store.loading() && !store.bundle()) {
          <div class="quests-island py-12 text-center text-xs opacity-70">
            Загружаем квесты дня…
          </div>
        } @else if (store.totalTemplates() === 0 && canPost()) {
          <div class="quests-island flex flex-col items-center gap-3 py-10 text-center">
            <span class="text-4xl">🍋</span>
            <div>
              <h3 class="font-display text-base font-bold">Начните с готового ритма</h3>
              <p class="mt-1 max-w-md text-xs opacity-75">
                Создаст расписание дня (зубы, еда, прогулка, душ), живой чеклист «Аналитика Predictor» (все 11 топиков)
                и мягкие привычки «Программирование» и «Чтение книг».
              </p>
            </div>
            <div class="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                [disabled]="store.busy()"
                (click)="store.applyStarterPreset(board().slug)"
                class="rounded-full px-4 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                [style.background]="'var(--board-accent, #7c3aed)'"
              >
                ✨ Развернуть стартовый набор
              </button>
              <button
                type="button"
                (click)="openCreate()"
                class="q-chip-btn rounded-full px-4 py-2 text-xs font-semibold"
              >
                Создать вручную
              </button>
            </div>
          </div>
        } @else {
          <div class="quests-grid">
            <!-- Left column: Routine + Habits -->
            <div class="min-w-0 space-y-4">
              <section class="quests-island">
                <header class="mb-2.5 flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="text-base">☀️</span>
                    <h3 class="font-display text-sm font-bold">Рутинные задачи</h3>
                  </div>
                  @if (store.bundle()?.predictorReachable) {
                    <span class="q-badge q-badge--done text-[10px]">
                      Predictor online
                    </span>
                  }
                </header>
                <app-quest-routine-widget
                  [runs]="store.bundle()?.routines ?? []"
                  [canPost]="canPost()"
                  [busy]="store.busy()"
                  (toggle)="store.toggleRoutineOrHabit(board().slug, $event)"
                  (quickAdd)="onQuickAddRoutine($event)"
                />
              </section>

              <section class="quests-island">
                <header class="mb-2.5 flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="text-base">🔥</span>
                    <h3 class="font-display text-sm font-bold">Трекер привычек</h3>
                  </div>
                </header>
                <app-quest-habit-tracker-widget
                  [runs]="store.bundle()?.habits ?? []"
                  [canPost]="canPost()"
                  [busy]="store.busy()"
                  (toggleDay)="store.toggleRoutineOrHabit(board().slug, $event.templateId, $event.dateKey)"
                  (quickAdd)="onQuickAddHabit($event)"
                  (linkRequest)="linkModalTarget.set($event)"
                />
              </section>
            </div>

            <!-- Right column: Live Checklists -->
            <div class="min-w-0 space-y-4">
              <section class="quests-island">
                <header class="mb-2.5 flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="text-base">✅</span>
                    <h3 class="font-display text-sm font-bold">Живой чеклист</h3>
                  </div>
                  @if (canPost() && (store.bundle()?.checklists?.length ?? 0) === 0) {
                    <button
                      type="button"
                      [disabled]="store.busy()"
                      (click)="store.applyStarterPreset(board().slug)"
                      class="q-chip-btn rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                      title="Добавить стартовый чеклист Predictor 1..11"
                    >
                      ✨ + Стартовый набор
                    </button>
                  }
                </header>
                <app-quest-checklist-widget
                  [runs]="store.bundle()?.checklists ?? []"
                  [canPost]="canPost()"
                  [busy]="store.busy()"
                  (stepPatch)="onStepPatch($event)"
                  (linkRequest)="linkModalTarget.set($event)"
                  (publishNote)="store.publishRunToNote(board().slug, $event)"
                  (editTemplate)="openEdit($event)"
                />
              </section>
            </div>
          </div>
        }
      </div>

      @if (linkModalTarget(); as target) {
        <app-quest-task-link-modal
          [boardSlug]="board().slug"
          [target]="target"
          (closed)="linkModalTarget.set(null)"
        />
      }

      @if (editorOpen()) {
        <app-quest-editor-modal
          [boardSlug]="board().slug"
          [editing]="editingTemplate()"
          (closed)="editorOpen.set(false)"
        />
      }
    </div>
  `,
  styles: [
    `
      .quests-stage {
        position: relative;
        z-index: 2;
        height: 100%;
        width: 100%;
        overflow-x: hidden;
        overflow-y: auto;
        padding: 132px 16px 64px;
        box-sizing: border-box;
      }
      @media (max-width: 768px) {
        .quests-stage {
          padding: 158px 10px 56px;
        }
      }
      .quests-container {
        margin: 0 auto;
        max-width: 1120px;
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 16px;
        min-width: 0;
      }
      .quests-island {
        border-radius: 24px;
        border: 1px solid var(--q-border, rgba(255, 255, 255, 0.55));
        background: var(--board-card, rgba(255, 255, 255, 0.86));
        color: var(--board-ink, #1d1a24);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        box-shadow: 0 12px 32px -10px rgba(99, 14, 212, 0.14);
        padding: 16px;
        min-width: 0;
        overflow: hidden;
      }
      @media (max-width: 640px) {
        .quests-island {
          padding: 12px;
          border-radius: 18px;
        }
      }
      .quests-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .quests-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 16px;
      }
      @media (min-width: 900px) {
        .quests-grid {
          grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
          align-items: start;
        }
      }
    `,
  ],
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
