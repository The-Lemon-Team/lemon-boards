import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BoardFolderView, BoardView } from '@lemon/boards-sdk';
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
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-directory-card.component.html',
})
export class BoardDirectoryCardComponent {
  readonly board = input.required<BoardView>();
  readonly folders = input<BoardFolderView[]>([]);
  readonly previewGradient = input.required<string>();
  readonly posterUrl = input.required<string>();
  readonly nightFactor = input(0);

  readonly open = output<BoardView>();
  readonly favoriteToggle = output<BoardView>();
  readonly posterDownload = output<BoardView>();
  readonly folderAssign = output<{ board: BoardView; folderId: string | null }>();

  readonly badge = computed(() => boardModeBadge(this.board()));
  readonly updatedLabel = computed(() => relativeTime(this.board().updatedAt));
  readonly currentFolder = computed(() => {
    const id = this.board().folderId;
    if (!id) return null;
    return this.folders().find((f) => f.id === id) ?? null;
  });

  onFavoriteClick(event: Event): void {
    event.stopPropagation();
    this.favoriteToggle.emit(this.board());
  }

  onPosterClick(event: Event): void {
    event.stopPropagation();
    this.posterDownload.emit(this.board());
  }

  onFolderSelect(event: Event): void {
    event.stopPropagation();
    const raw = (event.target as HTMLSelectElement).value;
    this.folderAssign.emit({ board: this.board(), folderId: raw ? raw : null });
  }
}
