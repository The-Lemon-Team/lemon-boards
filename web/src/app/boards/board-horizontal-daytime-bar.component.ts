import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DAY_TIME_QUICK_PHASES } from '@lemon/boards-sdk';
import { HorizontalDayTimeAction, HorizontalDayTimeSnapshot } from '../core/horizontal-daytime.service';

/**
 * Compact Day-Time Atmosphere bar / section panel for all board views.
 * Lets users follow live time, pick Dawn/Day/Sunset/Night, scrub all 24h intermediate
 * themes, play a cycle preview, and switch between Smooth (slow) and Instant transitions.
 */
@Component({
  selector: 'app-board-horizontal-daytime-bar',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-horizontal-daytime-bar.component.html',
})
export class BoardHorizontalDaytimeBarComponent {
  readonly state = input.required<HorizontalDayTimeSnapshot>();
  readonly layout = input<'bar' | 'section'>('bar');
  readonly closable = input(false);
  readonly action = output<HorizontalDayTimeAction>();
  readonly close = output<void>();

  readonly quickPhases = DAY_TIME_QUICK_PHASES;

  onSliderInput(event: Event): void {
    const minutes = Number((event.target as HTMLInputElement).value);
    if (!Number.isFinite(minutes)) return;
    this.action.emit({ type: 'setMinutes', minutes, immediate: true });
  }

  isPhaseActive(phaseMinutes: number): boolean {
    const s = this.state();
    return s.mode === 'manual' && !s.playing && Math.abs(s.targetMinutes - phaseMinutes) <= 15;
  }
}
