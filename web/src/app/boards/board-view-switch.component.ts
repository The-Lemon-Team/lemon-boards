import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { BOARD_VIEW_MODES, BoardViewMode } from '../core/board-view-mode';

/** Compact map/feed switch shown in the board topbar (labels drop out in the compact header). */
@Component({
  selector: 'app-board-view-switch',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-view-switch.component.html',
})
export class BoardViewSwitchComponent {
  readonly mode = input<BoardViewMode>('board');
  readonly compact = input(false);
  readonly modeChange = output<BoardViewMode>();

  readonly modes = BOARD_VIEW_MODES;
}
