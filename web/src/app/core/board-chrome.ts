import { WritableSignal, effect } from '@angular/core';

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

export function isBoardHeaderLayout(value: string | null | undefined): value is BoardHeaderLayout {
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

/** Tracks an optional DOM element height into a WritableSignal inside an injection context. */
export function observeElementHeight(
  resolveElement: () => HTMLElement | null | undefined,
  heightSignal: WritableSignal<number>,
): void {
  effect((onCleanup) => {
    const target = resolveElement();
    if (!target) return;
    let rafId = 0;
    const measure = () => {
      const next = Math.round(target.getBoundingClientRect().height);
      if (next > 0 && next !== heightSignal()) {
        heightSignal.set(next);
      }
    };
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      measure();
    });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(target);
    onCleanup(() => {
      if (rafId) cancelAnimationFrame(rafId);
      observer?.disconnect();
    });
  });
}
