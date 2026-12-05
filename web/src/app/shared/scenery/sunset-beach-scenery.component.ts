import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-sunset-beach-scenery',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sunset-beach-scenery.component.html',
})
export class SunsetBeachSceneryComponent {}