import {
  ACCENT_COLORS,
  AccentColor,
  BOARD_STYLE_PRESETS,
  BoardActor,
  BoardStyleConfig,
  BoardThemePreset,
  NoteStyle,
  NOTE_ACCENT_TOKENS,
  NOTE_STYLES,
  resolveThemeVariant,
} from '@lemon/boards-sdk';
import type { CloudSelectOption } from '@lemon/universe-ui';

export const PRESET_META: Array<{
  id: BoardThemePreset;
  label: string;
  hint: string;
  dark: boolean;
}> = [
  { id: 'pastel-day', label: 'Pastel Day', hint: 'Крем · небо · город', dark: false },
  { id: 'mint-garden', label: 'Mint Garden', hint: 'Свежая мята и сад', dark: false },
  { id: 'lavender-dusk', label: 'Lavender Dusk', hint: 'Сумерки и облака', dark: false },
  { id: 'sunset-peach', label: 'Sunset Peach', hint: 'Тёплый закат у моря', dark: false },
  { id: 'midnight-ink', label: 'Midnight Ink', hint: 'Полночь и орбита', dark: true },
  { id: 'cyberpunk-neon', label: 'Cyberpunk 2088', hint: 'Неоновый мегаполис', dark: true },
  { id: 'deep-cosmos', label: 'Живой космос', hint: 'Туманность, планеты и НЛО', dark: true },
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

export interface BoardPosterOption {
  id: string;
  label: string;
  url: string;
  preset?: BoardThemePreset;
}

export const DEFAULT_BOARD_POSTERS: readonly BoardPosterOption[] = [
  { id: 'pastel-dawn', label: 'Рассвет', url: '/posters/pastel-dawn.svg', preset: 'pastel-day' },
  { id: 'mint-botanical', label: 'Ботаника', url: '/posters/mint-botanical.svg', preset: 'mint-garden' },
  { id: 'lavender-dreams', label: 'Сумерки', url: '/posters/lavender-dreams.svg', preset: 'lavender-dusk' },
  { id: 'peach-sunset', label: 'Закат', url: '/posters/peach-sunset.svg', preset: 'sunset-peach' },
  { id: 'midnight-cosmos', label: 'Космос', url: '/posters/midnight-cosmos.svg', preset: 'midnight-ink' },
  { id: 'cyberpunk-neon', label: 'Киберпанк', url: '/posters/cyberpunk-neon.svg', preset: 'cyberpunk-neon' },
  { id: 'deep-cosmos', label: 'Живой космос · НЛО', url: '/posters/deep-cosmos.svg', preset: 'deep-cosmos' },
  { id: 'lemon-studio', label: 'Студия', url: '/posters/lemon-studio.svg' },
];

const POSTER_BY_PRESET: Record<BoardThemePreset, string> = {
  'pastel-day': '/posters/pastel-dawn.svg',
  'mint-garden': '/posters/mint-botanical.svg',
  'lavender-dusk': '/posters/lavender-dreams.svg',
  'sunset-peach': '/posters/peach-sunset.svg',
  'midnight-ink': '/posters/midnight-cosmos.svg',
  'cyberpunk-neon': '/posters/cyberpunk-neon.svg',
  'deep-cosmos': '/posters/deep-cosmos.svg',
};

export function defaultPosterForPreset(preset: BoardThemePreset): string {
  return POSTER_BY_PRESET[preset] ?? '/posters/pastel-dawn.svg';
}

export function resolveBoardPosterUrl(style: Pick<BoardStyleConfig, 'preset' | 'posterUrl'>): string {
  return style.posterUrl?.trim() || defaultPosterForPreset(style.preset);
}

export async function downloadBoardPoster(url: string, filenameBase = 'board-poster'): Promise<void> {
  const cleanName = (filenameBase || 'board-poster')
    .toLowerCase()
    .replace(/[^a-zа-яё0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '') || 'board-poster';
  const extMatch = url.split('?')[0].match(/\.(svg|png|jpe?g|webp|gif)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'png';
  const downloadName = `${cleanName}-poster.${ext}`;

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error('HTTP error');
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = downloadName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  } catch {
    const link = document.createElement('a');
    link.href = url;
    link.download = downloadName;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
}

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

export function presetPeek(preset: BoardThemePreset, isDark?: boolean): string {
  const base = BOARD_STYLE_PRESETS[preset];
  const style = typeof isDark === 'boolean' ? resolveThemeVariant(base, isDark) : base;
  return boardPreviewGradient(style);
}

export function initials(name: string | null | undefined, fallback = '·'): string {
  const clean = (name || '').trim();
  if (!clean) return fallback;
  const wordParts = clean
    .split(/\s+/)
    .map((part) => part.replace(/^[^\p{L}\p{N}]+/u, ''))
    .filter(Boolean);
  if (wordParts.length === 0) {
    return Array.from(clean).slice(0, 2).join('') || fallback;
  }
  if (wordParts.length === 1) {
    return Array.from(wordParts[0]).slice(0, 2).join('').toUpperCase();
  }
  const first = Array.from(wordParts[0])[0] ?? '';
  const second = Array.from(wordParts[1])[0] ?? '';
  return `${first}${second}`.toUpperCase();
}

const SHORT_DATE_FMT = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const EVENT_DATE_FMT = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return 'только что';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} мин назад`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} ч назад`;
  if (diff < 172_800_000) return 'вчера';
  return SHORT_DATE_FMT.format(date);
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
  return EVENT_DATE_FMT.format(date);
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

/** Russian pluralization helper: pluralizeRu(2, 'карточка', 'карточки', 'карточек') -> '2 карточки'. */
export function pluralizeRu(count: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.trunc(count));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${count} ${many}`;
  if (mod10 === 1) return `${count} ${one}`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} ${few}`;
  return `${count} ${many}`;
}

/** Extract an image URL from an actorAvatar snapshot value when it holds a real URL/path rather than an icon slug. */
export function resolveActorImageUrl(avatar: string | null | undefined): string | null {
  const value = (avatar || '').trim();
  if (!value) return null;
  if (value.startsWith('/') || value.startsWith('http://') || value.startsWith('https://') || value.startsWith('data:')) {
    return value;
  }
  return null;
}

function normalizeHeadingText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[*_`~]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Strip a leading Markdown heading line when it duplicates the card's explicit title. */
export function stripDuplicateLeadingHeading(
  content: string | null | undefined,
  title: string | null | undefined,
): string {
  const rawContent = content || '';
  const rawTitle = (title || '').trim();
  if (!rawContent || !rawTitle) return rawContent;

  const lines = rawContent.split(/\r?\n/);
  const firstIdx = lines.findIndex((line) => line.trim().length > 0);
  if (firstIdx < 0) return rawContent;

  const headingMatch = lines[firstIdx].trim().match(/^#{1,3}\s+(.+?)\s*#*$/);
  if (!headingMatch) return rawContent;

  const normTitle = normalizeHeadingText(rawTitle);
  const normHeading = normalizeHeadingText(headingMatch[1]);
  if (!normTitle || normHeading !== normTitle) return rawContent;

  return lines
    .slice(firstIdx + 1)
    .join('\n')
    .replace(/^\s+/, '');
}

/** Shared helper mapping BoardActor[] into @lemon/universe-ui CloudSelectOption<string>[]. */
export function toActorSelectOptions(
  actors: readonly BoardActor[],
  emptyOption?: { value: string; label: string; emoji?: string },
): CloudSelectOption<string>[] {
  const mapped: CloudSelectOption<string>[] = actors.map((actor) => ({
    value: actor.id,
    label: actor.name,
    subtitle: actor.title || undefined,
    avatarIcon: actor.avatarIcon || 'alexey',
    imageUrl: actor.avatarImageUrl ?? null,
  }));
  if (emptyOption) {
    mapped.unshift({
      value: emptyOption.value,
      label: emptyOption.label,
      emoji: emptyOption.emoji ?? '✨',
    });
  }
  return mapped;
}

/** Strip inline markdown symbols when rendering plain-text previews in lists and modals. */
export function stripMarkdownPreview(raw: string | null | undefined): string {
  return (raw || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_~#>]+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
