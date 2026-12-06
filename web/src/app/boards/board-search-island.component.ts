import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Standalone search island placed under the board header, outside its container. */
@Component({
  selector: 'app-board-search-island',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-search-island.component.html',
})
export class BoardSearchIslandComponent {
  readonly search = input('');
  readonly resultCount = input<number | null>(null);
  readonly embedded = input(false);

  readonly searchChange = output<string>();
  readonly clear = output<void>();

  onInput(event: Event): void {
    this.searchChange.emit((event.target as HTMLInputElement).value);
  }
}
