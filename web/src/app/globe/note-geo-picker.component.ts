import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { NoteGeoLocation, normalizeNoteGeo, parseNoteGeoText } from '@lemon/boards-sdk';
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
  readonly invalidCoords = signal(false);

  readonly summary = computed(() => {
    const current = this.geo();
    if (!current) return null;
    const coords = formatGeoCoords(current);
    const place = [current.label, current.country].filter(Boolean).join(', ');
    return place && place !== coords ? `${place} · ${coords}` : coords;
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
          this.invalidCoords.set(false);
          return;
        }
        this.latText.set(String(current.lat));
        this.lonText.set(String(current.lon));
        this.labelText.set(current.label ?? '');
        this.countryText.set(current.country ?? '');
        this.invalidCoords.set(false);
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
    const raw = (event.target as HTMLInputElement).value;
    const pair = parseNoteGeoText(raw);
    if (pair && /[,;\s]/.test(raw.trim())) {
      this.latText.set(String(pair.lat));
      this.lonText.set(String(pair.lon));
      if (pair.label && !this.labelText().trim()) this.labelText.set(pair.label);
      this.invalidCoords.set(false);
      this.geoChange.emit({
        lat: pair.lat,
        lon: pair.lon,
        label: this.labelText().trim() || pair.label || null,
        country: this.countryText().trim() || pair.country || null,
      });
      return;
    }
    this.latText.set(raw);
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
    this.invalidCoords.set(false);
    this.geoChange.emit(null);
  }

  private emitDraft(): void {
    const rawLat = this.latText().trim().replace(',', '.');
    const rawLon = this.lonText().trim().replace(',', '.');
    if (!rawLat && !rawLon) {
      this.invalidCoords.set(false);
      this.geoChange.emit(null);
      return;
    }
    if (!rawLat || !rawLon) {
      this.invalidCoords.set(false);
      return;
    }
    const parsed = normalizeNoteGeo({
      lat: Number(rawLat),
      lon: Number(rawLon),
      label: this.labelText().trim() || null,
      country: this.countryText().trim() || null,
    });
    if (parsed) {
      this.invalidCoords.set(false);
      this.geoChange.emit(parsed);
    } else {
      this.invalidCoords.set(true);
    }
  }
}
