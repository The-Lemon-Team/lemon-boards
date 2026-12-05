import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { BoardActor, NoteStyle } from '@lemon/boards-sdk';
import { WorkspaceFilters } from '../core/board-workspace.store';
import { ALL_NOTE_STYLES, NOTE_STYLE_META } from '../core/board-style.utils';

@Component({
  selector: 'app-board-toolbar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-toolbar.component.html',
})
export class BoardToolbarComponent {
  readonly filters = input.required<WorkspaceFilters>();
  readonly tags = input<Array<{ tag: string; count: number }>>([]);
  readonly actors = input<BoardActor[]>([]);
  readonly zoom = input(1);
  readonly hasActiveFilters = input(false);

  readonly searchChange = output<string>();
  readonly actorChange = output<string | null>();
  readonly styleChange = output<NoteStyle | null>();
  readonly pinnedToggle = output<void>();
  readonly tagToggle = output<string>();
  readonly clear = output<void>();
  readonly zoomIn = output<void>();
  readonly zoomOut = output<void>();
  readonly zoomReset = output<void>();

  readonly styles = ALL_NOTE_STYLES;
  readonly styleMeta = NOTE_STYLE_META;

  onSearch(event: Event): void {
    this.searchChange.emit((event.target as HTMLInputElement).value);
  }

  onActor(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.actorChange.emit(value || null);
  }

  onStyle(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.styleChange.emit((value || null) as NoteStyle | null);
  }
}
