import { Injectable, NgZone, computed, inject, signal } from '@angular/core';
import { ALEX_VILLAGE_CENTER } from './globe-alexeyevskaya-data';

export type WeatherConditionId =
  | 'clear'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'storm'
  | 'snow';

export interface VillageWeatherSnapshot {
  readonly condition: WeatherConditionId;
  readonly label: string;
  readonly icon: string;
  readonly temperatureC: number;
  readonly apparentTempC: number;
  readonly humidityPct: number;
  readonly windSpeedKmh: number;
  readonly windDirectionDeg: number;
  readonly precipitationMm: number;
  readonly past3DaysPrecipMm: number;
  readonly cloudCoverPct: number;
  readonly isDay: boolean;
  readonly weatherCode: number;
  readonly updatedAt: string;
  readonly source: 'live' | 'fallback' | 'simulated';
}

export interface WeatherPresetOption {
  readonly id: WeatherConditionId | 'live';
  readonly label: string;
  readonly icon: string;
}

export const WEATHER_PRESET_OPTIONS: readonly WeatherPresetOption[] = [
  { id: 'live', label: 'Живая', icon: '📡' },
  { id: 'clear', label: 'Ясно', icon: '☀️' },
  { id: 'cloudy', label: 'Облачно', icon: '⛅' },
  { id: 'rain', label: 'Дождь', icon: '🌧️' },
  { id: 'storm', label: 'Гроза', icon: '⛈️' },
  { id: 'fog', label: 'Туман', icon: '🌫️' },
  { id: 'snow', label: 'Снег', icon: '❄️' },
];

const SIMULATED_PRESETS: Record<WeatherConditionId, Omit<VillageWeatherSnapshot, 'updatedAt' | 'source'>> = {
  clear: {
    condition: 'clear',
    label: 'Ясно и солнечно',
    icon: '☀️',
    temperatureC: 26,
    apparentTempC: 27,
    humidityPct: 44,
    windSpeedKmh: 9,
    windDirectionDeg: 210,
    precipitationMm: 0,
    past3DaysPrecipMm: 0,
    cloudCoverPct: 12,
    isDay: true,
    weatherCode: 0,
  },
  'partly-cloudy': {
    condition: 'partly-cloudy',
    label: 'Переменная облачность',
    icon: '⛅',
    temperatureC: 21,
    apparentTempC: 20,
    humidityPct: 55,
    windSpeedKmh: 13,
    windDirectionDeg: 235,
    precipitationMm: 0,
    past3DaysPrecipMm: 0.4,
    cloudCoverPct: 48,
    isDay: true,
    weatherCode: 2,
  },
  cloudy: {
    condition: 'cloudy',
    label: 'Пасмурно',
    icon: '☁️',
    temperatureC: 16,
    apparentTempC: 15,
    humidityPct: 68,
    windSpeedKmh: 16,
    windDirectionDeg: 260,
    precipitationMm: 0,
    past3DaysPrecipMm: 1.2,
    cloudCoverPct: 86,
    isDay: true,
    weatherCode: 3,
  },
  fog: {
    condition: 'fog',
    label: 'Туман над поймой',
    icon: '🌫️',
    temperatureC: 9,
    apparentTempC: 8,
    humidityPct: 95,
    windSpeedKmh: 5,
    windDirectionDeg: 180,
    precipitationMm: 0,
    past3DaysPrecipMm: 2.1,
    cloudCoverPct: 90,
    isDay: true,
    weatherCode: 45,
  },
  drizzle: {
    condition: 'drizzle',
    label: 'Моросящий дождь',
    icon: '🌦️',
    temperatureC: 14,
    apparentTempC: 13,
    humidityPct: 86,
    windSpeedKmh: 14,
    windDirectionDeg: 245,
    precipitationMm: 0.8,
    past3DaysPrecipMm: 5.4,
    cloudCoverPct: 92,
    isDay: true,
    weatherCode: 53,
  },
  rain: {
    condition: 'rain',
    label: 'Идёт дождь',
    icon: '🌧️',
    temperatureC: 15,
    apparentTempC: 14,
    humidityPct: 91,
    windSpeedKmh: 20,
    windDirectionDeg: 250,
    precipitationMm: 3.4,
    past3DaysPrecipMm: 12.6,
    cloudCoverPct: 96,
    isDay: true,
    weatherCode: 63,
  },
  storm: {
    condition: 'storm',
    label: 'Гроза и ливень',
    icon: '⛈️',
    temperatureC: 18,
    apparentTempC: 17,
    humidityPct: 94,
    windSpeedKmh: 34,
    windDirectionDeg: 270,
    precipitationMm: 7.2,
    past3DaysPrecipMm: 18.5,
    cloudCoverPct: 100,
    isDay: true,
    weatherCode: 95,
  },
  snow: {
    condition: 'snow',
    label: 'Идёт снег',
    icon: '❄️',
    temperatureC: -4,
    apparentTempC: -8,
    humidityPct: 84,
    windSpeedKmh: 16,
    windDirectionDeg: 35,
    precipitationMm: 1.6,
    past3DaysPrecipMm: 4.8,
    cloudCoverPct: 92,
    isDay: true,
    weatherCode: 73,
  },
};

