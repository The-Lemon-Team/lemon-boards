import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { WORKSTATIONS, WorkstationUser } from '@lemon/boards-sdk';
import { IdentityService } from './core/identity.service';
import { ToastHostComponent } from './shared/toast-host.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, ToastHostComponent],
  templateUrl: './app.component.html',
})
export class AppComponent {
  readonly identity = inject(IdentityService);
  readonly workstations = WORKSTATIONS;

  setWorkstation(user: WorkstationUser): void {
    this.identity.setWorkstation(user);
  }
}
