import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import {
  QuestDailyRunView,
  QuestExecutionMode,
  QuestStatus,
  QuestStepRunView,
} from '@lemon/boards-sdk';

export interface QuestStepPatchEvent {
  runId: string;
  stepId: string;
  status?: QuestStatus;
  executionMode?: QuestExecutionMode;
}

export interface QuestLinkRequestEvent {
  templateId: string;
  templateTitle: string;
  stepId?: string | null;
  stepTitle?: string | null;
}

@Component({
  selector: 'app-quest-checklist-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="q-root space-y-3 text-[var(--board-ink)]">
      @if (runs().length === 0) {
        <p class="rounded-xl border border-dashed px-3 py-4 text-center text-xs opacity-70" [style.border-color]="'var(--q-border)'">
          Живых чеклистов пока нет. Добавьте квест (например, аналитику Predictor 1..11).
        </p>
      } @else {
        @for (run of runs(); track run.id) {
          <article class="q-card rounded-2xl p-3">
            <header class="flex flex-wrap items-start justify-between gap-2">
              <button
                type="button"
                data-no-drag
                (click)="toggleExpand(run.id)"
                class="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span class="shrink-0 text-lg leading-none">{{ run.template.icon }}</span>
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <h4 class="min-w-0 truncate text-sm font-bold leading-tight">{{ run.template.title }}</h4>
                    @if (run.progress.needsReview > 0) {
                      <span class="q-badge q-badge--warn shrink-0 text-[10px]">
                        👀 {{ run.progress.needsReview }}
                      </span>
                    }
                    @if (run.progress.delegated > 0) {
                      <span class="q-badge q-badge--agent shrink-0 text-[10px]">
                        🤖 {{ run.progress.delegated }}
                      </span>
                    }
                  </div>
                  <p class="text-[11px] opacity-70">
                    {{ run.progress.completed }} / {{ run.progress.total }} шагов · {{ run.progress.percent }}%
                    @if (run.template.taskLink; as tl) {
                      · <span class="q-link-key font-mono font-semibold">{{ tl.taskKey }}</span>
                    }
                  </p>
                </div>
                <span class="shrink-0 text-xs opacity-60">{{ isExpanded(run.id) ? '▾' : '▸' }}</span>
              </button>

              @if (canPost()) {
                <div class="flex shrink-0 flex-wrap items-center gap-1" data-no-drag>
                  <button
                    type="button"
                    [disabled]="busy()"
                    (click)="linkRequest.emit({ templateId: run.templateId, templateTitle: run.template.title })"
                    class="q-chip-btn shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    title="Связать квест с задачей в Lemon Tasks"
                  >
                    {{ run.template.taskLink ? '🔗 ' + run.template.taskLink.taskKey : '+ Tasks' }}
                  </button>
                  <button
                    type="button"
                    [disabled]="busy()"
                    (click)="publishNote.emit(run.id)"
                    class="q-chip-btn shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold disabled:opacity-45"
                    title="Опубликовать или обновить сводку дня на холсте доски"
                  >
                    {{ run.projectedNoteId ? '📌 Обновить' : '📌 В ленту' }}
                  </button>
                  <button
                    type="button"
                    [disabled]="busy()"
                    (click)="editTemplate.emit(run.templateId)"
                    class="q-chip-btn shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    title="Редактировать квест"
                    aria-label="Редактировать квест"
                  >
                    ✎
                  </button>
                </div>
              }
            </header>

            <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full" [style.background]="'var(--q-track)'">
              <div
                class="h-full rounded-full transition-[width] duration-200"
                [style.background]="run.progress.percent === 100 ? '#10b981' : 'var(--board-accent)'"
                [style.width.%]="run.progress.percent"
              ></div>
            </div>

            @if (isExpanded(run.id)) {
              <ul class="mt-2.5 max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
                @for (step of run.steps; track step.stepId; let idx = $index) {
                  <li
                    class="q-step flex flex-wrap items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs transition"
                    [class.q-step--done]="step.status === 'DONE'"
                    [class.q-step--review]="step.status === 'NEEDS_REVIEW'"
                    [class.q-step--delegated]="step.status === 'DELEGATED'"
                  >
                    <div class="flex min-w-0 flex-1 items-center gap-2">
                      <button
                        type="button"
                        data-no-drag
                        [disabled]="!canPost() || busy()"
                        (click)="toggleStepDone(run.id, step)"
                        class="q-check-btn flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition"
                        [class.q-check-btn--done]="step.status === 'DONE'"
                        [class.q-check-btn--review]="step.status === 'NEEDS_REVIEW'"
                        [title]="step.status === 'DONE' ? 'Снять отметку' : 'Подтвердить выполнение'"
                      >
                        {{ step.status === 'DONE' ? '✓' : step.status === 'NEEDS_REVIEW' ? '!' : '' }}
                      </button>

                      <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-1">
                          <span class="shrink-0 font-mono text-[10px] opacity-55">{{ idx + 1 }}.</span>
                          @if (step.emoji) {
                            <span class="shrink-0 text-xs leading-none">{{ step.emoji }}</span>
                          }
                          <span
                            class="min-w-0 break-words font-medium"
                            [class.line-through]="step.status === 'DONE'"
                            [class.opacity-65]="step.status === 'DONE'"
                          >
                            {{ step.title }}
                          </span>
                          @if (step.predictorReportPresent === true) {
                            <span
                              class="q-badge q-badge--done shrink-0 text-[9px]"
                              title="В lemon-predictor уже есть отчёт за этот день"
                            >
                              📊 есть отчёт
                            </span>
                          }
                          @if (step.status === 'NEEDS_REVIEW') {
                            <span class="q-badge q-badge--warn shrink-0 text-[9px]">
                              на проверке
                            </span>
                          } @else if (step.status === 'DELEGATED') {
                            <span class="q-badge q-badge--agent shrink-0 text-[9px]">
                              у агента
                            </span>
                          }
                        </div>
                        @if (step.artifactNote) {
                          <p class="mt-0.5 truncate text-[10px] opacity-75">💬 {{ step.artifactNote }}</p>
                        }
                      </div>
                    </div>

                    <div class="flex shrink-0 items-center gap-1" data-no-drag>
                      @if (step.scheduleLabel) {
                        <span class="hidden font-mono text-[9px] opacity-55 sm:inline">{{ step.scheduleLabel }}</span>
                      }
                      @if (step.externalUrl) {
                        <a
                          [href]="step.externalUrl"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="q-chip-btn shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                          title="Открыть внешний топик"
                        >
                          ↗
                        </a>
                      }
                      @if (canPost()) {
                        <button
                          type="button"
                          [disabled]="busy()"
                          (click)="cycleExecutionMode(run.id, step)"
                          class="q-chip-btn shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                          [title]="'Режим: ' + modeLabel(step.executionMode) + ' (нажмите для смены)'"
                        >
                          {{ modeIcon(step.executionMode) }}
                        </button>
                        <button
                          type="button"
                          [disabled]="busy()"
                          (click)="
                            linkRequest.emit({
                              templateId: run.templateId,
                              templateTitle: run.template.title,
                              stepId: step.stepId,
                              stepTitle: step.title
                            })
                          "
                          class="q-chip-btn shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                          [title]="step.taskLink ? 'Связано с ' + step.taskLink.taskKey : 'Связать шаг с задачей/todo в Lemon Tasks'"
                        >
                          {{ step.taskLink ? '🔗 ' + step.taskLink.taskKey : '+T' }}
                        </button>
                      }
                    </div>
                  </li>
                } @empty {
                  <li class="rounded-xl border border-dashed px-3 py-2 text-center text-[11px] opacity-65" [style.border-color]="'var(--q-border)'">
                    Шагов пока нет — нажмите ✎ чтобы добавить.
                  </li>
                }
              </ul>
            }
          </article>
        }
      }
    </div>
  `,
})
export class QuestChecklistWidgetComponent {
  readonly runs = input<QuestDailyRunView[]>([]);
  readonly canPost = input(true);
  readonly busy = input(false);

  readonly stepPatch = output<QuestStepPatchEvent>();
  readonly linkRequest = output<QuestLinkRequestEvent>();
  readonly publishNote = output<string>();
  readonly editTemplate = output<string>();

  private readonly collapsedIds = signal<Set<string>>(new Set());

  isExpanded(runId: string): boolean {
    return !this.collapsedIds().has(runId);
  }

  toggleExpand(runId: string): void {
    this.collapsedIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(runId)) next.delete(runId);
      else next.add(runId);
      return next;
    });
  }

  modeIcon(mode: QuestExecutionMode): string {
    if (mode === 'DELEGATED') return '🤖';
    if (mode === 'ASSISTED') return '🤝';
    return '👤';
  }

  modeLabel(mode: QuestExecutionMode): string {
    if (mode === 'DELEGATED') return 'AI-агент';
    if (mode === 'ASSISTED') return 'С ассистентом';
    return 'Вручную';
  }

  toggleStepDone(runId: string, step: QuestStepRunView): void {
    const nextStatus: QuestStatus = step.status === 'DONE' ? 'OPEN' : 'DONE';
    this.stepPatch.emit({ runId, stepId: step.stepId, status: nextStatus });
  }

  cycleExecutionMode(runId: string, step: QuestStepRunView): void {
    const nextMode: QuestExecutionMode =
      step.executionMode === 'MANUAL'
        ? 'ASSISTED'
        : step.executionMode === 'ASSISTED'
          ? 'DELEGATED'
          : 'MANUAL';
    const nextStatus: QuestStatus | undefined =
      nextMode === 'DELEGATED' && step.status === 'OPEN'
        ? 'DELEGATED'
        : nextMode !== 'DELEGATED' && step.status === 'DELEGATED'
          ? 'OPEN'
          : undefined;
    this.stepPatch.emit({
      runId,
      stepId: step.stepId,
      executionMode: nextMode,
      ...(nextStatus ? { status: nextStatus } : {}),
    });
  }
}
