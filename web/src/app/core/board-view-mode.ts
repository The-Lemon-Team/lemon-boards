/** Presentation modes of the board workspace. The bounded map stays the default. */
export type BoardViewMode = 'board' | 'feed';

export interface BoardViewModeMeta {
  id: BoardViewMode;
  label: string;
  icon: string;
  hint: string;
}

export const BOARD_VIEW_MODES: readonly BoardViewModeMeta[] = [
  {
    id: 'board',
    label: 'Карта',
    icon: '🗺',
    hint: 'Статичная доска: заметки стоят в своих точках, без вертикальной прокрутки',
  },
  {
    id: 'feed',
    label: 'Лента',
    icon: '🧵',
    hint: 'Вертикальная лента: прокрутка вниз расширяет её, заметки идут по пунктиру',
  },
];

const STORAGE_KEY = 'lemon-boards:view-mode';

export function isBoardViewMode(value: string | null | undefined): value is BoardViewMode {
  return value === 'board' || value === 'feed';
}

/** Reads the last chosen workspace mode; a broken/private storage falls back to the map. */
export function readBoardViewMode(): BoardViewMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isBoardViewMode(stored) ? stored : 'board';
  } catch {
    return 'board';
  }
}

export function persistBoardViewMode(mode: BoardViewMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Storage can be unavailable in private mode; the in-memory signal still works.
  }
}

/** Feed growth budget: every scroll step widens the feed by `FEED_GROWTH_STEP` px. */
export const FEED_MAX_GROWTH = 6;
export const FEED_BASE_WIDTH = 620;
export const FEED_GROWTH_STEP = 26;
export const FEED_GROWTH_SCROLL_STEP = 170;
