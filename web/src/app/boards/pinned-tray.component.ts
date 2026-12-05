import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { BoardNoteView } from '@lemon/boards-sdk';
import { relativeTime } from '../core/board-style.utils';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';

@Component({
  selector: 'app-pinned-tray',
  standalone: true,
  imports: [ActorAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pinned-tray.component.html',
})
export class PinnedTrayComponent {
  readonly notes = input.required<BoardNoteView[]>();
  readonly canPin = input(true);

  readonly focus = output<BoardNoteView>();
  readonly unpin = output<BoardNoteView>();
  readonly close = output<void>();

  when(iso: string | null): string {
    return relativeTime(iso);
  }

  snippet(content: string): string {
    const plain = (content || '')
      .replace(/[*_`#>]/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    return plain.length > 96 ? `${plain.slice(0, 96)}…` : plain || 'Без текста';
  }
}
