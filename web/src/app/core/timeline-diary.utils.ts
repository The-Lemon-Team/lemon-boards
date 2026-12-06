import { BoardNoteView, getMoscowDateAndTime } from '@lemon/boards-sdk';

/** One day of the diary feed, oldest first. */
export interface DiaryDay {
  key: string;
  label: string;
  notes: BoardNoteView[];
}

const MOSCOW = 'Europe/Moscow';

function moscowParts(iso: string): { dateKey: string; minutes: number } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    const nowParts = getMoscowDateAndTime();
    return { dateKey: nowParts.dateKey, minutes: 12 * 60 };
  }
  const parts = getMoscowDateAndTime(date);
  return {
    dateKey: parts.dateKey,
    minutes: parts.timeMinutes,
  };
}

export function todayMoscowKey(now: Date = new Date()): string {
  return getMoscowDateAndTime(now).dateKey;
}

export function shiftDateKey(key: string, deltaDays: number): string {
  const date = new Date(`${key}T12:00:00+03:00`);
  if (Number.isNaN(date.getTime())) return key;
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return getMoscowDateAndTime(date).dateKey;
}

export function diaryMinutesOfDay(note: BoardNoteView): number {
  if (typeof note.timeMinutes === 'number' && Number.isFinite(note.timeMinutes)) {
    return Math.max(0, Math.min(1439, note.timeMinutes));
  }
  if (note.time && /^\d{2}:\d{2}/.test(note.time)) {
    const [h, m] = note.time.split(':').map(Number);
    if (Number.isFinite(h) && Number.isFinite(m)) {
      return Math.max(0, Math.min(1439, h * 60 + m));
    }
  }
  return moscowParts(note.occurredAt ?? note.createdAt).minutes;
}

export function diaryTimestamp(note: BoardNoteView): number {
  if (note.dateKey && note.time && /^\d{2}:\d{2}/.test(note.time)) {
    const iso = `${note.dateKey}T${note.time.slice(0, 5)}:00+03:00`;
    const parsed = new Date(iso).getTime();
    if (!Number.isNaN(parsed)) return parsed;
  }
  const stamp = new Date(note.occurredAt ?? note.createdAt).getTime();
  return Number.isNaN(stamp) ? 0 : stamp;
}

export function diaryTimeLabel(note: BoardNoteView): string {
  if (note.time) return note.time.slice(0, 5);
  const date = new Date(note.occurredAt ?? note.createdAt);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ru-RU', { timeZone: MOSCOW, hour: '2-digit', minute: '2-digit' });
}

export function diaryDayKey(note: BoardNoteView): string {
  if (note.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(note.dateKey)) return note.dateKey;
  return moscowParts(note.occurredAt ?? note.createdAt).dateKey;
}

export function diaryDayLabel(key: string, now: Date = new Date()): string {
  const today = getMoscowDateAndTime(now).dateKey;
  const yesterday = shiftDateKey(today, -1);
  if (key === today) return 'Сегодня';
  if (key === yesterday) return 'Вчера';
  const date = new Date(`${key}T12:00:00+03:00`);
  if (Number.isNaN(date.getTime())) return key;
  return date.toLocaleDateString('ru-RU', { timeZone: MOSCOW, day: 'numeric', month: 'long' });
}

/** Chronological order: the diary reads top-to-bottom like a journal. */
export function sortDiaryNotes(notes: BoardNoteView[]): BoardNoteView[] {
  return [...notes].sort(
    (a, b) =>
      diaryDayKey(a).localeCompare(diaryDayKey(b)) ||
      diaryMinutesOfDay(a) - diaryMinutesOfDay(b) ||
      diaryTimestamp(a) - diaryTimestamp(b) ||
      a.id.localeCompare(b.id),
  );
}

export interface GroupDiaryOptions {
  newestDays?: boolean;
  newestNotesInDay?: boolean;
}

export function groupDiaryNotes(
  notes: BoardNoteView[],
  now: Date = new Date(),
  options: GroupDiaryOptions = {},
): DiaryDay[] {
  const days = new Map<string, DiaryDay>();
  for (const note of sortDiaryNotes(notes)) {
    const key = diaryDayKey(note);
    const day = days.get(key) ?? { key, label: diaryDayLabel(key, now), notes: [] };
    day.notes.push(note);
    days.set(key, day);
  }
  const orderedDays = [...days.values()].sort((a, b) =>
    options.newestDays ? b.key.localeCompare(a.key) : a.key.localeCompare(b.key),
  );
  if (options.newestNotesInDay) {
    for (const day of orderedDays) {
      day.notes.reverse();
    }
  }
  return orderedDays;
}
