/**
 * Header presentation of the board workspace. The header is either the full
 * three-row island (`full`) or a single compact strip (`compact`).
 *
 * Panels themselves stay governed by `leftOpen`/`rightOpen`/`chatOpen`; the
 * "clean canvas" mode hides them all transiently without persisting, so a
 * reload always brings the workspace chrome back.
 */
export type BoardHeaderLayout = 'full' | 'compact';

const STORAGE_KEY = 'lemon-boards:header-layout';

function isBoardHeaderLayout(value: string | null | undefined): value is BoardHeaderLayout {
  return value === 'full' || value === 'compact';
}

/** Reads the last chosen header layout; broken/private storage falls back to the compact header. */
export function readBoardHeaderLayout(): BoardHeaderLayout {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isBoardHeaderLayout(stored) ? stored : 'compact';
  } catch {
    return 'compact';
  }
}

export function persistBoardHeaderLayout(layout: BoardHeaderLayout): void {
  try {
    localStorage.setItem(STORAGE_KEY, layout);
  } catch {
    // Storage can be unavailable in private mode; the in-memory signal still works.
  }
}
