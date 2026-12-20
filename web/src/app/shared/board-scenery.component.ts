import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BoardThemePreset } from '@lemon/boards-sdk';
import { CyberpunkNeonSceneryComponent } from './scenery/cyberpunk-neon-scenery.component';
import { DeepCosmosSceneryComponent } from './scenery/deep-cosmos-scenery.component';
import { LavenderDuskSceneryComponent } from './scenery/lavender-dusk-scenery.component';
import { MidnightSpaceSceneryComponent } from './scenery/midnight-space-scenery.component';
import { MintGardenSceneryComponent } from './scenery/mint-garden-scenery.component';
import { PastelCitySceneryComponent } from './scenery/pastel-city-scenery.component';
import { SunsetBeachSceneryComponent } from './scenery/sunset-beach-scenery.component';

const DARK_NATIVE_PRESETS = new Set<BoardThemePreset>([
  'midnight-ink',
  'cyberpunk-neon',
  'deep-cosmos',
]);

const FULL_BLEED_PRESETS = new Set<BoardThemePreset>([
  'cyberpunk-neon',
  'deep-cosmos',
]);

/**
 * Background scenery illustration, one composition per board theme.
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
    CyberpunkNeonSceneryComponent,
    DeepCosmosSceneryComponent,
  ],
  host: {
    '[class.board-scenery-host--full]': 'isFullBleed()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-scenery.component.html',
})
export class BoardSceneryComponent {
  readonly preset = input<BoardThemePreset>('pastel-day');
  readonly hideCelestial = input(false);
  readonly nightFactor = input(0);

  readonly isFullBleed = computed(() => FULL_BLEED_PRESETS.has(this.preset()));

  /** Only dim daylight-first illustrations at night; dark-native scenes self-adapt. */
  readonly applyNightTint = computed(
    () => this.nightFactor() > 0.02 && !DARK_NATIVE_PRESETS.has(this.preset()),
  );
}
