import { ChangeDetectionStrategy, Component, computed, input, output, signal, viewChild } from '@angular/core';
import { BoardCrossRefView, BoardNoteView, SimpleBoardTab } from '@lemon/boards-sdk';
import { NoteMarkdownPipe } from '../core/note-markdown.pipe';
import {
  formatEventDate,
  relativeTime,
  resolveActorImageUrl,
  stripDuplicateLeadingHeading,
} from '../core/board-style.utils';
import { extractYouTubeLinks } from '../core/youtube.utils';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';
import { MediaPlayerComponent } from '../shared/media-player.component';
import { TodoProgressComponent } from '../shared/todo-progress.component';
import { YouTubePreviewComponent } from '../shared/youtube-preview.component';
import { BoardNoteActionsComponent } from './board-note-actions.component';
import { BoardNoteBubbleComponent } from './board-note-bubble.component';
import { NoteReactionsBarComponent } from './note-reactions-bar.component';

export type BoardNoteCardVariant = 'canvas' | 'vertical' | 'horizontal-bubble';

const SEMANTIC_TYPE_META: Record<string, { icon: string; label: string }> = {
  thought: { icon: '💭', label: 'Мысль' },
  proposal: { icon: '✨', label: 'Предложение' },
  action: { icon: '⚡', label: 'Действие' },
};

@Component({
  selector: 'app-board-note-card',
  standalone: true,
  imports: [
    NoteMarkdownPipe,
    ActorAvatarComponent,
    MediaPlayerComponent,
    TodoProgressComponent,
    YouTubePreviewComponent,
    BoardNoteActionsComponent,
    BoardNoteBubbleComponent,
    NoteReactionsBarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-note-card.component.html',
  host: {
    '[class.is-bubble]': 'isBubble()',
  },
})
export class BoardNoteCardComponent {
  private readonly bubble = viewChild(BoardNoteBubbleComponent);
  private readonly actions = viewChild(BoardNoteActionsComponent);
  readonly note = input.required<BoardNoteView>();
  readonly variant = input<BoardNoteCardVariant>('canvas');
  readonly fluid = input(false);
  readonly showPin = input(true);
  readonly showFavorite = input(true);
  readonly canPin = input(true);
  readonly canFavorite = input(true);
  readonly canReply = input(false);
  readonly canInspect = input(false);
  readonly canEdit = input(true);
  readonly canDelete = input(true);
  readonly canStash = input(false);
  /** The diary renders its own time/source chrome, so the card hides its relative label. */
  readonly showTime = input(true);
  readonly removeTitle = input('Удалить заметку');
  readonly removeIcon = input('🗑️');
  readonly confirmRemove = input(true);
  readonly stashTitle = input('Убрать со стола в стопку');
  readonly simpleBoards = input<SimpleBoardTab[]>([]);

  readonly edit = output<BoardNoteView>();
  readonly inspect = output<BoardNoteView>();
  readonly remove = output<BoardNoteView>();
  readonly stash = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
  readonly favorite = output<BoardNoteView>();
  readonly reply = output<BoardNoteView>();
  readonly tagClick = output<string>();
  readonly crossRefClick = output<BoardCrossRefView>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();

  readonly when = computed(() => {
    const note = this.note();
    if (this.variant() === 'horizontal-bubble' && note.time) {
      return note.time.slice(0, 5);
    }
    if (this.variant() !== 'canvas' && note.time) {
      return note.dateKey ? `${note.dateKey} · ${note.time}` : note.time;
    }
    return relativeTime(note.updatedAt);
  });
  readonly isCompact = computed(() => this.variant() === 'horizontal-bubble' || this.variant() === 'canvas');
  readonly isBubble = computed(() => this.variant() === 'horizontal-bubble' || this.variant() === 'canvas');
  readonly isMediaFirst = computed(() => ['PHOTO', 'VIDEO', 'AUDIO'].includes(this.note().style));
  readonly visibleTodos = computed(() => this.note().todoItems.slice(0, this.isCompact() ? 3 : 6));
  readonly hiddenTodos = computed(() => Math.max(0, this.note().todoItems.length - this.visibleTodos().length));
  readonly isSticky = computed(() => this.note().style === 'STICKY');
  readonly isCluster = computed(() => this.note().style === 'CLUSTER');
  readonly isIdea = computed(() => this.note().style === 'IDEA');
  readonly isCalendar = computed(() => this.note().style === 'CALENDAR');
  readonly eventLabel = computed(() => formatEventDate(this.note().eventAt));
  readonly actorImageUrl = computed(() => resolveActorImageUrl(this.note().actorAvatar));
  readonly displayContent = computed(() =>
    stripDuplicateLeadingHeading(this.note().content, this.note().title),
  );
  readonly youtubeVideos = computed(() =>
    extractYouTubeLinks(this.note().content, this.note().linkUrl, this.note().linkTitle),
  );
  readonly focusedYtId = signal<string | null>(null);
  readonly focusedYtCounter = signal(0);
  readonly semanticMeta = computed(() => {
    const type = this.note().semanticType;
    return type && type !== 'thought' ? SEMANTIC_TYPE_META[type] ?? null : null;
  });

  onDoubleClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, video, audio, [data-no-drag]')) return;
    if (this.canInspect()) {
      this.inspect.emit(this.note());
      return;
    }
    if (this.canEdit()) this.edit.emit(this.note());
  }

  disarmDelete(): void {
    this.bubble()?.disarmDelete();
    this.actions()?.disarmDelete();
  }

  onContentClick(event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    const chip = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a.yt-chip[data-yt-id]');
    if (!chip) return;
    const videoId = chip.dataset['ytId'];
    if (!videoId) return;
    event.preventDefault();
    event.stopPropagation();
    this.focusedYtId.set(videoId);
    this.focusedYtCounter.update((n) => n + 1);
  }

  toggleTodo(todoId: string): void {
    this.todoToggle.emit({ note: this.note(), todoId });
  }
}
