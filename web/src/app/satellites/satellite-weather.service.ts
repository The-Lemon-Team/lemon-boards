import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  BoardSatellite,
  LiveWeatherSnapshot,
  WEATHER_CONDITION_PRESETS,
  WeatherConditionKind,
} from '@lemon/boards-sdk';

interface CachedWeather {
  snapshot: LiveWeatherSnapshot;
  fetchedAtMs: number;
}

const CLIENT_TTL_MS = 5 * 60 * 1000;

export interface ResolvedWeatherView {
  condition: WeatherConditionKind;
  label: string;
  icon: string;
  temperatureC: number;
  apparentTempC: number | null;
  windKmh: number | null;
  humidityPct: number | null;
  isDay: boolean;
  locationName: string;
  source: 'open-meteo' | 'manual' | 'fallback';
  loading: boolean;
}

/**
 * Fetches and caches live weather snapshots from `/api/satellites/weather`
 * and resolves the effective visual signal (live vs manual preview override).
 */
@Injectable({ providedIn: 'root' })
export class SatelliteWeatherService {
  private readonly http = inject(HttpClient);
  private readonly inflight = new Map<string, Promise<LiveWeatherSnapshot>>();

  readonly snapshots = signal<Record<string, CachedWeather>>({});
  readonly loadingLocations = signal<Record<string, boolean>>({});

  normalizeLocationKey(raw?: string | null): string {
    return (raw || '').trim().toLowerCase() || 'москва';
  }

  ensureWeather(location?: string | null, force = false): Promise<LiveWeatherSnapshot> {
    const clean = (location || '').trim() || 'Москва';
    const key = this.normalizeLocationKey(clean);
    const existing = this.snapshots()[key];
    if (!force && existing && Date.now() - existing.fetchedAtMs < CLIENT_TTL_MS) {
      return Promise.resolve(existing.snapshot);
    }
    const active = this.inflight.get(key);
    if (!force && active) return active;

    this.loadingLocations.update((map) => ({ ...map, [key]: true }));
    let params = new HttpParams().set('location', clean);
    if (force) params = params.set('refresh', '1');

    const req = firstValueFrom(
      this.http.get<LiveWeatherSnapshot>('/api/satellites/weather', { params }),
    )
      .then((snapshot) => {
        this.snapshots.update((map) => ({
          ...map,
          [key]: { snapshot, fetchedAtMs: Date.now() },
        }));
        return snapshot;
      })
      .catch(() => {
        const fallback: LiveWeatherSnapshot = {
          condition: 'PARTLY_CLOUDY',
          wmoCode: 2,
          label: 'Переменная облачность',
          icon: '⛅',
          temperatureC: 18,
          apparentTempC: 17,
          windKmh: 8,
          humidityPct: 55,
          isDay: true,
          locationName: clean,
          country: null,
          source: 'fallback',
          fetchedAt: new Date().toISOString(),
        };
        this.snapshots.update((map) => ({
          ...map,
          [key]: { snapshot: fallback, fetchedAtMs: Date.now() },
        }));
        return fallback;
      })
      .finally(() => {
        this.inflight.delete(key);
        this.loadingLocations.update((map) => {
          const next = { ...map };
          delete next[key];
          return next;
        });
      });

    this.inflight.set(key, req);
    return req;
  }

  resolveForSatellite(sat: BoardSatellite, isDark = false): ResolvedWeatherView {
    const cfg = sat.weather;
    const location = cfg?.location?.trim() || 'Москва';
    const key = this.normalizeLocationKey(location);
    const loading = Boolean(this.loadingLocations()[key]);

    if (cfg?.mode === 'manual' && cfg.manualCondition) {
      const preset =
        WEATHER_CONDITION_PRESETS.find((p) => p.kind === cfg.manualCondition) ??
        WEATHER_CONDITION_PRESETS[0];
      const isDay = !isDark;
      return {
        condition: preset.kind,
        label: preset.label,
        icon: isDay ? preset.icon : preset.nightIcon,
        temperatureC: cfg.manualTempC ?? preset.defaultTempC,
        apparentTempC: null,
        windKmh: null,
        humidityPct: null,
        isDay,
        locationName: location,
        source: 'manual',
        loading: false,
      };
    }

    const cached = this.snapshots()[key]?.snapshot;
    if (cached) {
      return {
        condition: cached.condition,
        label: cached.label,
        icon: cached.icon,
        temperatureC: cached.temperatureC,
        apparentTempC: cached.apparentTempC,
        windKmh: cached.windKmh,
        humidityPct: cached.humidityPct,
        isDay: cached.isDay,
        locationName: cached.locationName || location,
        source: cached.source,
        loading,
      };
    }

    return {
      condition: 'PARTLY_CLOUDY',
      label: loading ? 'Обновляем погоду…' : 'Переменная облачность',
      icon: isDark ? '☁️' : '⛅',
      temperatureC: 18,
      apparentTempC: null,
      windKmh: null,
      humidityPct: null,
      isDay: !isDark,
      locationName: location,
      source: 'fallback',
      loading,
    };
  }
}
