import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { BoardNoteView } from '@lemon/boards-sdk';
import {
  FEED_BASE_WIDTH,
  FEED_GROWTH_SCROLL_STEP,
  FEED_GROWTH_STEP,
  FEED_MAX_GROWTH,
} from '../core/board-view-mode';
import { BoardFeedGuideComponent } from './board-feed-guide.component';
import { BoardNoteCardComponent } from './board-note-card.component';

/**
 * Vertical presentation of the same bounded board. It scrolls independently of
 * the map, widens a little with every scroll step and keeps the dashed timeline
 * spine in the centre. Notes stay server-clamped; this component only reorders
 * them chronologically and never mutates their coordinates.
 */
@Component({
  selector: 'app-board-feed-view',
  standalone: true,
  imports: [BoardFeedGuideComponent, BoardNoteCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-feed-view.component.html',
})
export class BoardFeedViewComponent {
  private readonly scrollHost = viewChild<ElementRef<HTMLElement>>('feedScroll');
  private hasLoaded = false;
  private lastNoteCount = 0;

  readonly notes = input.required<BoardNoteView[]>();
  readonly canPost = input(true);
  readonly canPin = input(true);
  readonly canEdit = input(true);
  readonly canDelete = input(true);

  readonly addNote = output<void>();
  readonly switchToBoard = output<void>();
  readonly edit = output<BoardNoteView>();
  readonly remove = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly tagClick = output<string>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();

  readonly maxGrowth = FEED_MAX_GROWTH;
  readonly growthLevel = signal(0);
  readonly feedWidth = computed(
    () => FEED_BASE_WIDTH + this.growthLevel() * FEED_GROWTH_STEP,
  );

  constructor() {
    effect(() => {
      const count = this.notes().length;
      if (!this.hasLoaded) {
        this.hasLoaded = true;
        this.lastNoteCount = count;
        return;
      }
      if (count > this.lastNoteCount) {
        this.lastNoteCount = count;
        requestAnimationFrame(() => this.scrollToLatest());
      } else {
        this.lastNoteCount = count;
      }
    });
  }

  onScroll(event: Event): void {
    const host = event.target as HTMLElement | null;
    if (!host) return;
    const level = Math.min(
      this.maxGrowth,
      Math.floor(host.scrollTop / FEED_GROWTH_SCROLL_STEP),
    );
    if (level > this.growthLevel()) this.growthLevel.set(level);
  }

  resetGrowth(): void {
    this.growthLevel.set(0);
    this.scrollHost()?.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private scrollToLatest(): void {
    const host = this.scrollHost()?.nativeElement;
    if (!host) return;
    host.scrollTo({ top: host.scrollHeight, behavior: 'smooth' });
  }
}
