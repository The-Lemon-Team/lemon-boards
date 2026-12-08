import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FEED_MAX_GROWTH } from '../core/board-view-mode';

/** Inline helper that explains scroll growth and how to switch modes. */
@Component({
  selector: 'app-board-feed-guide',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-feed-guide.component.html',
})
export class BoardFeedGuideComponent {
  readonly growthLevel = input(0);
  readonly maxGrowth = input(FEED_MAX_GROWTH);
  readonly width = input(0);
  readonly noteCount = input(0);
  readonly canPost = input(true);
  readonly compact = input(true);
  readonly newestFirst = input(true);

  readonly add = output<void>();
  readonly toBoard = output<void>();
  readonly reset = output<void>();
  readonly toggleCompact = output<void>();
  readonly toggleOrder = output<void>();

  readonly steps = computed(() =>
    Array.from({ length: this.maxGrowth() + 1 }, (_, index) => index),
  );

  readonly notesLabel = computed(() => {
    const count = this.noteCount();
    const mod10 = count % 10;
    const mod100 = count % 100;
    const word =
      mod10 === 1 && mod100 !== 11
        ? 'заметка'
        : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
          ? 'заметки'
          : 'заметок';
    return `${count} ${word}`;
  });
}
