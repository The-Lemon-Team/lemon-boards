import { ChangeDetectionStrategy, Component, computed, input, output, viewChild } from '@angular/core';
import { BoardNoteView } from '@lemon/boards-sdk';
import { NoteMarkdownPipe } from '../core/note-markdown.pipe';
import {
  formatEventDate,
  resolveActorImageUrl,
  stripDuplicateLeadingHeading,
} from '../core/board-style.utils';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';
import { BoardNoteActionsComponent } from './board-note-actions.component';

@Component({
  selector: 'app-board-note-bubble',
  standalone: true,
  imports: [NoteMarkdownPipe, ActorAvatarComponent, BoardNoteActionsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-note-bubble.component.html',
})
export class BoardNoteBubbleComponent {
  private readonly actions = viewChild(BoardNoteActionsComponent);

  readonly note = input.required<BoardNoteView>();
  readonly when = input('');
  readonly showTime = input(true);
  readonly showPin = input(true);
  readonly showFavorite = input(true);
  readonly canPin = input(true);
  readonly canFavorite = input(true);
  readonly canReply = input(false);
  readonly canInspect = input(false);
  readonly canEdit = input(true);
  readonly canDelete = input(true);
  readonly canStash = input(false);
  readonly removeTitle = input('Удалить заметку');
  readonly removeIcon = input('🗑️');
  readonly confirmRemove = input(true);
  readonly stashTitle = input('Убрать со стола в стопку');

  readonly inspect = output<BoardNoteView>();
  readonly favorite = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly reply = output<BoardNoteView>();
  readonly edit = output<BoardNoteView>();
  readonly stash = output<BoardNoteView>();
  readonly remove = output<BoardNoteView>();
  readonly tagClick = output<string>();

  readonly bubbleTags = computed(() => {
    const note = this.note();
    const hasBadges =
      note.media.length > 0 ||
      note.todoItems.length > 0 ||
      Boolean(note.linkUrl) ||
      Boolean(note.crossRefs?.length);
    return note.tags.slice(0, hasBadges ? 2 : 3);
  });
  readonly hiddenBubbleTags = computed(() =>
    Math.max(0, this.note().tags.length - this.bubbleTags().length),
  );
  readonly firstImageMedia = computed(
    () => this.note().media.find((item) => item.kind === 'IMAGE') ?? null,
  );
  readonly isCalendar = computed(() => this.note().style === 'CALENDAR');
  readonly eventLabel = computed(() => formatEventDate(this.note().eventAt));
  readonly actorImageUrl = computed(() => resolveActorImageUrl(this.note().actorAvatar));
  readonly displayContent = computed(() =>
    stripDuplicateLeadingHeading(this.note().content, this.note().title),
  );

  disarmDelete(): void {
    this.actions()?.disarmDelete();
  }
}
