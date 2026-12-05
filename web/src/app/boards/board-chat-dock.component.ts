import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BoardActor, BoardView } from '@lemon/boards-sdk';
import { ChatComposerActor, ChatComposerComponent, ChatSendEvent } from '@lemon/universe-ui';
import { boardActorToComposerActor } from '../core/board-chat.utils';

/**
 * Bottom send island. Message history lives in the pinned/history column on the
 * left; this dock only owns the composer and its write permissions.
 */
@Component({
  selector: 'app-board-chat-dock',
  standalone: true,
  imports: [ChatComposerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-chat-dock.component.html',
})
export class BoardChatDockComponent {
  readonly board = input.required<BoardView>();
  readonly actors = input<BoardActor[]>([]);
  readonly selectedActorId = input<string | null>(null);
  readonly canPost = input(true);
  readonly busy = input(false);
  readonly collapsed = input(false);

  readonly send = output<ChatSendEvent>();
  readonly toggle = output<void>();
  readonly actorChange = output<string | null>();

  readonly chatActors = computed<ChatComposerActor[]>(() =>
    this.actors().map(boardActorToComposerActor),
  );

  readonly modeLabel = computed(() => {
    switch (this.board().integrationMode) {
      case 'TIMELINES_SEASONS':
        return 'TimeLines + Seasons';
      case 'TIMELINES':
        return 'TimeLines';
      case 'SEASONS':
        return 'Seasons';
      default:
        return 'Standalone';
    }
  });

  onComposerSend(event: ChatSendEvent): void {
    this.send.emit(event);
  }
}