export function mapWmoCodeToCondition(code: number): {
  condition: WeatherConditionId;
  label: string;
  icon: string;
} {
  if (code === 0) return { condition: 'clear', label: 'Ясно', icon: '☀️' };
  if (code === 1 || code === 2) return { condition: 'partly-cloudy', label: 'Переменная облачность', icon: '⛅' };
  if (code === 3) return { condition: 'cloudy', label: 'Пасмурно', icon: '☁️' };
  if (code === 45 || code === 48) return { condition: 'fog', label: 'Туман', icon: '🌫️' };
  if (code >= 51 && code <= 57) return { condition: 'drizzle', label: 'Морось', icon: '🌦️' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { condition: 'rain', label: 'Идёт дождь', icon: '🌧️' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'snow', label: 'Идёт снег', icon: '❄️' };
  }
  if (code >= 95) return { condition: 'storm', label: 'Гроза', icon: '⛈️' };
  return { condition: 'cloudy', label: 'Облачно', icon: '☁️' };
}

interface OpenMeteoResponse {
  current?: {
    time?: string;
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    precipitation?: number;
    rain?: number;
    snowfall?: number;
    weather_code?: number;
    cloud_cover?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    is_day?: number;
  };
  daily?: {
    precipitation_sum?: number[];
  };
}

const CACHE_TTL_MS = 5 * 60 * 1000;

/** Live Open-Meteo weather stream for Stanitsa Alexeyevskaya with simulation override for testing. */
@Injectable({ providedIn: 'root' })
export class GlobeVillageWeatherService {
  private readonly ngZone = inject(NgZone);
  private lastFetchAt = 0;
  private inflight: Promise<void> | null = null;
  private refreshTimerId: number | null = null;

  readonly liveWeather = signal<VillageWeatherSnapshot>({
    ...SIMULATED_PRESETS.cloudy,
    label: 'Загрузка погоды…',
    updatedAt: '',
    source: 'fallback',
  });
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly simulatedCondition = signal<WeatherConditionId | null>(null);

  readonly activeWeather = computed<VillageWeatherSnapshot>(() => {
    const sim = this.simulatedCondition();
    if (sim) {
      return {
        ...SIMULATED_PRESETS[sim],
        updatedAt: 'Тест-режим',
        source: 'simulated',
      };
    }
    return this.liveWeather();
  });

  readonly isLiveMode = computed(() => this.simulatedCondition() === null);
  readonly rainedRecently = computed(() => this.activeWeather().past3DaysPrecipMm >= 1.5);
  readonly thinIceRisk = computed(() => {
    const t = this.activeWeather().temperatureC;
    return t <= 1 && t >= -6;
  });

