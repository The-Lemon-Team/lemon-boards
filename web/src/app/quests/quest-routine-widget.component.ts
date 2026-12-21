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

const ROUTINE_TIME_FMT = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow',
  hour: '2-digit',
  minute: '2-digit',
});

@Component({
  selector: 'app-quest-routine-widget',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quest-routine-widget.component.html',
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
      return ROUTINE_TIME_FMT.format(new Date(iso));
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
