import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BoardView, buildSeasonsFeedUrl } from '@lemon/boards-sdk';
import { BoardIntegrations } from '../core/boards-api.service';
import { BoardPanelLayout } from './board-panel.types';

interface ResourceLink {
  id: 'seasons';
  icon: string;
  title: string;
  hint: string;
  url: string | null;
  state: 'online' | 'offline' | 'disabled';
  enabled: boolean;
}

/** Panel1: resources pinned to the board (Lemon Seasons feed & workspace status). */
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
  readonly busy = input(false);
  readonly layout = input<BoardPanelLayout>('popup');
  readonly closable = input(false);

  readonly configure = output<void>();
  readonly syncSeasons = output<void>();
  readonly close = output<void>();

  readonly links = computed<ResourceLink[]>(() => {
    const board = this.board();
    const integrations = this.integrations();

    const seasonsDisabled = Boolean(integrations?.seasons.disabled);
    const seasonsEnabled = board.seasonsEnabled && !seasonsDisabled;
    if (seasonsDisabled && !seasonsEnabled) {
      return [];
    }
    const seasonsUrl = seasonsEnabled
      ? buildSeasonsFeedUrl(integrations?.seasons.webUrl ?? integrations?.seasons.baseUrl ?? '', board.seasonsFeedSlug)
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
    ];
  });

  readonly activeCount = computed(() => this.links().filter((link) => link.enabled).length);
  readonly modeLabel = computed(() =>
    this.board().seasonsEnabled && !this.integrations()?.seasons.disabled ? 'Seasons' : 'автономно',
  );
}
