import { BoardNoteView, NoteGeoLocation } from '@lemon/boards-sdk';
import { inferGlobeTopic } from './globe-topic-icons';

export type GlobeArcsMode = 'links' | 'route' | 'off';

export interface GlobePinItem {
  id: string;
  note: BoardNoteView;
  lat: number;
  lon: number;
  placeLabel: string;
  country: string | null;
  title: string;
  snippet: string;
  emoji: string;
  category: string;
  color: string;
  accentBg: string;
  imageUrl?: string | null;
  pinIconUrl?: string | null;
  occurredMs?: number | null;
  actorName: string;
  dateKey: string | null;
  sortKey: string;
  shortDateLabel: string;
  monthIndex: number | null; // 0..11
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
  /** Optional opacity weight (0.2..1) for chronological trailing arcs. */
  weight?: number;
}

export interface ChronicleMonthBucket {
  index: number;
  shortLabel: string;
  count: number;
  firstPinIndex: number;
}

const RU_MONTHS_SHORT = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'] as const;

export function formatShortDateRu(dateKey?: string | null): { label: string; monthIndex: number | null } {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return { label: '', monthIndex: null };
  }
  const monthIdx = Number(dateKey.slice(5, 7)) - 1;
  const day = Number(dateKey.slice(8, 10));
  if (monthIdx < 0 || monthIdx > 11 || !Number.isFinite(day)) {
    return { label: dateKey, monthIndex: null };
  }
  return { label: `${day} ${RU_MONTHS_SHORT[monthIdx].toLowerCase()}`, monthIndex: monthIdx };
}

export function noteTitleFallback(note: BoardNoteView): string {
  const explicit = note.title?.trim();
  if (explicit) return explicit;
  const firstLine = (note.content || '')
    .split('\n')
    .map((line) => line.replace(/^[#>*\-\s•]+/, '').trim())
    .find(Boolean);
  if (firstLine) return firstLine.slice(0, 86);
  if (note.media.length > 0) return note.media[0].filename || 'Медиа-заметка';
  return note.actorName || 'Заметка';
}

export function noteToGlobePin(note: BoardNoteView): GlobePinItem | null {
  const geo: NoteGeoLocation | null | undefined = note.geo;
  if (!geo || !Number.isFinite(geo.lat) || !Number.isFinite(geo.lon)) return null;
  const topic = inferGlobeTopic(note);
  const firstImage = note.media?.find((item) => item.kind === 'IMAGE');
  const imageUrl = firstImage ? firstImage.thumbnailUrl || firstImage.url : null;
  const linkedIds: string[] = [];
  if (note.replyToNoteId) linkedIds.push(note.replyToNoteId);
  for (const ref of note.crossRefs ?? []) {
    if (ref.targetNoteId && ref.targetNoteId !== note.id) linkedIds.push(ref.targetNoteId);
  }
  const dateKey = note.dateKey?.trim() || null;
  const timePart = note.time ? note.time.slice(0, 5) : '00:00';
  const rawTime = note.occurredAt || (dateKey ? `${dateKey}T${timePart}:00Z` : '');
  const parsedMs = rawTime ? Date.parse(rawTime) : NaN;
  const occurredMs = Number.isFinite(parsedMs) ? parsedMs : null;
  const dateLabel = dateKey ? `${dateKey}${note.time ? ` · ${timePart}` : ''}` : '';
  const { label: shortDateLabel, monthIndex } = formatShortDateRu(dateKey);
  const sortKey = dateKey ? `${dateKey}T${timePart}` : (note.occurredAt || note.createdAt || note.id);

  // Strip the first headline line from snippet when it duplicates title
  const rawLines = (note.content || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const title = noteTitleFallback(note);
  const bodyText =
    rawLines.length > 1 && rawLines[0].includes(title.slice(0, 24))
      ? rawLines.slice(1).join(' ')
      : rawLines.join(' ');

  return {
    id: note.id,
    note,
    lat: geo.lat,
    lon: geo.lon,
    placeLabel: geo.label?.trim() || `${geo.lat.toFixed(1)}°, ${geo.lon.toFixed(1)}°`,
    country: geo.country?.trim() || null,
    title,
    snippet: bodyText.replace(/\s+/g, ' ').trim().slice(0, 220),
    emoji: topic.icon,
    category: topic.category,
    color: topic.color,
    accentBg: topic.accentBg,
    imageUrl,
    pinIconUrl: imageUrl,
    occurredMs,
    actorName: note.actorName,
    dateKey,
    sortKey,
    shortDateLabel,
    monthIndex,
    dateLabel,
    tags: note.tags,
    linkedIds,
  };
}

export function sortPinsChronologically(pins: readonly GlobePinItem[]): GlobePinItem[] {
  return [...pins].sort((a, b) => a.sortKey.localeCompare(b.sortKey) || a.id.localeCompare(b.id));
}

export function buildChronicleMonths(chronologicalPins: readonly GlobePinItem[]): ChronicleMonthBucket[] {
  const buckets: ChronicleMonthBucket[] = RU_MONTHS_SHORT.map((shortLabel, index) => ({
    index,
    shortLabel,
    count: 0,
    firstPinIndex: -1,
  }));
  for (let i = 0; i < chronologicalPins.length; i++) {
    const m = chronologicalPins[i].monthIndex;
    if (m === null || m < 0 || m > 11) continue;
    buckets[m].count++;
    if (buckets[m].firstPinIndex === -1) buckets[m].firstPinIndex = i;
  }
  return buckets;
}

export function buildGlobeArcs(
  pins: readonly GlobePinItem[],
  mode: GlobeArcsMode,
  activePinId: string | null = null,
): GlobeArcPair[] {
  if (mode === 'off' || pins.length < 2) return [];
  if (mode === 'route') {
    const ordered = sortPinsChronologically(pins);
    // Keep dense chronicles crisp: show a comet-like trailing window around the active event
    let startIdx = 0;
    let endIdx = ordered.length - 1;
    if (ordered.length > 18) {
      const focusIdx = activePinId ? ordered.findIndex((p) => p.id === activePinId) : ordered.length - 1;
      const anchor = focusIdx >= 0 ? focusIdx : ordered.length - 1;
      startIdx = Math.max(0, anchor - 10);
      endIdx = Math.min(ordered.length - 1, anchor);
    }
    const span = Math.max(1, endIdx - startIdx);
    const arcs: GlobeArcPair[] = [];
    for (let i = startIdx; i < endIdx; i++) {
      const progress = (i - startIdx + 1) / span;
      arcs.push({
        id: `route:${ordered[i].id}->${ordered[i + 1].id}`,
        from: ordered[i],
        to: ordered[i + 1],
        color: ordered[i + 1].color,
        dashed: true,
        weight: 0.25 + progress * 0.75,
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
      arcs.push({ id: key, from: pin, to: target, color: pin.color, dashed: false, weight: 1 });
    }
  }
  return arcs;
}
