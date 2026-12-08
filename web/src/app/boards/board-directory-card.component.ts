import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BoardView } from '@lemon/boards-sdk';
import { relativeTime } from '../core/board-style.utils';

export function boardModeBadge(board: BoardView): { icon: string; label: string } {
  if (board.boardKind === 'TIMELINE') return { icon: '🕘', label: 'Mirror' };
  switch (board.boardMode) {
    case 'VERTICAL_TIMELINE':
      return { icon: '🌬️', label: 'Воздух' };
    case 'HORIZONTAL_TIMELINE':
      return { icon: '🌍', label: 'Земля' };
    case 'DIARY':
      return { icon: '📓', label: 'Дневник' };
    case 'DESKTOP':
      return { icon: '🖥️', label: 'Рабочий стол' };
    default:
      return { icon: '📌', label: 'Простая' };
  }
}

@Component({
  selector: 'app-board-directory-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-directory-card.component.html',
})
export class BoardDirectoryCardComponent {
  readonly board = input.required<BoardView>();
  readonly previewGradient = input.required<string>();
  readonly posterUrl = input.required<string>();
  readonly nightFactor = input(0);

  readonly open = output<BoardView>();
  readonly favoriteToggle = output<BoardView>();
  readonly posterDownload = output<BoardView>();

  readonly badge = computed(() => boardModeBadge(this.board()));
  readonly updatedLabel = computed(() => relativeTime(this.board().updatedAt));

  onCardKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.open.emit(this.board());
    }
  }

  onFavoriteClick(event: Event): void {
    event.stopPropagation();
    this.favoriteToggle.emit(this.board());
  }

  onPosterClick(event: Event): void {
    event.stopPropagation();
    this.posterDownload.emit(this.board());
  }
}
