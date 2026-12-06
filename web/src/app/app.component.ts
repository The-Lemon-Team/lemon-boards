import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { WORKSTATIONS, WorkstationUser } from '@lemon/boards-sdk';
import { boardStyleVars } from './core/board-style.utils';
import { HorizontalDayTimeService } from './core/horizontal-daytime.service';
import { IdentityService } from './core/identity.service';
import { ToastHostComponent } from './shared/toast-host.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ToastHostComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
})
export class AppComponent {
  readonly identity = inject(IdentityService);
  readonly dayTime = inject(HorizontalDayTimeService);
  readonly workstations = WORKSTATIONS;

  readonly dayTheme = this.dayTime.appTheme;
  readonly styleVars = computed(() => boardStyleVars(this.dayTheme().style));
  readonly isDark = computed(() => this.dayTheme().style.isDark);

  setWorkstation(user: WorkstationUser): void {
    this.identity.setWorkstation(user);
  }
}
