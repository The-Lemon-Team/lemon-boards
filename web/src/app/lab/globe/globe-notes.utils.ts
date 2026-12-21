import { BoardNoteView, NOTE_ACCENT_TOKENS, NoteGeoLocation } from '@lemon/boards-sdk';
import { NOTE_STYLE_META } from '../../core/board-style.utils';

export type GlobeArcsMode = 'links' | 'route' | 'off';

export interface GlobePinItem {
  id: string;
  note: BoardNoteView | null;
  isDemo: boolean;
  lat: number;
  lon: number;
  placeLabel: string;
  country: string | null;
  title: string;
  snippet: string;
  emoji: string;
  color: string;
  accentBg: string;
  actorName: string;
  dateLabel: string;
  tags: readonly string[];
  linkedIds: readonly string[];
}

export interface GlobeArcPair {
  id: string;
  from: GlobePinItem;
  to: GlobePinItem;
  color: string;
  dashed: boolean;
}

export function noteTitleFallback(note: BoardNoteView): string {
  const explicit = note.title?.trim();
  if (explicit) return explicit;
  const firstLine = (note.content || '')
    .split('\n')
    .map((line) => line.replace(/^[#>*\-\s]+/, '').trim())
    .find(Boolean);
  if (firstLine) return firstLine.slice(0, 72);
  if (note.media.length > 0) return note.media[0].filename || 'Медиа-заметка';
  return note.actorName || 'Заметка';
}

export function noteToGlobePin(note: BoardNoteView): GlobePinItem | null {
  const geo: NoteGeoLocation | null | undefined = note.geo;
  if (!geo || !Number.isFinite(geo.lat) || !Number.isFinite(geo.lon)) return null;
  const accent = NOTE_ACCENT_TOKENS[note.accentColor] ?? NOTE_ACCENT_TOKENS.lavender;
  const styleMeta = NOTE_STYLE_META[note.style];
  const emoji = note.moodEmoji || note.statusEmoji || styleMeta?.icon || '📌';
  const linkedIds: string[] = [];
  if (note.replyToNoteId) linkedIds.push(note.replyToNoteId);
  for (const ref of note.crossRefs ?? []) {
    if (ref.targetNoteId && ref.targetNoteId !== note.id) linkedIds.push(ref.targetNoteId);
  }
  const dateLabel = note.dateKey ? `${note.dateKey}${note.time ? ` · ${note.time.slice(0, 5)}` : ''}` : '';
  return {
    id: note.id,
    note,
    isDemo: false,
    lat: geo.lat,
    lon: geo.lon,
    placeLabel: geo.label?.trim() || `${geo.lat.toFixed(1)}°, ${geo.lon.toFixed(1)}°`,
    country: geo.country?.trim() || null,
    title: noteTitleFallback(note),
    snippet: (note.content || '').replace(/\s+/g, ' ').trim().slice(0, 140),
    emoji,
    color: accent.dot,
    accentBg: accent.bg,
    actorName: note.actorName,
    dateLabel,
    tags: note.tags,
    linkedIds,
  };
}

/** Optional in-memory Lab demo pins so users can test the cartoon globe even before geo-tagging notes. */
export const LAB_DEMO_PINS: readonly GlobePinItem[] = [
  {
    id: 'demo-moscow',
    note: null,
    isDemo: true,
    lat: 55.7558,
    lon: 37.6173,
    placeLabel: 'Москва',
    country: 'Россия',
    title: 'Штаб LemonStack · старт Lab-глобуса',
    snippet: 'Демо-точка лаборатории. Нажмите «📍 Новая заметка» или привяжите реальную заметку слева, чтобы увидеть свои Notes на Земле!',
    emoji: '🍋',
    color: '#d97706',
    accentBg: '#fef9c3',
    actorName: 'Lemon Lab',
    dateLabel: 'Демо-слой',
    tags: ['lab', 'globe', 'демо'],
    linkedIds: ['demo-tokyo', 'demo-paris'],
  },
  {
    id: 'demo-tokyo',
    note: null,
    isDemo: true,
    lat: 35.6762,
    lon: 139.6503,
    placeLabel: 'Токио',
    country: 'Япония',
    title: 'Идея маршрута: весенний блокнот по Токио',
    snippet: 'Пример заметки с координатами — кликните по любому пину, и камера плавно перелетит к нему на 60 FPS.',
    emoji: '🌸',
    color: '#e11d48',
    accentBg: '#ffe4e6',
    actorName: 'Lemon Lab',
    dateLabel: 'Демо-слой',
    tags: ['путешествия', 'идея'],
    linkedIds: ['demo-sydney'],
  },
  {
    id: 'demo-paris',
    note: null,
    isDemo: true,
    lat: 48.8566,
    lon: 2.3522,
    placeLabel: 'Париж',
    country: 'Франция',
    title: 'Скетчбук и фото-заметки на карте',
    snippet: 'Заметки с cross-links или ответами автоматически соединяются анимированными дугами над поверхностью планеты.',
    emoji: '🥐',
    color: '#7c3aed',
    accentBg: '#f3e8ff',
    actorName: 'Lemon Lab',
    dateLabel: 'Демо-слой',
    tags: ['арт', 'фото'],
    linkedIds: ['demo-sf'],
  },
  {
    id: 'demo-sf',
    note: null,
    isDemo: true,
    lat: 37.7749,
    lon: -122.4194,
    placeLabel: 'Сан-Франциско',
    country: 'США',
    title: 'Эксперименты с 3D-холстом и визуализацией',
    snippet: 'Переключайте стили вверху: «Мультяшная», «Пастель» и «Ночная», а также облака и маршрут по времени.',
    emoji: '🌉',
    color: '#0284c7',
    accentBg: '#e0f2fe',
    actorName: 'Lemon Lab',
    dateLabel: 'Демо-слой',
    tags: ['lab', 'визуализация'],
    linkedIds: ['demo-rio'],
  },
  {
    id: 'demo-rio',
    note: null,
    isDemo: true,
    lat: -22.9068,
    lon: -43.1729,
    placeLabel: 'Рио-де-Жанейро',
    country: 'Бразилия',
    title: 'Музыкальный плейлист и заметки у океана',
    snippet: 'Любая заметка Lemon Boards может получить координаты в редакторе или прямым кликом на глобус.',
    emoji: '🎧',
    color: '#059669',
    accentBg: '#d1fae5',
    actorName: 'Lemon Lab',
    dateLabel: 'Демо-слой',
    tags: ['музыка'],
    linkedIds: ['demo-moscow'],
  },
  {
    id: 'demo-sydney',
    note: null,
    isDemo: true,
    lat: -33.8688,
    lon: 151.2093,
    placeLabel: 'Сидней',
    country: 'Австралия',
    title: 'Южное полушарие · тест вращения',
    snippet: 'Потяните Землю мышью или тачем, покрутите колесо для зума — весь цикл рендера идёт вне NgZone.',
    emoji: '🦘',
    color: '#ea580c',
    accentBg: '#ffedd5',
    actorName: 'Lemon Lab',
    dateLabel: 'Демо-слой',
    tags: ['тест'],
    linkedIds: [],
  },
];

export function buildGlobeArcs(pins: readonly GlobePinItem[], mode: GlobeArcsMode): GlobeArcPair[] {
  if (mode === 'off' || pins.length < 2) return [];
  if (mode === 'route') {
    const ordered = [...pins].sort((a, b) => {
      const da = a.note?.occurredAt || a.note?.createdAt || a.id;
      const db = b.note?.occurredAt || b.note?.createdAt || b.id;
      return da.localeCompare(db);
    });
    const arcs: GlobeArcPair[] = [];
    for (let i = 0; i < ordered.length - 1; i++) {
      arcs.push({
        id: `route:${ordered[i].id}->${ordered[i + 1].id}`,
        from: ordered[i],
        to: ordered[i + 1],
        color: ordered[i].color,
        dashed: true,
      });
    }
    return arcs;
  }

  const byId = new Map(pins.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const arcs: GlobeArcPair[] = [];
  for (const pin of pins) {
    for (const targetId of pin.linkedIds) {
      const target = byId.get(targetId);
      if (!target || target.id === pin.id) continue;
      const key = pin.id < target.id ? `${pin.id}_${target.id}` : `${target.id}_${pin.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      arcs.push({ id: key, from: pin, to: target, color: pin.color, dashed: false });
    }
  }
  return arcs;
}
