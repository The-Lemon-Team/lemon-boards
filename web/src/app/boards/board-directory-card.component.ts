import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BoardFolderRef, BoardFolderView, BoardView } from '@lemon/boards-sdk';
import { relativeTime } from '../core/board-style.utils';

export function boardModeBadge(board: BoardView): { icon: string; label: string } {
  if (board.boardKind === 'TIMELINE') return { icon: '🕘', label: 'Mirror' };
  switch (board.boardMode) {
    case 'VERTICAL_TIMELINE':
      return { icon: '🧵', label: 'Вертикальный' };
    case 'HORIZONTAL_TIMELINE':
      return { icon: '🛤️', label: 'Горизонтальный' };
    case 'DIARY':
      return { icon: '📓', label: 'Дневник' };
    case 'DESKTOP':
      return { icon: '🖥️', label: 'Рабочий стол' };
    case 'QUESTS':
      return { icon: '🎯', label: 'Квесты' };
    case 'GLOBE':
      return { icon: '🌍', label: 'Глобус · Lab' };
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
  readonly folderAssign = output<{ board: BoardView; folderIds: string[] }>();

  readonly pickerOpen = signal(false);

  readonly badge = computed(() => boardModeBadge(this.board()));
  readonly updatedLabel = computed(() => relativeTime(this.board().updatedAt));
  readonly boardFolderIds = computed(() => {
    const b = this.board();
    if (Array.isArray(b.folderIds) && b.folderIds.length > 0) return b.folderIds;
    return b.folderId ? [b.folderId] : [];
  });
  readonly assignedFolders = computed<BoardFolderRef[]>(() => {
    const b = this.board();
    if (Array.isArray(b.folders) && b.folders.length > 0) return b.folders;
    const ids = this.boardFolderIds();
    const all = this.folders();
    return ids
      .map((id) => all.find((f) => f.id === id))
      .filter((f): f is BoardFolderView => Boolean(f))
      .map((f) => ({ id: f.id, name: f.name, icon: f.icon, color: f.color }));
  });

  onFavoriteClick(event: Event): void {
    event.stopPropagation();
    this.favoriteToggle.emit(this.board());
  }

  onPosterClick(event: Event): void {
    event.stopPropagation();
    this.posterDownload.emit(this.board());
  }

  togglePicker(event: Event): void {
    event.stopPropagation();
    this.pickerOpen.update((v) => !v);
  }

  isInFolder(folderId: string): boolean {
    return this.boardFolderIds().includes(folderId);
  }

  toggleFolder(event: Event, folderId: string): void {
    event.stopPropagation();
    const current = this.boardFolderIds();
    const next = current.includes(folderId)
      ? current.filter((id) => id !== folderId)
      : [...current, folderId];
    this.folderAssign.emit({ board: this.board(), folderIds: next });
  }
}
