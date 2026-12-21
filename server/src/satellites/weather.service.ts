import { Injectable, Logger } from '@nestjs/common';
import { LiveWeatherSnapshot, mapWmoCodeToWeather } from '@lemon/boards-sdk';

interface GeoCoords {
  latitude: number;
  longitude: number;
  name: string;
  country: string | null;
}

interface CacheEntry {
  snapshot: LiveWeatherSnapshot;
  expiresAt: number;
}

const KNOWN_CITIES: Record<string, GeoCoords> = {
  'москва': { latitude: 55.7558, longitude: 37.6173, name: 'Москва', country: 'Россия' },
  'moscow': { latitude: 55.7558, longitude: 37.6173, name: 'Москва', country: 'Россия' },
  'санкт-петербург': { latitude: 59.9343, longitude: 30.3351, name: 'Санкт-Петербург', country: 'Россия' },
  'спб': { latitude: 59.9343, longitude: 30.3351, name: 'Санкт-Петербург', country: 'Россия' },
  'saint petersburg': { latitude: 59.9343, longitude: 30.3351, name: 'Санкт-Петербург', country: 'Россия' },
  'казань': { latitude: 55.7963, longitude: 49.1088, name: 'Казань', country: 'Россия' },
  'сочи': { latitude: 43.5855, longitude: 39.7231, name: 'Сочи', country: 'Россия' },
  'новосибирск': { latitude: 55.0084, longitude: 82.9357, name: 'Новосибирск', country: 'Россия' },
  'екатеринбург': { latitude: 56.8389, longitude: 60.6057, name: 'Екатеринбург', country: 'Россия' },
  'токио': { latitude: 35.6762, longitude: 139.6503, name: 'Токио', country: 'Япония' },
  'tokyo': { latitude: 35.6762, longitude: 139.6503, name: 'Токио', country: 'Япония' },
  'лондон': { latitude: 51.5072, longitude: -0.1276, name: 'Лондон', country: 'Великобритания' },
  'london': { latitude: 51.5072, longitude: -0.1276, name: 'Лондон', country: 'Великобритания' },
};

const WEATHER_TTL_MS = 10 * 60 * 1000;
const FALLBACK_TTL_MS = 60 * 1000;
const REQUEST_TIMEOUT_MS = 4500;

/**
 * Lightweight, cached Open-Meteo weather proxy for the Weather Satellite.
 * Never throws on upstream outage — degrades gracefully to an offline fallback snapshot.
 */
@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name);
  private readonly cache = new Map<string, CacheEntry>();
  private readonly geoCache = new Map<string, GeoCoords>();

  async getCurrentWeather(rawLocation?: string | null, forceRefresh = false): Promise<LiveWeatherSnapshot> {
    const clean = (rawLocation || '').trim().slice(0, 80) || 'Москва';
    const key = clean.toLowerCase();
    const now = Date.now();
    const cached = this.cache.get(key);
    if (!forceRefresh && cached && cached.expiresAt > now) {
      return cached.snapshot;
    }

    try {
      const coords = await this.resolveCoords(clean, key);
      if (!coords) {
        return this.storeFallback(key, clean, now);
      }

      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude}&longitude=${coords.longitude}` +
        `&current=temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m&timezone=auto`;
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        this.logger.warn(`Open-Meteo forecast HTTP ${res.status} for "${clean}"`);
        return this.storeFallback(key, coords.name, now);
      }
      const data = (await res.json()) as {
        current?: {
          temperature_2m?: number;
          apparent_temperature?: number;
          relative_humidity_2m?: number;
          is_day?: number;
          weather_code?: number;
          wind_speed_10m?: number;
        };
      };
      const cur = data.current;
      if (!cur || typeof cur.temperature_2m !== 'number') {
        return this.storeFallback(key, coords.name, now);
      }

      const isDay = cur.is_day !== 0;
      const wmoCode = Math.round(Number(cur.weather_code ?? 0));
      const mapped = mapWmoCodeToWeather(wmoCode, isDay);
      const snapshot: LiveWeatherSnapshot = {
        condition: mapped.condition,
        wmoCode,
        label: mapped.label,
        icon: mapped.icon,
        temperatureC: Math.round(cur.temperature_2m),
        apparentTempC: typeof cur.apparent_temperature === 'number' ? Math.round(cur.apparent_temperature) : null,
        windKmh: typeof cur.wind_speed_10m === 'number' ? Math.round(cur.wind_speed_10m) : null,
        humidityPct: typeof cur.relative_humidity_2m === 'number' ? Math.round(cur.relative_humidity_2m) : null,
        isDay,
        locationName: coords.name,
        country: coords.country,
        source: 'open-meteo',
        fetchedAt: new Date().toISOString(),
      };
      this.cache.set(key, { snapshot, expiresAt: now + WEATHER_TTL_MS });
      return snapshot;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Open-Meteo lookup failed for "${clean}": ${msg}`);
      return this.storeFallback(key, clean, now);
    }
  }

  private async resolveCoords(location: string, key: string): Promise<GeoCoords | null> {
    if (KNOWN_CITIES[key]) return KNOWN_CITIES[key];
    const cached = this.geoCache.get(key);
    if (cached) return cached;

    const url =
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1&language=ru&format=json`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      results?: Array<{ latitude: number; longitude: number; name?: string; country?: string }>;
    };
    const hit = payload.results?.[0];
    if (!hit || !Number.isFinite(hit.latitude) || !Number.isFinite(hit.longitude)) return null;
    const coords: GeoCoords = {
      latitude: hit.latitude,
      longitude: hit.longitude,
      name: hit.name?.trim() || location,
      country: hit.country?.trim() || null,
    };
    this.geoCache.set(key, coords);
    return coords;
  }

  private storeFallback(key: string, locationName: string, now: number): LiveWeatherSnapshot {
    const existing = this.cache.get(key);
    if (existing && existing.snapshot.source === 'open-meteo') {
      return existing.snapshot;
    }
    const hour = new Date().getHours();
    const isDay = hour >= 7 && hour < 20;
    const snapshot: LiveWeatherSnapshot = {
      condition: 'PARTLY_CLOUDY',
      wmoCode: 2,
      label: isDay ? 'Переменная облачность' : 'Облачная ночь',
      icon: isDay ? '⛅' : '☁️',
      temperatureC: 18,
      apparentTempC: 17,
      windKmh: 9,
      humidityPct: 58,
      isDay,
      locationName,
      country: null,
      source: 'fallback',
      fetchedAt: new Date().toISOString(),
    };
    this.cache.set(key, { snapshot, expiresAt: now + FALLBACK_TTL_MS });
    return snapshot;
  }
}
