import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { BoardActor, NoteStyle } from '@lemon/boards-sdk';
import { WorkspaceFilters } from '../core/board-workspace.store';
import { ALL_NOTE_STYLES, NOTE_STYLE_META } from '../core/board-style.utils';
import { BoardPanelLayout } from './board-panel.types';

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
  readonly hasActiveFilters = input(false);
  readonly layout = input<BoardPanelLayout>('dock');
  readonly closable = input(false);

  readonly actorChange = output<string | null>();
  readonly styleChange = output<NoteStyle | null>();
  readonly pinnedToggle = output<void>();
  readonly favoriteToggle = output<void>();
  readonly tagToggle = output<string>();
  readonly clear = output<void>();
  readonly close = output<void>();

  readonly styles = ALL_NOTE_STYLES;
  readonly styleMeta = NOTE_STYLE_META;

  onActor(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.actorChange.emit(value || null);
  }

  onStyle(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.styleChange.emit((value || null) as NoteStyle | null);
  }
}
