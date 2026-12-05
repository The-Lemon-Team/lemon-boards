import { ChangeDetectionStrategy, Component, output } from '@angular/core';

export type MediaMacroKind = 'AUDIO' | 'PHOTO' | 'VIDEO';

export interface MediaMacro {
  kind: MediaMacroKind;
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
  readonly picked = output<{ kind: MediaMacroKind; event: MouseEvent }>();

  readonly macros: MediaMacro[] = [
    { kind: 'AUDIO', icon: '🎧', title: 'Музыка', hint: 'Трек · плейлист · эмбиент', tone: 'macro-card--audio' },
    { kind: 'PHOTO', icon: '🖼️', title: 'Фото', hint: 'Кадр · галерея · настроение', tone: 'macro-card--photo' },
    { kind: 'VIDEO', icon: '🎬', title: 'Видео', hint: 'Клип · запись · нарезка', tone: 'macro-card--video' },
  ];

  pick(kind: MediaMacroKind, event: MouseEvent): void {
    event.stopPropagation();
    this.picked.emit({ kind, event });
  }
}
