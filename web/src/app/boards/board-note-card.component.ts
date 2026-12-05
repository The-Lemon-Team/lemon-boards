import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BoardNoteView } from '@lemon/boards-sdk';
import { NoteMarkdownPipe } from '../core/note-markdown.pipe';
import { formatEventDate, relativeTime } from '../core/board-style.utils';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';
import { MediaPlayerComponent } from '../shared/media-player.component';
import { TodoProgressComponent } from '../shared/todo-progress.component';

@Component({
  selector: 'app-board-note-card',
  standalone: true,
  imports: [NoteMarkdownPipe, ActorAvatarComponent, MediaPlayerComponent, TodoProgressComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-note-card.component.html',
})
export class BoardNoteCardComponent {
  readonly note = input.required<BoardNoteView>();
  readonly fluid = input(false);
  readonly canPin = input(true);
  readonly canEdit = input(true);
  readonly canDelete = input(true);
  /** The diary renders its own time/source chrome, so the card hides its relative label. */
  readonly showTime = input(true);
  readonly removeTitle = input('Удалить');
  readonly removeIcon = input('✕');

  readonly edit = output<BoardNoteView>();
  readonly remove = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly tagClick = output<string>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();

  readonly when = computed(() => relativeTime(this.note().updatedAt));
  readonly isMediaFirst = computed(() => ['PHOTO', 'VIDEO', 'AUDIO'].includes(this.note().style));
  readonly visibleTodos = computed(() => this.note().todoItems.slice(0, 6));
  readonly hiddenTodos = computed(() => Math.max(0, this.note().todoItems.length - 6));
  readonly isSticky = computed(() => this.note().style === 'STICKY');
  readonly isCluster = computed(() => this.note().style === 'CLUSTER');
  readonly isIdea = computed(() => this.note().style === 'IDEA');
  readonly isCalendar = computed(() => this.note().style === 'CALENDAR');
  readonly eventLabel = computed(() => formatEventDate(this.note().eventAt));

  onDoubleClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, video, audio, [data-no-drag]')) return;
    if (this.canEdit()) this.edit.emit(this.note());
  }

  toggleTodo(todoId: string): void {
    this.todoToggle.emit({ note: this.note(), todoId });
  }
}
