import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { NoteGeoLocation, normalizeNoteGeo } from '@lemon/boards-sdk';
import { GLOBE_CITY_PRESETS, GlobeCityPreset, formatGeoCoords } from './globe-presets';

@Component({
  selector: 'app-note-geo-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './note-geo-picker.component.html',
})
export class NoteGeoPickerComponent {
  readonly geo = input<NoteGeoLocation | null>(null);
  readonly compact = input(false);
  readonly geoChange = output<NoteGeoLocation | null>();

  readonly presets = GLOBE_CITY_PRESETS;
  readonly latText = signal('');
  readonly lonText = signal('');
  readonly labelText = signal('');
  readonly countryText = signal('');

  readonly summary = computed(() => {
    const current = this.geo();
    if (!current) return null;
    const place = [current.label, current.country].filter(Boolean).join(', ');
    return place ? `${place} · ${formatGeoCoords(current)}` : formatGeoCoords(current);
  });

  constructor() {
    effect(
      () => {
        const current = this.geo();
        if (!current) {
          this.latText.set('');
          this.lonText.set('');
          this.labelText.set('');
          this.countryText.set('');
          return;
        }
        this.latText.set(String(current.lat));
        this.lonText.set(String(current.lon));
        this.labelText.set(current.label ?? '');
        this.countryText.set(current.country ?? '');
      },
      { allowSignalWrites: true },
    );
  }

  pickPreset(preset: GlobeCityPreset): void {
    const next: NoteGeoLocation = {
      lat: preset.lat,
      lon: preset.lon,
      label: preset.label,
      country: preset.country,
    };
    this.geoChange.emit(next);
  }

  onLatInput(event: Event): void {
    this.latText.set((event.target as HTMLInputElement).value);
    this.emitDraft();
  }

  onLonInput(event: Event): void {
    this.lonText.set((event.target as HTMLInputElement).value);
    this.emitDraft();
  }

  onLabelInput(event: Event): void {
    this.labelText.set((event.target as HTMLInputElement).value);
    this.emitDraft();
  }

  clear(): void {
    this.latText.set('');
    this.lonText.set('');
    this.labelText.set('');
    this.countryText.set('');
    this.geoChange.emit(null);
  }

  private emitDraft(): void {
    const rawLat = this.latText().trim().replace(',', '.');
    const rawLon = this.lonText().trim().replace(',', '.');
    if (!rawLat && !rawLon) {
      this.geoChange.emit(null);
      return;
    }
    const parsed = normalizeNoteGeo({
      lat: Number(rawLat),
      lon: Number(rawLon),
      label: this.labelText().trim() || null,
      country: this.countryText().trim() || null,
    });
    if (parsed) {
      this.geoChange.emit(parsed);
    }
  }
}
