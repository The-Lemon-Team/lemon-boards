import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { QuestDailyRunView, QuestTrendDirection } from '@lemon/boards-sdk';
import { QuestLinkRequestEvent } from './quest-checklist-widget.component';

@Component({
  selector: 'app-quest-habit-tracker-widget',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="q-root space-y-2.5 text-[var(--board-ink)]">
      @if (runs().length === 0) {
        <p class="rounded-xl border border-dashed px-3 py-4 text-center text-xs opacity-70" [style.border-color]="'var(--q-border)'">
          Привычек пока нет. Добавьте «Программирование», «Чтение книг» или другую привычку.
        </p>
      } @else {
        @for (run of runs(); track run.id) {
          <article class="q-card rounded-2xl p-3">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="flex min-w-0 flex-1 items-start gap-2">
                <span class="shrink-0 text-lg leading-none">{{ run.template.icon }}</span>
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <h4 class="min-w-0 break-words text-sm font-bold leading-tight">{{ run.template.title }}</h4>
                    @if (run.habitStats; as st) {
                      <span
                        class="q-badge shrink-0 whitespace-nowrap text-[10px]"
                        [class]="trendBadgeClass(st.trend)"
                        [title]="'Последние 7 дн: ' + st.recent7DaysCount + ' vs пред. 7 дн: ' + st.prev7DaysCount"
                      >
                        {{ trendLabel(st.trend) }}
                      </span>
                      @if (st.currentWeeklyStreak > 0) {
                        <span class="q-badge q-badge--warn shrink-0 whitespace-nowrap text-[10px]">
                          🔥 {{ st.currentWeeklyStreak }} нед.
                        </span>
                      }
                    }
                  </div>
                  @if (run.habitStats; as st) {
                    <p class="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] opacity-75">
                      <span class="whitespace-nowrap">Цель недели: {{ st.weekCompletedCount }} / {{ st.weeklyTargetDays }}</span>
                      @if (st.weekGoalMet) {
                        <span class="q-text-done whitespace-nowrap font-semibold">· цель взята ✓</span>
                      }
                      <span class="whitespace-nowrap">· 30 дн: {{ st.last30DaysCount }}</span>
                    </p>
                  }
                </div>
              </div>

              <div class="flex shrink-0 items-center gap-1" data-no-drag>
                @if (canPost()) {
                  <button
                    type="button"
                    [disabled]="busy()"
                    (click)="linkRequest.emit({ templateId: run.templateId, templateTitle: run.template.title })"
                    class="q-chip-btn shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold"
                    title="Привязать контекстную задачу из Lemon Tasks"
                  >
                    {{ run.template.taskLink ? '🔗 ' + run.template.taskLink.taskKey : '+ Tasks' }}
                  </button>
                  <button
                    type="button"
                    [disabled]="busy()"
                    (click)="toggleDay.emit({ templateId: run.templateId, dateKey: run.dateKey })"
                    class="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold transition active:scale-[0.98]"
                    [class]="run.status === 'DONE' ? 'bg-emerald-500 text-white' : 'q-chip-btn'"
                  >
                    {{ run.status === 'DONE' ? '✓ Сделано' : 'Отметить' }}
                  </button>
                }
              </div>
            </div>

            @if (run.habitStats; as st) {
              <div class="mt-2.5 grid grid-cols-7 gap-1" data-no-drag>
                @for (day of st.weekDays; track day.dateKey) {
                  <button
                    type="button"
                    [disabled]="!canPost() || busy() || day.isFuture"
                    (click)="toggleDay.emit({ templateId: run.templateId, dateKey: day.dateKey })"
                    class="q-day-dot flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-semibold transition"
                    [class.q-day-dot--done]="day.completed"
                    [class.q-day-dot--today]="day.isToday && !day.completed"
                    [class.opacity-35]="day.isFuture"
                    [attr.aria-label]="day.label + ' ' + day.dateKey"
                    [title]="day.dateKey"
                  >
                    <span>{{ day.label }}</span>
                    <span class="text-[11px] leading-none">{{ day.completed ? '●' : '○' }}</span>
                  </button>
                }
              </div>
            }
          </article>
        }
      }

      @if (canPost()) {
        <form class="flex flex-wrap items-center gap-1.5 pt-1" data-no-drag (ngSubmit)="submitQuickAdd()">
          <input
            type="text"
            [(ngModel)]="newTitle"
            name="newHabitTitle"
            placeholder="+ Привычка (например: Спорт)"
            class="q-input min-w-[140px] flex-1 rounded-full px-3 py-1.5 text-xs focus:outline-none"
          />
          <div class="flex shrink-0 items-center gap-1.5">
            <select
              [(ngModel)]="newTarget"
              name="newHabitTarget"
              aria-label="Дней в неделю"
              class="q-input rounded-full px-2 py-1.5 text-[11px] focus:outline-none"
            >
              <option [ngValue]="1">1 дн/нед</option>
              <option [ngValue]="2">2 дн/нед</option>
              <option [ngValue]="3">3 дн/нед</option>
              <option [ngValue]="4">4 дн/нед</option>
              <option [ngValue]="5">5 дн/нед</option>
              <option [ngValue]="6">6 дн/нед</option>
              <option [ngValue]="7">7 дн/нед</option>
            </select>
            <button
              type="submit"
              [disabled]="!newTitle.trim() || busy()"
              class="shrink-0 rounded-full px-3 py-1.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-40"
              [style.background]="'var(--board-accent)'"
            >
              +
            </button>
          </div>
        </form>
      }
    </div>
  `,
})
export class QuestHabitTrackerWidgetComponent {
  readonly runs = input<QuestDailyRunView[]>([]);
  readonly canPost = input(true);
  readonly busy = input(false);

  readonly toggleDay = output<{ templateId: string; dateKey: string }>();
  readonly quickAdd = output<{ title: string; weeklyTargetDays: number }>();
  readonly linkRequest = output<QuestLinkRequestEvent>();

  newTitle = '';
  newTarget = 4;

  trendLabel(trend: QuestTrendDirection): string {
    if (trend === 'UP') return '↗ рост';
    if (trend === 'DOWN') return '↘ спад';
    return '→ ровно';
  }

  trendBadgeClass(trend: QuestTrendDirection): string {
    if (trend === 'UP') return 'q-badge--done';
    if (trend === 'DOWN') return 'q-badge--down';
    return 'q-badge--sky';
  }

  submitQuickAdd(): void {
    const title = this.newTitle.trim();
    if (!title) return;
    this.quickAdd.emit({ title, weeklyTargetDays: Number(this.newTarget) || 4 });
    this.newTitle = '';
  }
}
