import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { BoardView, SimpleBoardTab } from '@lemon/boards-sdk';
import { BoardDragDropService } from '../core/board-drag-drop.service';
import { BoardViewMode } from '../core/board-view-mode';

/**
 * Left-rail section listing Simple Board sub-boards and all accessible top-level boards
 * with instant switching and drag-and-drop note transfer targets.
 */
@Component({
  selector: 'app-board-left-boards-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-left-boards-panel.component.html',
})
export class BoardLeftBoardsPanelComponent {
  readonly dnd = inject(BoardDragDropService);

  readonly boards = input<BoardView[]>([]);
  readonly currentBoardSlug = input.required<string>();
  readonly viewMode = input<BoardViewMode>('board');
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly activeSimpleBoardId = input<string>('simple-main');

  readonly selectBoard = output<string>();
  readonly selectSimpleBoard = output<string>();

  readonly sortedBoards = computed(() => {
    const current = this.currentBoardSlug();
    const list = [...this.boards()];
    return list.sort((a, b) => {
      if (a.slug === current) return -1;
      if (b.slug === current) return 1;
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return a.title.localeCompare(b.title, 'ru');
    });
  });

  readonly isDraggingNote = computed(() => this.dnd.activeDrag()?.kind === 'note');
}
