import { ChangeDetectionStrategy, Component, computed, input, output, signal, viewChild } from '@angular/core';
import { BoardNoteMedia, BoardNoteView, SimpleBoardTab } from '@lemon/boards-sdk';
import { NoteMarkdownPipe } from '../core/note-markdown.pipe';
import {
  formatEventDate,
  resolveActorImageUrl,
  stripDuplicateLeadingHeading,
} from '../core/board-style.utils';
import { extractYouTubeLinks } from '../core/youtube.utils';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';
import { YouTubePreviewComponent } from '../shared/youtube-preview.component';
import { BoardNoteActionsComponent } from './board-note-actions.component';
import { NoteReactionsBarComponent } from './note-reactions-bar.component';

@Component({
  selector: 'app-board-note-bubble',
  standalone: true,
  imports: [NoteMarkdownPipe, ActorAvatarComponent, BoardNoteActionsComponent, YouTubePreviewComponent, NoteReactionsBarComponent],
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
  readonly simpleBoards = input<SimpleBoardTab[]>([]);

  readonly inspect = output<BoardNoteView>();
  readonly favorite = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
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
  readonly thumbFailedIds = signal<Record<string, boolean>>({});
  readonly imageMediaPreview = computed(() =>
    this.note().media.filter((item) => item.kind === 'IMAGE').slice(0, 4),
  );
  readonly extraImageCount = computed(() =>
    Math.max(0, this.note().media.filter((item) => item.kind === 'IMAGE').length - 4),
  );
  readonly nonImageMedia = computed(() =>
    this.note().media.filter((item) => item.kind !== 'IMAGE'),
  );
  readonly youtubeVideos = computed(() =>
    extractYouTubeLinks(this.note().content, this.note().linkUrl, this.note().linkTitle),
  );
  readonly isCalendar = computed(() => this.note().style === 'CALENDAR');
  readonly eventLabel = computed(() => formatEventDate(this.note().eventAt));
  readonly actorImageUrl = computed(() => resolveActorImageUrl(this.note().actorAvatar));
  readonly displayContent = computed(() =>
    stripDuplicateLeadingHeading(this.note().content, this.note().title),
  );

  mediaThumbSrc(item: BoardNoteMedia): string {
    return item.thumbnailUrl && !this.thumbFailedIds()[item.id] ? item.thumbnailUrl : item.url;
  }

  onThumbError(item: BoardNoteMedia): void {
    if (item.thumbnailUrl && !this.thumbFailedIds()[item.id]) {
      this.thumbFailedIds.update((map) => ({ ...map, [item.id]: true }));
    }
  }

  disarmDelete(): void {
    this.actions()?.disarmDelete();
  }
}
