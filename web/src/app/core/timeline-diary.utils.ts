import { BoardNoteView } from '@lemon/boards-sdk';

/** One day of the diary feed, oldest first. */
export interface DiaryDay {
  key: string;
  label: string;
  notes: BoardNoteView[];
}

const MOSCOW = 'Europe/Moscow';

function moscowParts(iso: string): { dateKey: string; minutes: number } {
  const date = new Date(iso);
  const parts: Record<string, string> = {};
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: MOSCOW,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  for (const part of formatter.formatToParts(date)) parts[part.type] = part.value;
  const hour = Number(parts.hour === '24' ? '0' : parts.hour);
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: hour * 60 + Number(parts.minute),
  };
}

export function diaryTimestamp(note: BoardNoteView): number {
  const stamp = new Date(note.occurredAt ?? note.createdAt).getTime();
  return Number.isNaN(stamp) ? 0 : stamp;
}

export function diaryTimeLabel(note: BoardNoteView): string {
  const date = new Date(note.occurredAt ?? note.createdAt);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ru-RU', { timeZone: MOSCOW, hour: '2-digit', minute: '2-digit' });
}

export function diaryDayKey(note: BoardNoteView): string {
  return moscowParts(note.occurredAt ?? note.createdAt).dateKey;
}

export function diaryDayLabel(key: string, now: Date = new Date()): string {
  const today = moscowParts(now.toISOString()).dateKey;
  const yesterday = moscowParts(new Date(now.getTime() - 86_400_000).toISOString()).dateKey;
  if (key === today) return 'Сегодня';
  if (key === yesterday) return 'Вчера';
  const date = new Date(`${key}T12:00:00+03:00`);
  if (Number.isNaN(date.getTime())) return key;
  return date.toLocaleDateString('ru-RU', { timeZone: MOSCOW, day: 'numeric', month: 'long' });
}

/** Chronological order: the diary reads top-to-bottom like a journal. */
export function sortDiaryNotes(notes: BoardNoteView[]): BoardNoteView[] {
  return [...notes].sort((a, b) => diaryTimestamp(a) - diaryTimestamp(b) || a.id.localeCompare(b.id));
}

export function groupDiaryNotes(notes: BoardNoteView[], now: Date = new Date()): DiaryDay[] {
  const days = new Map<string, DiaryDay>();
  for (const note of sortDiaryNotes(notes)) {
    const key = diaryDayKey(note);
    const day = days.get(key) ?? { key, label: diaryDayLabel(key, now), notes: [] };
    day.notes.push(note);
    days.set(key, day);
  }
  return [...days.values()].sort((a, b) => a.key.localeCompare(b.key));
}
