import { NoteGeoLocation } from '@lemon/boards-sdk';

export interface GlobeCityPreset extends NoteGeoLocation {
  id: string;
  label: string;
  country: string;
  emoji: string;
}

/** Curated world locations for fast note geo-tagging in Lab Globe mode. */
export const GLOBE_CITY_PRESETS: readonly GlobeCityPreset[] = [
  { id: 'moscow', label: 'Москва', country: 'Россия', lat: 55.7558, lon: 37.6173, emoji: '🏰' },
  { id: 'spb', label: 'Санкт-Петербург', country: 'Россия', lat: 59.9343, lon: 30.3351, emoji: '⚓' },
  { id: 'tokyo', label: 'Токио', country: 'Япония', lat: 35.6762, lon: 139.6503, emoji: '🗼' },
  { id: 'paris', label: 'Париж', country: 'Франция', lat: 48.8566, lon: 2.3522, emoji: '🥐' },
  { id: 'london', label: 'Лондон', country: 'Великобритания', lat: 51.5074, lon: -0.1278, emoji: '🎡' },
  { id: 'sf', label: 'Сан-Франциско', country: 'США', lat: 37.7749, lon: -122.4194, emoji: '🌉' },
  { id: 'ny', label: 'Нью-Йорк', country: 'США', lat: 40.7128, lon: -74.006, emoji: '🗽' },
  { id: 'times-square', label: 'Таймс-сквер', country: 'США', lat: 40.7577, lon: -73.9857, emoji: '🪩' },
  { id: 'seoul', label: 'Сеул', country: 'Южная Корея', lat: 37.5665, lon: 126.978, emoji: '🌸' },
  { id: 'dubai', label: 'Дубай', country: 'ОАЭ', lat: 25.2048, lon: 55.2708, emoji: '🌴' },
  { id: 'sydney', label: 'Сидней', country: 'Австралия', lat: -33.8688, lon: 151.2093, emoji: '🦘' },
  { id: 'rio', label: 'Рио-де-Жанейро', country: 'Бразилия', lat: -22.9068, lon: -43.1729, emoji: '🦜' },
  { id: 'reykjavik', label: 'Рейкьявик', country: 'Исландия', lat: 64.1466, lon: -21.9426, emoji: '🧊' },
];

export function formatGeoCoords(geo: NoteGeoLocation): string {
  const latDir = geo.lat >= 0 ? 'N' : 'S';
  const lonDir = geo.lon >= 0 ? 'E' : 'W';
  return `${Math.abs(geo.lat).toFixed(2)}°${latDir}, ${Math.abs(geo.lon).toFixed(2)}°${lonDir}`;
}
