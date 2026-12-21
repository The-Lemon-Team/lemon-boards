import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import {
  BoardSatellite,
  BoardSatelliteMotion,
  WEATHER_CONDITION_PRESETS,
  WeatherConditionKind,
  generateSatelliteSeed,
} from '@lemon/boards-sdk';
import { ResolvedWeatherView } from './satellite-weather.service';

const QUICK_CITIES = ['Москва', 'Санкт-Петербург', 'Сочи', 'Токио'] as const;

@Component({
  selector: 'app-board-satellite-popover',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-satellite-popover.component.html',
})
export class BoardSatellitePopoverComponent {
  readonly satellite = input.required<BoardSatellite>();
  readonly weather = input.required<ResolvedWeatherView>();
  readonly canManage = input(false);

  readonly updateSatellite = output<Partial<BoardSatellite> & { id: string }>();
  readonly removeSatellite = output<string>();
  readonly refreshWeather = output<string>();
  readonly rebuildPath = output<string>();
  readonly closed = output<void>();

  readonly cityDraft = signal('');
  readonly weatherPresets = WEATHER_CONDITION_PRESETS;
  readonly quickCities = QUICK_CITIES;

  readonly isManual = computed(() => this.satellite().weather?.mode === 'manual');
  readonly activeManualCondition = computed(() => this.satellite().weather?.manualCondition ?? null);

  readonly sourceLabel = computed(() => {
    const src = this.weather().source;
    if (src === 'manual') return 'Ручной сигнал';
    if (src === 'open-meteo') return 'Open-Meteo · Live';
    return 'Офлайн-снимок';
  });

  readonly tempLabel = computed(() => {
    const t = this.weather().temperatureC;
    return t > 0 ? `+${t}°C` : `${t}°C`;
  });

  constructor() {
    effect(() => {
      const loc = this.satellite().weather?.location || 'Москва';
      this.cityDraft.set(loc);
    }, { allowSignalWrites: true });
  }

  applyCity(city?: string): void {
    const nextCity = (city ?? this.cityDraft()).trim().slice(0, 80);
    if (!nextCity) return;
    this.cityDraft.set(nextCity);
    const sat = this.satellite();
    this.updateSatellite.emit({
      id: sat.id,
      weather: {
        ...(sat.weather ?? {}),
        location: nextCity,
        mode: 'live',
      },
    });
    this.refreshWeather.emit(nextCity);
  }

  setWeatherMode(mode: 'live' | 'manual', condition?: WeatherConditionKind): void {
    const sat = this.satellite();
    const nextCondition =
      mode === 'manual'
        ? condition ?? sat.weather?.manualCondition ?? this.weather().condition ?? 'CLEAR'
        : sat.weather?.manualCondition ?? null;
    this.updateSatellite.emit({
      id: sat.id,
      weather: {
        ...(sat.weather ?? {}),
        location: sat.weather?.location || 'Москва',
        mode,
        manualCondition: nextCondition,
      },
    });
    if (mode === 'live') {
      this.refreshWeather.emit(sat.weather?.location || 'Москва');
    }
  }

  setMotion(motion: BoardSatelliteMotion): void {
    const sat = this.satellite();
    this.updateSatellite.emit({
      id: sat.id,
      motion,
      ...(motion !== 'still' ? { pathSeed: generateSatelliteSeed() } : {}),
    });
  }

  onRebuildPath(): void {
    const sat = this.satellite();
    this.updateSatellite.emit({
      id: sat.id,
      pathSeed: generateSatelliteSeed(),
    });
    this.rebuildPath.emit(sat.id);
  }
}
