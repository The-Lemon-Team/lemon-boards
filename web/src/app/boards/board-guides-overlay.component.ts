import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  CanvasGuidePreset,
  SmartGuideLine,
  computeSectorDividers,
} from '../core/board-guides.utils';

@Component({
  selector: 'app-board-guides-overlay',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-guides-overlay.component.html',
})
export class BoardGuidesOverlayComponent {
  readonly preset = input<CanvasGuidePreset>('frame');
  readonly boardWidth = input.required<number>();
  readonly boardHeight = input.required<number>();
  readonly active = input(false);
  readonly smartGuides = input<readonly SmartGuideLine[]>([]);

  readonly centerX = computed(() => Math.round(this.boardWidth() / 2));
  readonly centerY = computed(() => Math.round(this.boardHeight() / 2));

  readonly showCenterLocal = computed(() => this.preset() === 'center' || this.preset() === 'frame');
  readonly showCornerMarks = computed(() => this.preset() === 'frame' || this.preset() === 'sectors');
  readonly showSectors = computed(() => this.preset() === 'sectors');

  readonly sectorDividers = computed(() =>
    this.showSectors() ? computeSectorDividers(this.boardWidth(), this.boardHeight()) : { xs: [], ys: [] },
  );
}
