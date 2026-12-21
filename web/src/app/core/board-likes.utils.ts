import { BoardNoteSort, BoardNoteView, NoteLikeCadence } from '@lemon/boards-sdk';

export interface LikeCadenceMeta {
  id: NoteLikeCadence;
  icon: string;
  label: string;
  shortLabel: string;
  hint: string;
}

export const LIKE_CADENCE_META: Record<NoteLikeCadence, LikeCadenceMeta> = {
  none: { id: 'none', icon: '🤍', label: 'Без лайков', shortLabel: 'Нет', hint: 'Ещё не лайкали' },
  once: { id: 'once', icon: '✨', label: 'Один день', shortLabel: '1 дн.', hint: 'Лайкнуто в течение одного дня' },
  daily: { id: 'daily', icon: '🔥', label: 'Каждый день', shortLabel: 'Ежедневно', hint: 'Серия ежедневных лайков' },
  weekly: { id: 'weekly', icon: '📅', label: 'Раз в неделю', shortLabel: 'Еженедельно', hint: 'Регулярно возвращалась раз в неделю' },
  persistent: { id: 'persistent', icon: '💎', label: 'Долгожитель', shortLabel: 'Долго держалась', hint: 'Идея держалась в фокусе 14+ дней' },
  recurring: { id: 'recurring', icon: '🔁', label: 'Повторялась', shortLabel: 'Повторы', hint: 'Повторялась в разные дни' },
};

export const LIKE_CADENCE_FILTERS: readonly LikeCadenceMeta[] = [
  LIKE_CADENCE_META.daily,
  LIKE_CADENCE_META.weekly,
  LIKE_CADENCE_META.persistent,
  LIKE_CADENCE_META.recurring,
  LIKE_CADENCE_META.once,
];

export function likeSpanDays(note: Pick<BoardNoteView, 'firstLikedAt' | 'lastLikedAt' | 'likedDaysCount'>): number {
  if (!note.firstLikedAt || !note.lastLikedAt) return note.likedDaysCount > 0 ? 1 : 0;
  const first = Date.parse(note.firstLikedAt);
  const last = Date.parse(note.lastLikedAt);
  if (!Number.isFinite(first) || !Number.isFinite(last)) return note.likedDaysCount > 0 ? 1 : 0;
  return Math.max(1, Math.round(Math.abs(last - first) / 86_400_000) + 1);
}

export function sortNotesByMode(notes: readonly BoardNoteView[], sort: BoardNoteSort): BoardNoteView[] {
  const list = [...notes];
  switch (sort) {
    case 'likes':
      return list.sort(
        (a, b) =>
          b.likesCount - a.likesCount ||
          b.likedDaysCount - a.likedDaysCount ||
          (b.lastLikedAt || '').localeCompare(a.lastLikedAt || ''),
      );
    case 'likes_recent':
      return list.sort(
        (a, b) =>
          (b.lastLikedAt || '').localeCompare(a.lastLikedAt || '') ||
          b.likesCount - a.likesCount,
      );
    case 'liked_days':
      return list.sort(
        (a, b) =>
          b.likedDaysCount - a.likedDaysCount ||
          b.likesCount - a.likesCount ||
          (b.lastLikedAt || '').localeCompare(a.lastLikedAt || ''),
      );
    case 'persistent':
      return list.sort(
        (a, b) =>
          likeSpanDays(b) - likeSpanDays(a) ||
          b.likedDaysCount - a.likedDaysCount ||
          b.likesCount - a.likesCount,
      );
    case 'recent':
      return list.sort((a, b) => (b.occurredAt || b.createdAt).localeCompare(a.occurredAt || a.createdAt));
    case 'chronological':
      return list.sort(
        (a, b) =>
          (a.dateKey || '').localeCompare(b.dateKey || '') ||
          (a.timeMinutes ?? 0) - (b.timeMinutes ?? 0),
      );
    default:
      return list;
  }
}

const LIKE_TIME_FMT = new Intl.DateTimeFormat('ru-RU', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Moscow',
});

export function formatLikeTimeHm(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return LIKE_TIME_FMT.format(d);
}
