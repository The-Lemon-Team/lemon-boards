import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import {
  HorizontalDisplayStyle,
  HorizontalHorizon,
  HorizontalJumpPill,
} from '@lemon/boards-sdk';

export interface HorizontalHorizonOption {
  id: HorizontalHorizon;
  label: string;
}

const HORIZON_OPTIONS: readonly HorizontalHorizonOption[] = [
  { id: 'day', label: 'День' },
  { id: 'month', label: 'Месяц' },
  { id: 'season', label: 'Сезон' },
  { id: 'year', label: 'Год' },
];

@Component({
  selector: 'app-board-horizontal-toolbar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-horizontal-toolbar.component.html',
})
export class BoardHorizontalToolbarComponent {
  readonly horizonOptions = HORIZON_OPTIONS;

  readonly horizon = input.required<HorizontalHorizon>();
  readonly selectedDay = input.required<string>();
  readonly todayKey = input.required<string>();
  readonly yesterdayKey = input.required<string>();
  readonly showAllDays = input(false);
  readonly totalNotesCount = input(0);
  readonly visibleNotesCount = input(0);
  readonly activeTitle = input('');
  readonly periodBadge = input('');
  readonly milestoneCount = input(0);
  readonly milestonesOnly = input(false);
  readonly peakCount = input(0);
  readonly quickHours = input<number[]>([]);
  readonly quickJumps = input<HorizontalJumpPill[]>([]);
  readonly displayStyle = input<HorizontalDisplayStyle>('cards');
  readonly scaleLabel = input('1.5× Шире');
  readonly adaptTheme = input(false);
  readonly showRays = input(true);
  readonly isFullscreen = input(false);

  readonly horizonChange = output<HorizontalHorizon>();
  readonly shiftPeriod = output<number>();
  readonly pickDate = output<string>();
  readonly jumpCurrent = output<void>();
  readonly toggleAllDays = output<void>();
  readonly toggleMilestonesOnly = output<void>();
  readonly jumpHour = output<number>();
  readonly jumpRetro = output<HorizontalJumpPill>();
  readonly cycleDisplayStyle = output<void>();
  readonly cycleScale = output<void>();
  readonly toggleAdaptTheme = output<void>();
  readonly toggleRays = output<void>();
  readonly toggleFullscreen = output<void>();

  onDateInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    if (val) this.pickDate.emit(val);
  }

  displayStyleLabel(): string {
    const mode = this.displayStyle();
    if (mode === 'beacons') return '🚩 Маяки';
    if (mode === 'compact') return 'Компактные';
    return this.horizon() === 'day' ? 'Стандартные' : 'Карточки';
  }
}
