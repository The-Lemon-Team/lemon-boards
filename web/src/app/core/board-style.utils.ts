import {
  ACCENT_COLORS,
  AccentColor,
  BOARD_STYLE_PRESETS,
  BoardStyleConfig,
  BoardThemePreset,
  NoteStyle,
  NOTE_ACCENT_TOKENS,
  NOTE_STYLES,
} from '@lemon/boards-sdk';

export const PRESET_META: Array<{
  id: BoardThemePreset;
  label: string;
  hint: string;
  dark: boolean;
}> = [
  { id: 'pastel-day', label: 'Pastel Day', hint: 'Крем · небо · лаванда', dark: false },
  { id: 'mint-garden', label: 'Mint Garden', hint: 'Свежая мята и точка', dark: false },
  { id: 'lavender-dusk', label: 'Lavender Dusk', hint: 'Сумерки и волны', dark: false },
  { id: 'sunset-peach', label: 'Sunset Peach', hint: 'Тёплый персик', dark: false },
  { id: 'midnight-ink', label: 'Midnight Ink', hint: 'Тёмная ночь и звёзды', dark: true },
];

export const NOTE_STYLE_META: Record<NoteStyle, { label: string; icon: string; hint: string }> = {
  MESSAGE: { label: 'Сообщение', icon: '💬', hint: 'Карточка с автором и ссылкой' },
  CLUSTER: { label: 'Облако', icon: '☁️', hint: 'Облако тегов и идей' },
  STICKY: { label: 'Стикер', icon: '🗒️', hint: 'Компактная быстрая заметка' },
  PHOTO: { label: 'Фото', icon: '🖼️', hint: 'Изображение с подписью' },
  AUDIO: { label: 'Аудио', icon: '🎧', hint: 'Музыка и подкасты' },
  VIDEO: { label: 'Видео', icon: '🎬', hint: 'Видео с плеером' },
  TODO: { label: 'Задачи', icon: '✅', hint: 'Чек-лист с прогрессом' },
  IDEA: { label: 'Идея', icon: '💡', hint: 'Лампочка для быстрой идеи' },
  CALENDAR: { label: 'Событие', icon: '📅', hint: 'Календарное событие с датой' },
};

export const ALL_NOTE_STYLES = NOTE_STYLES;
export const ALL_ACCENTS = ACCENT_COLORS;

export function accentTokens(color: AccentColor) {
  return NOTE_ACCENT_TOKENS[color];
}

export function boardStyleVars(style: BoardStyleConfig): Record<string, string> {
  return {
    '--board-from': style.gradient[0],
    '--board-mid': style.gradient[1],
    '--board-to': style.gradient[2],
    '--board-accent': style.accent,
    '--board-card': style.cardTint,
    '--board-card-opacity': String(style.cardOpacity),
    '--board-ink': style.isDark ? '#EDE9FE' : '#1D1A24',
    '--board-ink-muted': style.isDark ? 'rgba(237, 233, 254, 0.66)' : 'rgba(29, 26, 36, 0.62)',
    '--board-line': style.isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.09)',
    '--board-pin': style.accent,
  };
}

export function boardPreviewGradient(style: BoardStyleConfig): string {
  return `linear-gradient(105deg, ${style.gradient[0]}, ${style.gradient[1]} 52%, ${style.gradient[2]})`;
}

export function presetPeek(preset: BoardThemePreset): string {
  const style = BOARD_STYLE_PRESETS[preset];
  return boardPreviewGradient(style);
}

export function initials(name: string | null | undefined, fallback = '·'): string {
  const clean = (name || '').trim();
  if (!clean) return fallback;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return 'только что';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} мин назад`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} ч назад`;
  if (diff < 172_800_000) return 'вчера';
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

export function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function formatSeconds(value: number | null | undefined): string {
  const total = Math.max(0, Math.floor(Number(value) || 0));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/** Human-readable calendar event date for CALENDAR notes. */
export function formatEventDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** ISO → value for <input type="datetime-local"> in the local timezone. */
export function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Default event time for the Calendar macro: next full hour. */
export function defaultEventAt(): string {
  const date = new Date();
  date.setMinutes(0, 0, 0);
  date.setHours(date.getHours() + 1);
  return date.toISOString();
}
