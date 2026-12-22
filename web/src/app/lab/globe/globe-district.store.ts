import { Injectable, computed, signal } from '@angular/core';
import {
  GLOBE_DISTRICTS,
  GlobeDistrictDef,
  getDistrictById,
  isGeoInDistrict,
} from './globe-districts-data';
import { GlobePinItem } from './globe-notes.utils';

/** Manages localized district switching, layer toggles and district pin filtering in Lab Globe mode. */
@Injectable()
export class GlobeDistrictStore {
  readonly districts = GLOBE_DISTRICTS;
  readonly activeDistrictId = signal<string | null>(null);
  readonly menuOpen = signal(false);
  readonly plannedHint = signal<GlobeDistrictDef | null>(null);
  readonly showSubwayCutaway = signal(true);
  readonly showTraffic = signal(true);
  readonly showLandmarkLabels = signal(false);
  readonly cityEngine = signal<'canvas' | 'maplibre'>('canvas');
  readonly showCityWaterways = signal(true);
  readonly showCityDistrict = signal(true);
  readonly showVillageZones = signal(false);
  readonly showVillageArchetypes = signal(true);
  readonly hoveredDistrict = signal<{ district: GlobeDistrictDef; x: number; y: number } | null>(null);

  readonly activeDistrict = computed(() => getDistrictById(this.activeDistrictId()));

  filterDistrictPins(realPins: readonly GlobePinItem[], demoMode: boolean): readonly GlobePinItem[] {
    const dist = this.activeDistrict();
    if (!dist) return [];
    const real = realPins.filter((p) => isGeoInDistrict(p.lat, p.lon, dist));
    return demoMode ? [...real, ...dist.demoPins] : real;
  }

  findDemoPinById(id: string): GlobePinItem | null {
    return this.activeDistrict()?.demoPins.find((p) => p.id === id) ?? null;
  }

  resolvePin(allPins: readonly GlobePinItem[], id: string | null): GlobePinItem | null {
    if (!id) return null;
    return allPins.find((p) => p.id === id) ?? this.findDemoPinById(id);
  }

  computeSidebarPins(allPins: readonly GlobePinItem[], realPins: readonly GlobePinItem[], demoMode: boolean): readonly GlobePinItem[] {
    return this.activeDistrict() ? this.filterDistrictPins(realPins, demoMode) : allPins;
  }

  openDistrict(district: GlobeDistrictDef | null): 'globe' | 'planned' | 'ready' {
    this.menuOpen.set(false);
    if (!district) {
      this.plannedHint.set(null);
      this.activeDistrictId.set(null);
      return 'globe';
    }
    if (district.status === 'planned') {
      this.activeDistrictId.set(null);
      this.plannedHint.set(district);
      return 'planned';
    }
    this.plannedHint.set(null);
    this.activeDistrictId.set(district.id);
    return 'ready';
  }
}
