import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BoardActor, BoardView } from '@lemon/boards-sdk';
import { ChatComposerActor, ChatComposerComponent, ChatSendEvent } from '@lemon/universe-ui';
import { boardActorToComposerActor } from '../core/board-chat.utils';
import { BoardViewMode } from '../core/board-view-mode';
import { BoardMacroKind } from './board-macro-dock.component';

const MINI_MACROS: ReadonlyArray<{ kind: BoardMacroKind; icon: string; title: string }> = [
  { kind: 'AUDIO', icon: '🎧', title: 'Музыка' },
  { kind: 'PHOTO', icon: '🖼️', title: 'Фото' },
  { kind: 'VIDEO', icon: '🎬', title: 'Видео' },
  { kind: 'CALENDAR', icon: '📅', title: 'Календарь' },
  { kind: 'TODO', icon: '✅', title: 'Todolist' },
  { kind: 'IDEA', icon: '💡', title: 'Идея' },
];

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
  readonly viewMode = input<BoardViewMode | null>(null);
  readonly canPost = input(true);
  readonly busy = input(false);
  readonly collapsed = input(false);

  readonly send = output<ChatSendEvent>();
  readonly toggle = output<void>();
  readonly actorChange = output<string | null>();
  readonly pickMacro = output<BoardMacroKind>();

  readonly miniMacros = MINI_MACROS;

  readonly chatActors = computed<ChatComposerActor[]>(() =>
    this.actors().map(boardActorToComposerActor),
  );

  readonly modeLabel = computed(() => {
    const board = this.board();
    const active = this.viewMode();
    const spaceMode =
      active === 'feed' || (!active && board.boardMode === 'VERTICAL_TIMELINE')
        ? 'Воздух'
        : active === 'horizontal' || (!active && board.boardMode === 'HORIZONTAL_TIMELINE')
          ? 'Земля'
          : active === 'diary' || (!active && board.boardMode === 'DIARY')
            ? 'Дневник'
            : active === 'desktop' || (!active && board.boardMode === 'DESKTOP')
              ? 'Рабочий стол'
              : 'Простая';
    return board.seasonsEnabled ? `${spaceMode} · Seasons` : spaceMode;
  });

  onHeadClick(): void {
    if (this.collapsed()) this.toggle.emit();
  }

  onToggleClick(event: Event): void {
    event.stopPropagation();
    this.toggle.emit();
  }

  onComposerSend(event: ChatSendEvent): void {
    this.send.emit(event);
  }

  onMiniMacroClick(event: Event, kind: BoardMacroKind): void {
    event.stopPropagation();
    this.pickMacro.emit(kind);
  }
}
