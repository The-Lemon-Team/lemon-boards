import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { QuestDailyRunView, QuestDaySlot } from '@lemon/boards-sdk';

interface SlotGroup {
  slot: QuestDaySlot;
  label: string;
  icon: string;
  items: QuestDailyRunView[];
}

const SLOT_META: ReadonlyArray<{ slot: QuestDaySlot; label: string; icon: string }> = [
  { slot: 'MORNING', label: 'Утро', icon: '🌅' },
  { slot: 'DAY', label: 'День', icon: '☀️' },
  { slot: 'EVENING', label: 'Вечер', icon: '🌙' },
  { slot: 'ANYTIME', label: 'В любое время', icon: '✨' },
];

@Component({
  selector: 'app-quest-routine-widget',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="q-root space-y-3 text-[var(--board-ink)]">
      <!-- Progress header -->
      <div class="flex items-center justify-between gap-2 text-xs">
        <span class="font-semibold opacity-80">
          Выполнено: {{ completedCount() }} / {{ runs().length }}
        </span>
        <span class="font-mono text-[11px] font-bold" [style.color]="'var(--board-accent)'">
          {{ percent() }}%
        </span>
      </div>
      <div class="h-1.5 w-full overflow-hidden rounded-full" [style.background]="'var(--q-track)'">
        <div
          class="h-full rounded-full transition-[width] duration-200"
          [style.width.%]="percent()"
          [style.background]="'var(--board-accent)'"
        ></div>
      </div>

      @if (runs().length === 0) {
        <p class="rounded-xl border border-dashed px-3 py-4 text-center text-xs opacity-70" [style.border-color]="'var(--q-border)'">
          Рутинных задач пока нет. Добавьте первую ниже или примените стартовый набор.
        </p>
      } @else {
        <div class="space-y-2.5">
          @for (group of groups(); track group.slot) {
            <div class="space-y-1.5">
              <div class="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider opacity-65">
                <span>{{ group.icon }}</span>
                <span>{{ group.label }}</span>
              </div>
              <div class="flex flex-wrap gap-1.5">
                @for (run of group.items; track run.id) {
                  <button
                    type="button"
                    data-no-drag
                    [disabled]="!canPost() || busy()"
                    (click)="toggle.emit(run.templateId)"
                    class="q-pill group flex max-w-full items-center gap-1.5 rounded-2xl border px-2.5 py-1.5 text-left text-xs font-medium leading-snug transition active:scale-[0.98]"
                    [class.q-pill--done]="run.status === 'DONE'"
                    [title]="run.metricHint ? 'Метрика: ' + run.metricHint : run.template.title"
                  >
                    <span class="shrink-0 text-sm leading-none">{{ run.status === 'DONE' ? '✓' : run.template.icon }}</span>
                    <span
                      class="min-w-0 break-words"
                      [class.line-through]="run.status === 'DONE'"
                      [class.opacity-75]="run.status === 'DONE'"
                    >
                      {{ run.template.title }}
                    </span>
                    @if (run.metricHint) {
                      <span class="q-badge q-badge--sky shrink-0 font-mono text-[10px]">
                        {{ run.metricHint }}
                      </span>
                    }
                    @if (run.completedAt && run.status === 'DONE') {
                      <span class="shrink-0 font-mono text-[10px] opacity-65">{{ formatTime(run.completedAt) }}</span>
                    }
                  </button>
                }
              </div>
            </div>
          }
        </div>
      }

      @if (canPost()) {
        <form class="flex flex-wrap items-center gap-1.5 pt-1" data-no-drag (ngSubmit)="submitQuickAdd()">
          <input
            type="text"
            [(ngModel)]="newTitle"
            name="newRoutineTitle"
            placeholder="+ Рутина (например: Зарядка)"
            class="q-input min-w-[140px] flex-1 rounded-full px-3 py-1.5 text-xs focus:outline-none"
          />
          <div class="flex shrink-0 items-center gap-1.5">
            <select
              [(ngModel)]="newSlot"
              name="newRoutineSlot"
              aria-label="Время дня"
              class="q-input rounded-full px-2 py-1.5 text-[11px] focus:outline-none"
            >
              <option value="MORNING">🌅 Утро</option>
              <option value="DAY">☀️ День</option>
              <option value="EVENING">🌙 Вечер</option>
              <option value="ANYTIME">✨ Любое</option>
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
export class QuestRoutineWidgetComponent {
  readonly runs = input<QuestDailyRunView[]>([]);
  readonly canPost = input(true);
  readonly busy = input(false);

  readonly toggle = output<string>();
  readonly quickAdd = output<{ title: string; daySlot: QuestDaySlot }>();

  newTitle = '';
  newSlot: QuestDaySlot = 'MORNING';

  readonly completedCount = computed(
    () => this.runs().filter((r) => r.status === 'DONE' || r.status === 'SKIPPED').length,
  );
  readonly percent = computed(() => {
    const total = this.runs().length;
    return total > 0 ? Math.round((this.completedCount() / total) * 100) : 0;
  });

  readonly groups = computed<SlotGroup[]>(() => {
    const list = this.runs();
    return SLOT_META.map((m) => ({
      ...m,
      items: list.filter((r) => r.template.daySlot === m.slot),
    })).filter((g) => g.items.length > 0);
  });

  formatTime(iso: string): string {
    try {
      return new Intl.DateTimeFormat('ru-RU', {
        timeZone: 'Europe/Moscow',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  }

  submitQuickAdd(): void {
    const title = this.newTitle.trim();
    if (!title) return;
    this.quickAdd.emit({ title, daySlot: this.newSlot });
    this.newTitle = '';
  }
}
