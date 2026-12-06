import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Soft blurred + shadowed top atmospheric canopy rendered behind the compact
 * fixed header pill and search bar so scrolled notes remain subtly separated
 * without a hard opaque bar.
 */
@Component({
  selector: 'app-board-header-substrate',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="board-header-substrate"
      [class.board-header-substrate--dark]="dark()"
      aria-hidden="true"
    >
      <span class="board-header-substrate__veil"></span>
      <span class="board-header-substrate__glow"></span>
    </div>
  `,
})
export class BoardHeaderSubstrateComponent {
  readonly dark = input(false);
}
