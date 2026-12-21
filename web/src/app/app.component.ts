import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { WORKSTATIONS, WorkstationUser } from '@lemon/boards-sdk';
import { AppThemeService } from './core/app-theme.service';
import { BoardPerfMonitorService } from './core/board-perf-monitor.service';
import { boardStyleVars } from './core/board-style.utils';
import { IdentityService } from './core/identity.service';
import { PerfHudComponent } from './shared/perf-hud.component';
import { ToastHostComponent } from './shared/toast-host.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ToastHostComponent, PerfHudComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
})
export class AppComponent {
  readonly identity = inject(IdentityService);
  readonly appTheme = inject(AppThemeService);
  readonly perf = inject(BoardPerfMonitorService);
  readonly workstations = WORKSTATIONS;

  readonly styleVars = computed(() => boardStyleVars(this.appTheme.shellStyle()));
  readonly isDark = this.appTheme.isDark;

  setWorkstation(user: WorkstationUser): void {
    this.identity.setWorkstation(user);
  }

  toggleTheme(): void {
    this.appTheme.toggle();
  }
}
