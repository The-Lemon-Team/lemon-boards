import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { BoardActor, BoardNoteView, NoteReactionSummary } from '@lemon/boards-sdk';
import { BoardCommentsUiService } from '../core/board-comments-ui.service';
import { BoardLikesUiService } from '../core/board-likes-ui.service';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';

@Component({
  selector: 'app-note-reactions-bar',
  standalone: true,
  imports: [ActorAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './note-reactions-bar.component.html',
})
export class NoteReactionsBarComponent {
  private readonly likesUi = inject(BoardLikesUiService, { optional: true });
  private readonly commentsUi = inject(BoardCommentsUiService, { optional: true });

  readonly note = input.required<BoardNoteView>();
  readonly compact = input(false);
  readonly maxPills = input(8);

  readonly hasLikesUi = Boolean(this.likesUi);
  readonly hasCommentsUi = Boolean(this.commentsUi);
  readonly canReact = computed(() => this.likesUi?.canReact() ?? false);
  readonly likeBusy = computed(() => this.likesUi?.likeBusy() ?? false);
  readonly activeActor = computed<BoardActor | null>(() => this.likesUi?.activeLikeActor() ?? null);
  readonly isActorMenuOpen = computed(() => Boolean(this.likesUi?.actorMenu()));
  readonly reactions = computed(() => this.note().reactionsSummary ?? []);
  readonly visibleReactions = computed(() => this.reactions().slice(0, this.maxPills()));
  readonly hiddenCount = computed(() => Math.max(0, this.reactions().length - this.visibleReactions().length));

  pillTitle(reaction: NoteReactionSummary): string {
    const actorsText = reaction.actors
      .map((a) => `${a.actorName}${a.count > 1 ? ` ×${a.count}` : ''}`)
      .join(', ');
    return actorsText
      ? `${reaction.emoji} ${reaction.count} · ${actorsText} (нажмите, чтобы добавить от имени персонажа)`
      : `${reaction.emoji} ${reaction.count} (нажмите, чтобы добавить от имени персонажа)`;
  }

  onActorClick(event: MouseEvent): void {
    event.stopPropagation();
    const el = event.currentTarget as HTMLElement | null;
    this.likesUi?.openActorMenu(el?.getBoundingClientRect());
  }

  onPillClick(event: MouseEvent, emoji: string): void {
    event.stopPropagation();
    const el = event.currentTarget as HTMLElement | null;
    this.likesUi?.openQuickLike(this.note(), el?.getBoundingClientRect(), emoji);
  }

  onAddClick(event: MouseEvent): void {
    event.stopPropagation();
    const el = event.currentTarget as HTMLElement | null;
    this.likesUi?.openQuickLike(this.note(), el?.getBoundingClientRect());
  }

  onHistoryClick(event: MouseEvent): void {
    event.stopPropagation();
    void this.likesUi?.openHistory(this.note());
  }

  onCommentsClick(event: MouseEvent): void {
    event.stopPropagation();
    void this.commentsUi?.openComments(this.note());
  }
}
