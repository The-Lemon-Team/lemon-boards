import { BoardNoteView, NoteGeoLocation } from '@lemon/boards-sdk';
import { GlobusPin, GlobusUnplacedItem, formatGeoCoords } from '@lemon/globus-contracts';
import { findCountryAt, formatShortDateRu, parseOccurredMs } from '@lemon/globus-core';
import { inferGlobeTopic } from './globe-topic-icons';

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

export function noteToGlobusPin(note: BoardNoteView): GlobusPin<BoardNoteView> | null {
  const geo: NoteGeoLocation | null | undefined = note.geo;
  if (!geo || !Number.isFinite(geo.lat) || !Number.isFinite(geo.lon)) return null;
  const detectedCountry = geo.country?.trim() || findCountryAt(geo.lat, geo.lon, true)?.name || null;
  const placeLabel = geo.label?.trim() || detectedCountry || formatGeoCoords({ lat: geo.lat, lon: geo.lon });
  const topic = inferGlobeTopic(note);
  const firstImage = note.media?.find((item) => item.kind === 'IMAGE');
  const imageUrl = firstImage ? firstImage.thumbnailUrl || firstImage.url : null;
  const linkedIds: string[] = [];
  if (note.replyToNoteId) linkedIds.push(note.replyToNoteId);
  for (const ref of note.crossRefs ?? []) {
    if (ref.targetNoteId && ref.targetNoteId !== note.id && !linkedIds.includes(ref.targetNoteId)) {
      linkedIds.push(ref.targetNoteId);
    }
  }
  const dateKey = note.dateKey?.trim() || null;
  const timePart = note.time ? note.time.slice(0, 5) : '00:00';
  const occurredMs = parseOccurredMs(dateKey, note.time, note.occurredAt);
  const dateLabel = dateKey ? `${dateKey}${note.time ? ` · ${timePart}` : ''}` : '';
  const { label: shortDateLabel, monthIndex } = formatShortDateRu(dateKey);
  const sortKey = dateKey ? `${dateKey}T${timePart}` : (note.occurredAt || note.createdAt || note.id);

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
    lat: geo.lat,
    lon: geo.lon,
    placeLabel,
    country: detectedCountry,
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
    editable: Boolean(note.isEditable),
    data: note,
  };
}

export function noteToUnplacedItem(note: BoardNoteView): GlobusUnplacedItem<BoardNoteView> {
  return {
    id: note.id,
    title: noteTitleFallback(note),
    snippet: (note.content || '').slice(0, 120),
    actorName: note.actorName,
    dateLabel: note.dateKey || undefined,
    data: note,
  };
}

export function toNoteGeoLocation(
  geo: { lat: number; lon: number; label?: string | null; country?: string | null } | null,
): NoteGeoLocation | null {
  if (!geo) return null;
  return {
    lat: geo.lat,
    lon: geo.lon,
    label: geo.label ?? null,
    country: geo.country ?? null,
  };
}