  setWeatherPreset(id: WeatherConditionId | 'live'): void {
    if (id === 'live') {
      this.simulatedCondition.set(null);
      void this.ensureFresh();
    } else {
      this.simulatedCondition.set(id);
    }
  }

  startPolling(): () => void {
    void this.ensureFresh();
    this.ngZone.runOutsideAngular(() => {
      if (this.refreshTimerId !== null) window.clearInterval(this.refreshTimerId);
      this.refreshTimerId = window.setInterval(() => {
        void this.refresh(true);
      }, CACHE_TTL_MS);
    });
    return () => {
      if (this.refreshTimerId !== null) {
        window.clearInterval(this.refreshTimerId);
        this.refreshTimerId = null;
      }
    };
  }

  async ensureFresh(): Promise<void> {
    if (Date.now() - this.lastFetchAt < CACHE_TTL_MS && this.liveWeather().source === 'live') {
      return;
    }
    await this.refresh(false);
  }

  async refresh(force = true): Promise<void> {
    if (this.inflight) return this.inflight;
    if (!force && Date.now() - this.lastFetchAt < CACHE_TTL_MS && this.liveWeather().source === 'live') {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${ALEX_VILLAGE_CENTER.lat}&longitude=${ALEX_VILLAGE_CENTER.lon}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,is_day` +
      `&daily=precipitation_sum&past_days=3&forecast_days=1&timezone=Europe%2FVolgograd`;

    const run = async (): Promise<void> => {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as OpenMeteoResponse;
        const c = json.current ?? {};
        const code = Number(c.weather_code ?? 3);
        let mapped = mapWmoCodeToCondition(code);
        // Refine precipitation detection directly from snowfall/rain fields
        if (Number(c.snowfall ?? 0) > 0.05) {
          mapped = { condition: 'snow', label: 'Идёт снег', icon: '❄️' };
        } else if (Number(c.rain ?? 0) > 0.1 && mapped.condition !== 'storm') {
          mapped = { condition: 'rain', label: 'Идёт дождь', icon: '🌧️' };
        }
        const dailyPrecip = json.daily?.precipitation_sum ?? [];
        const past3Days = Math.round(dailyPrecip.reduce((acc, v) => acc + (Number(v) || 0), 0) * 10) / 10;
        const timeStr = c.time ? c.time.slice(11, 16) : new Date().toTimeString().slice(0, 5);
        this.ngZone.run(() => {
          this.liveWeather.set({
            condition: mapped.condition,
            label: mapped.label,
            icon: mapped.icon,
            temperatureC: Math.round(Number(c.temperature_2m ?? 0) * 10) / 10,
            apparentTempC: Math.round(Number(c.apparent_temperature ?? c.temperature_2m ?? 0) * 10) / 10,
            humidityPct: Math.round(Number(c.relative_humidity_2m ?? 60)),
            windSpeedKmh: Math.round(Number(c.wind_speed_10m ?? 0)),
            windDirectionDeg: Math.round(Number(c.wind_direction_10m ?? 0)),
            precipitationMm: Math.round(Number(c.precipitation ?? 0) * 10) / 10,
            past3DaysPrecipMm: past3Days,
            cloudCoverPct: Math.round(Number(c.cloud_cover ?? 50)),
            isDay: c.is_day !== 0,
            weatherCode: code,
            updatedAt: timeStr,
            source: 'live',
          });
          this.lastFetchAt = Date.now();
          this.loading.set(false);
        });
      } catch {
        this.ngZone.run(() => {
          this.error.set('Нет связи с Open-Meteo — можно выбрать погоду вручную');
          this.loading.set(false);
        });
      } finally {
        this.inflight = null;
      }
    };
    this.inflight = run();
    return this.inflight;
  }
}
