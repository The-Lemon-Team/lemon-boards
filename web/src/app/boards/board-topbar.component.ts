import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BoardTodoStats, BoardView } from '@lemon/boards-sdk';
import { BoardSeasonsStatus } from '../core/boards-api.service';
import { initials, pluralizeRu } from '../core/board-style.utils';
import { BoardViewMode } from '../core/board-view-mode';
import { HorizontalDayTimeSnapshot, createDefaultDayTimeSnapshot } from '../core/horizontal-daytime.service';
import { BoardViewSwitchComponent } from './board-view-switch.component';

export interface BoardStatsView {
  notes: number;
  pinned: number;
  media: number;
  todo: BoardTodoStats;
}

/** Secondary panel that can be expanded under the header. */
export type BoardHeaderPanel = 'resources' | 'filters' | 'daytime' | 'files';

@Component({
  selector: 'app-board-topbar',
  standalone: true,
  imports: [RouterLink, BoardViewSwitchComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-topbar.component.html',
})
export class BoardTopbarComponent {
  readonly board = input.required<BoardView>();
  readonly seasons = input<BoardSeasonsStatus | null>(null);
  readonly stats = input<BoardStatsView | null>(null);
  readonly activePanel = input<BoardHeaderPanel | null>(null);
  readonly stackOpen = input(false);
  readonly resourceCount = input(0);
  readonly activeFilterCount = input(0);
  readonly activeTag = input<string | null>(null);
  readonly viewMode = input<BoardViewMode>('board');
  readonly dayTime = input<HorizontalDayTimeSnapshot | null>(null);
  readonly isDark = input(false);
  /** Collapsed single-row header used when the user wants the canvas to breathe. */
  readonly compact = input(false);

  readonly settings = output<void>();
  readonly togglePinned = output<void>();
  readonly addNote = output<void>();
  readonly panelToggle = output<BoardHeaderPanel>();
  readonly viewModeChange = output<BoardViewMode>();
  readonly toggleCompact = output<void>();
  readonly hidePanels = output<void>();
  readonly toggleBoardFavorite = output<void>();
  readonly toggleTheme = output<void>();
  readonly clearTag = output<void>();
  readonly openLikesTop = output<void>();

  readonly privacyLabel = computed(() => (this.board().privacy === 'PUBLIC' ? 'Публичная' : 'Приватная'));
  readonly boardDescription = computed(() => this.board().description?.trim() ?? '');
  readonly members = computed(() => this.board().members.slice(0, 5));
  readonly extraMembers = computed(() => Math.max(0, this.board().members.length - 5));
  readonly seasonsOnline = computed(() => this.seasons()?.connected === true);
  readonly showSeasonsStatus = computed(
    () => this.board().seasonsEnabled && !this.seasons()?.disabled && this.seasons() !== null,
  );
  readonly seasonsLabel = computed(() => {
    const s = this.seasons();
    if (!this.board().seasonsEnabled || s?.disabled) return 'автономно';
    if (s === null) return 'автономно';
    return this.seasonsOnline() ? 'Seasons online' : 'Seasons offline';
  });
  readonly compactTitle = computed(
    () =>
      `${this.board().title} · ${this.privacyLabel()}${this.board().allowAgents ? '' : ' · AI-агенты запрещены'}`,
  );
  readonly activeDayTime = computed(() => this.dayTime() ?? createDefaultDayTimeSnapshot());
  readonly notesCountLabel = computed(() =>
    pluralizeRu(this.board().notesCount, 'заметка', 'заметки', 'заметок'),
  );
  readonly favoriteCountLabel = computed(() =>
    pluralizeRu(this.board().favoriteCount, 'избранная', 'избранных', 'избранных'),
  );

  initials = initials;
}
