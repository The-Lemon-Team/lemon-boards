import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BoardTodoStats, BoardView } from '@lemon/boards-sdk';
import { BoardSeasonsStatus } from '../core/boards-api.service';
import { initials } from '../core/board-style.utils';

export interface BoardStatsView {
  notes: number;
  pinned: number;
  media: number;
  todo: BoardTodoStats;
}

@Component({
  selector: 'app-board-topbar',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-topbar.component.html',
})
export class BoardTopbarComponent {
  readonly board = input.required<BoardView>();
  readonly seasons = input<BoardSeasonsStatus | null>(null);
  readonly stats = input<BoardStatsView | null>(null);
  readonly busy = input(false);

  readonly settings = output<void>();
  readonly syncSeasons = output<void>();
  readonly togglePinned = output<void>();
  readonly addNote = output<void>();

  readonly privacyLabel = computed(() => (this.board().privacy === 'PUBLIC' ? 'Публичная' : 'Приватная'));
  readonly members = computed(() => this.board().members.slice(0, 5));
  readonly extraMembers = computed(() => Math.max(0, this.board().members.length - 5));
  readonly seasonsOnline = computed(() => this.seasons()?.connected === true);

  initials = initials;
}
