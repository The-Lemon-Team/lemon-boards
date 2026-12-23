import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ChronicleMonthBucket, GlobePinItem } from './globe-notes.utils';

@Component({
  selector: 'app-globe-chronicle-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './globe-chronicle-bar.component.html',
})
export class GlobeChronicleBarComponent {
  readonly pins = input.required<readonly GlobePinItem[]>();
  readonly months = input.required<readonly ChronicleMonthBucket[]>();
  readonly currentIndex = input(0);
  readonly playing = input(false);
  readonly speed = input<0.5 | 1 | 2>(1);
  readonly progressive = input(true);
  readonly isDark = input(false);

  readonly togglePlay = output<void>();
  readonly step = output<number>();
  readonly seekIndex = output<number>();
  readonly cycleSpeed = output<void>();
  readonly toggleProgressive = output<void>();

  readonly activePin = computed(() => this.pins()[this.currentIndex()] ?? null);
  readonly activeMonthIndex = computed(() => this.activePin()?.monthIndex ?? -1);
  readonly maxIndex = computed(() => Math.max(0, this.pins().length - 1));
  readonly yearLabel = computed(() => {
    const first = this.pins().find((p) => p.dateKey)?.dateKey;
    return first ? first.slice(0, 4) : '';
  });

  onRangeInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(val)) {
      this.seekIndex.emit(val);
    }
  }

  jumpToMonth(bucket: ChronicleMonthBucket): void {
    if (bucket.firstPinIndex >= 0) {
      this.seekIndex.emit(bucket.firstPinIndex);
    }
  }
}
