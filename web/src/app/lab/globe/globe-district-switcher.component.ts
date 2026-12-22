import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { GlobeDistrictDef } from './globe-districts-data';

@Component({
  selector: 'app-globe-district-switcher',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './globe-district-switcher.component.html',
})
export class GlobeDistrictSwitcherComponent {
  readonly districts = input.required<readonly GlobeDistrictDef[]>();
  readonly activeDistrictId = input<string | null>(null);
  readonly menuOpen = model(false);

  readonly selectDistrict = output<GlobeDistrictDef | null>();

  readonly featuredDistrict = computed(
    () => this.districts().find((d) => d.status === 'ready') ?? this.districts()[0] ?? null,
  );

  choose(district: GlobeDistrictDef | null): void {
    this.menuOpen.set(false);
    this.selectDistrict.emit(district);
  }
}
