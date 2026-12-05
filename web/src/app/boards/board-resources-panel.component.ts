import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BoardView, buildSeasonsFeedUrl } from '@lemon/boards-sdk';
import { BoardIntegrations } from '../core/boards-api.service';
import { BoardPanelLayout } from './board-panel.types';

interface ResourceLink {
  id: 'seasons' | 'timelines';
  icon: string;
  title: string;
  hint: string;
  url: string | null;
  state: 'online' | 'offline' | 'disabled';
  enabled: boolean;
}

/** Panel1: resources pinned to the board through Lemon Seasons / TimeLines integrations. */
@Component({
  selector: 'app-board-resources-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-resources-panel.component.html',
})
export class BoardResourcesPanelComponent {
  readonly board = input.required<BoardView>();
  readonly integrations = input<BoardIntegrations | null>(null);
  readonly canManage = input(false);
  readonly layout = input<BoardPanelLayout>('dock');
  readonly closable = input(false);

  readonly configure = output<void>();
  readonly syncSeasons = output<void>();
  readonly close = output<void>();

  readonly links = computed<ResourceLink[]>(() => {
    const board = this.board();
    const integrations = this.integrations();

    const seasonsEnabled = board.seasonsEnabled;
    const seasonsUrl = seasonsEnabled
      ? buildSeasonsFeedUrl(integrations?.seasons.webUrl ?? integrations?.seasons.baseUrl ?? '', board.seasonsFeedSlug)
      : null;
    const timelinesEnabled = board.timelinesEnabled;
    const timelinesUrl = timelinesEnabled
      ? board.timelinesBoardUrl ?? integrations?.timelines.url ?? null
      : null;

    return [
      {
        id: 'seasons',
        icon: '🍋',
        title: 'Lemon Seasons',
        hint: seasonsEnabled ? `feed: ${board.seasonsFeedSlug}` : 'Проекция в ленту отключена',
        url: seasonsUrl,
        state: !seasonsEnabled ? 'disabled' : integrations?.seasons.connected ? 'online' : 'offline',
        enabled: seasonsEnabled,
      },
      {
        id: 'timelines',
        icon: '🕒',
        title: 'TimeLines',
        hint: timelinesEnabled
          ? board.timelinesBoardSlug
            ? `board: ${board.timelinesBoardSlug}`
            : 'Зеркало ещё не создано'
          : 'Зеркало доски не подключено',
        url: timelinesUrl,
        state: !timelinesEnabled ? 'disabled' : integrations?.timelines.connected ? 'online' : 'offline',
        enabled: timelinesEnabled,
      },
    ];
  });

  readonly activeCount = computed(() => this.links().filter((link) => link.enabled).length);
  readonly modeLabel = computed(() => {
    switch (this.board().integrationMode) {
      case 'TIMELINES_SEASONS':
        return 'сквозной режим';
      case 'TIMELINES':
        return 'TimeLines';
      case 'SEASONS':
        return 'Seasons';
      default:
        return 'автономно';
    }
  });
}
