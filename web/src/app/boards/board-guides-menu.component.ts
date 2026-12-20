import { ChangeDetectionStrategy, Component, computed, inject, model } from '@angular/core';
import { CANVAS_GUIDE_PRESETS, CanvasGuidePreset } from '../core/board-guides.utils';
import { CanvasGuidesPrefsService } from '../core/canvas-guides-prefs.service';

@Component({
  selector: 'app-board-guides-menu',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-guides-menu.component.html',
})
export class BoardGuidesMenuComponent {
  readonly prefs = inject(CanvasGuidesPrefsService);
  readonly open = model(false);
  readonly presets = CANVAS_GUIDE_PRESETS;

  readonly activePresetMeta = computed(
    () => this.presets.find((item) => item.id === this.prefs.preset()) ?? this.presets[0],
  );

  readonly hasAnyActive = computed(() => {
    const s = this.prefs.settings();
    return s.preset !== 'off' || s.smartGuides || s.minimap || s.compass;
  });

  toggle(event: MouseEvent): void {
    event.stopPropagation();
    this.open.update((v) => !v);
  }

  selectPreset(preset: CanvasGuidePreset): void {
    this.prefs.setPreset(preset);
  }
}
