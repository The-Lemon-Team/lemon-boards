import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  BOARD_SATELLITE_CATALOG,
  BoardSatellite,
  BoardSatelliteKind,
} from '@lemon/boards-sdk';

@Component({
  selector: 'app-board-satellites-menu',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-satellites-menu.component.html',
})
export class BoardSatellitesMenuComponent {
  readonly satellites = input<BoardSatellite[]>([]);
  readonly open = input(false);
  readonly canManage = input(false);

  readonly openChange = output<boolean>();
  readonly toggleSatellite = output<BoardSatelliteKind>();
  readonly focusSatellite = output<BoardSatellite>();

  readonly catalog = BOARD_SATELLITE_CATALOG;

  readonly activeCount = computed(() => this.satellites().filter((s) => s.enabled).length);

  findByKind(kind: BoardSatelliteKind): BoardSatellite | null {
    return this.satellites().find((s) => s.kind === kind && s.enabled) ?? null;
  }

  onToggleButton(event: MouseEvent): void {
    event.stopPropagation();
    this.openChange.emit(!this.open());
  }

  onPickKind(kind: BoardSatelliteKind, available: boolean): void {
    if (!available) return;
    const existing = this.findByKind(kind);
    if (existing && !this.canManage()) {
      this.focusSatellite.emit(existing);
      this.openChange.emit(false);
      return;
    }
    this.toggleSatellite.emit(kind);
    this.openChange.emit(false);
  }

  onFocusClick(event: MouseEvent, sat: BoardSatellite): void {
    event.stopPropagation();
    this.focusSatellite.emit(sat);
    this.openChange.emit(false);
  }
}
