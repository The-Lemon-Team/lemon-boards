import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Full-bleed living deep cosmos scenery with layered nebula, ringed planet, comet,
 * and detailed flying saucers (UFOs). Pure vector gradients, zero idle GPU animations.
 */
@Component({
  selector: 'app-deep-cosmos-scenery',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './deep-cosmos-scenery.component.html',
})
export class DeepCosmosSceneryComponent {
  readonly nightFactor = input(1);
  readonly isDark = computed(() => this.nightFactor() >= 0.45);
}
