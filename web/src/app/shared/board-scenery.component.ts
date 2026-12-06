import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { BoardThemePreset } from '@lemon/boards-sdk';
import { LavenderDuskSceneryComponent } from './scenery/lavender-dusk-scenery.component';
import { MidnightSpaceSceneryComponent } from './scenery/midnight-space-scenery.component';
import { MintGardenSceneryComponent } from './scenery/mint-garden-scenery.component';
import { PastelCitySceneryComponent } from './scenery/pastel-city-scenery.component';
import { SunsetBeachSceneryComponent } from './scenery/sunset-beach-scenery.component';

/**
 * Bottom-of-canvas cartoon scenery, one illustration per board theme.
 * Purely decorative: pointer events are disabled so it never blocks notes.
 */
@Component({
  selector: 'app-board-scenery',
  standalone: true,
  imports: [
    PastelCitySceneryComponent,
    MintGardenSceneryComponent,
    LavenderDuskSceneryComponent,
    SunsetBeachSceneryComponent,
    MidnightSpaceSceneryComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-scenery.component.html',
})
export class BoardSceneryComponent {
  readonly preset = input<BoardThemePreset>('pastel-day');
  readonly hideCelestial = input(false);
  readonly nightFactor = input(0);
}
