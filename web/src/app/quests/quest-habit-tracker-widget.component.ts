import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { QuestDailyRunView, QuestTrendDirection } from '@lemon/boards-sdk';
import { QuestLinkRequestEvent } from './quest-checklist-widget.component';

@Component({
  selector: 'app-quest-habit-tracker-widget',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quest-habit-tracker-widget.component.html',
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
