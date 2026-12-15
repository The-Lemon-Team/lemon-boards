import { Injectable, computed, signal } from '@angular/core';
import { BOARD_STYLE_PRESETS, BoardStyleConfig, DEFAULT_BOARD_STYLE } from '@lemon/boards-sdk';

export type ManualThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'lemon-boards:manual-theme';

function readStoredTheme(): ManualThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function writeStoredTheme(mode: ManualThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors in private browsing.
  }
}

/**
 * Manual Light / Dark theme service for the app shell, directory, and all board views
 * outside Horizontal Timeline (which keeps its own 24h day-time progression).
 */
@Injectable({ providedIn: 'root' })
export class AppThemeService {
  readonly mode = signal<ManualThemeMode>(readStoredTheme());
  readonly isDark = computed(() => this.mode() === 'dark');
  readonly nightFactor = computed(() => (this.isDark() ? 1 : 0));

  readonly shellStyle = computed<BoardStyleConfig>(() =>
    this.isDark() ? BOARD_STYLE_PRESETS['midnight-ink'] : DEFAULT_BOARD_STYLE,
  );

  setMode(mode: ManualThemeMode): void {
    if (this.mode() === mode) return;
    this.mode.set(mode);
    writeStoredTheme(mode);
  }

  toggle(): void {
    this.setMode(this.isDark() ? 'light' : 'dark');
  }

  resolveBoardStyle(baseStyle: BoardStyleConfig | null | undefined): BoardStyleConfig {
    const base = baseStyle ?? DEFAULT_BOARD_STYLE;
    if (this.isDark()) {
      if (base.isDark) return base;
      const dark = BOARD_STYLE_PRESETS['midnight-ink'];
      return {
        ...dark,
        posterUrl: base.posterUrl ?? null,
      };
    }
    if (!base.isDark) return base;
    return {
      ...DEFAULT_BOARD_STYLE,
      posterUrl: base.posterUrl ?? null,
    };
  }
}
