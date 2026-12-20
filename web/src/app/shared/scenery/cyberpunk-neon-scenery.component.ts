import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Full-bleed futuristic Cyberpunk megapolis scenery.
 * Uses pure vector gradients (no SVG blur filters or infinite animations) for zero idle GPU cost.
 */
@Component({
  selector: 'app-cyberpunk-neon-scenery',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cyberpunk-neon-scenery.component.html',
})
export class CyberpunkNeonSceneryComponent {
  readonly nightFactor = input(1);
  readonly isDark = computed(() => this.nightFactor() >= 0.45);
}
