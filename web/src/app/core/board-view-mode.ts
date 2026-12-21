import { BoardMode } from '@lemon/boards-sdk';

/** Presentation modes of a unified Lemon Board workspace. */
export type BoardViewMode = 'board' | 'feed' | 'horizontal' | 'diary' | 'desktop' | 'quests';

export interface BoardViewModeMeta {
  id: BoardViewMode;
  boardMode: BoardMode;
  label: string;
  icon: string;
  hint: string;
}

export const BOARD_VIEW_MODES: readonly BoardViewModeMeta[] = [
  {
    id: 'board',
    boardMode: 'SIMPLE',
    label: 'Холст',
    icon: '🗺',
    hint: 'Пространственный холст а-ля Miro с коллекциями, стопками и виджетами',
  },
  {
    id: 'feed',
    boardMode: 'VERTICAL_TIMELINE',
    label: 'Вертикальный',
    icon: '🧵',
    hint: 'Вертикальная ось по центру дня + сообщения и чат',
  },
  {
    id: 'horizontal',
    boardMode: 'HORIZONTAL_TIMELINE',
    label: 'Горизонтальный',
    icon: '🛤️',
    hint: 'Горизонтальная дорога времени внизу дня + стопки карточек-облаков',
  },
  {
    id: 'diary',
    boardMode: 'DIARY',
    label: 'Дневник',
    icon: '📓',
    hint: 'Хроника по дням с поиском, быстрой записью и подгрузкой при прокрутке',
  },
  {
    id: 'desktop',
    boardMode: 'DESKTOP',
    label: 'Рабочий стол',
    icon: '🖥️',
    hint: 'Рабочий стол с виджетами, стопкой «Все Notes», галереей и скрытием заметок',
  },
  {
    id: 'quests',
    boardMode: 'QUESTS',
    label: 'Квесты',
    icon: '🎯',
    hint: 'Ежедневная рутина, живой чеклист (Predictor 1..11) и трекер привычек с мягким стриком',
  },
];

const STORAGE_KEY_PREFIX = 'lemon-boards:view-mode:';

export function isBoardViewMode(value: string | null | undefined): value is BoardViewMode {
  return (
    value === 'board' ||
    value === 'feed' ||
    value === 'horizontal' ||
    value === 'diary' ||
    value === 'desktop' ||
    value === 'quests'
  );
}

export function boardModeToViewMode(mode?: BoardMode | null, fallbackKind?: string | null): BoardViewMode {
  if (mode === 'VERTICAL_TIMELINE') return 'feed';
  if (mode === 'HORIZONTAL_TIMELINE') return 'horizontal';
  if (mode === 'DIARY') return 'diary';
  if (mode === 'DESKTOP') return 'desktop';
  if (mode === 'QUESTS') return 'quests';
  if (fallbackKind === 'TIMELINE') return 'diary';
  return 'board';
}

export function viewModeToBoardMode(mode: BoardViewMode): BoardMode {
  if (mode === 'feed') return 'VERTICAL_TIMELINE';
  if (mode === 'horizontal') return 'HORIZONTAL_TIMELINE';
  if (mode === 'diary') return 'DIARY';
  if (mode === 'desktop') return 'DESKTOP';
  if (mode === 'quests') return 'QUESTS';
  return 'SIMPLE';
}

/** Reads the last chosen workspace mode for a board; falls back to the board's canonical mode. */
export function readBoardViewMode(
  slug?: string | null,
  fallbackBoardMode?: BoardMode | null,
  fallbackKind?: string | null,
): BoardViewMode {
  if (slug) {
    try {
      const stored = localStorage.getItem(`${STORAGE_KEY_PREFIX}${slug}`);
      if (isBoardViewMode(stored)) return stored;
    } catch {
      // ignore storage errors
    }
  }
  return boardModeToViewMode(fallbackBoardMode, fallbackKind);
}

export function persistBoardViewMode(mode: BoardViewMode, slug?: string | null): void {
  try {
    if (slug) localStorage.setItem(`${STORAGE_KEY_PREFIX}${slug}`, mode);
  } catch {
    // Storage can be unavailable in private mode; the in-memory signal still works.
  }
}

/** Feed growth budget: every scroll step widens the feed by `FEED_GROWTH_STEP` px. */
export const FEED_MAX_GROWTH = 6;
export const FEED_BASE_WIDTH = 660;
export const FEED_GROWTH_STEP = 26;
export const FEED_GROWTH_SCROLL_STEP = 170;
