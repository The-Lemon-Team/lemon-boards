import { ChangeDetectionStrategy, Component, output } from '@angular/core';

export type BoardMacroKind = 'AUDIO' | 'PHOTO' | 'VIDEO' | 'CALENDAR' | 'TODO' | 'IDEA';

export interface BoardMacro {
  kind: BoardMacroKind;
  icon: string;
  title: string;
  hint: string;
  tone: string;
}

@Component({
  selector: 'app-board-macro-dock',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-macro-dock.component.html',
})
export class BoardMacroDockComponent {
  readonly picked = output<BoardMacroKind>();

  readonly macros: BoardMacro[] = [
    { kind: 'AUDIO', icon: '🎧', title: 'Музыка', hint: 'Трек или эмбиент', tone: 'macro-card--audio' },
    { kind: 'PHOTO', icon: '🖼️', title: 'Фото', hint: 'Кадр или галерея', tone: 'macro-card--photo' },
    { kind: 'VIDEO', icon: '🎬', title: 'Видео', hint: 'Клип или запись', tone: 'macro-card--video' },
    { kind: 'CALENDAR', icon: '📅', title: 'Календарь', hint: 'Событие с датой', tone: 'macro-card--calendar' },
    { kind: 'TODO', icon: '✅', title: 'Todolist', hint: 'Чек-лист и прогресс', tone: 'macro-card--todo' },
    { kind: 'IDEA', icon: '💡', title: 'Idea', hint: 'Быстрая идея', tone: 'macro-card--idea' },
  ];

  pick(kind: BoardMacroKind, event: MouseEvent): void {
    event.stopPropagation();
    this.picked.emit(kind);
  }
}
