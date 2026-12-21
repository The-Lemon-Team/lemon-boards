import { Injectable, NgZone, OnDestroy, computed, inject, signal } from '@angular/core';
import { perfCount } from './board-perf-monitor.service';
import {
  BoardStyleConfig,
  DEFAULT_BOARD_STYLE,
  DayTimeThemeResult,
  DayTimeTransitionSpeed,
  describeDayTimePhase,
  formatDayMinutes,
  getMoscowDateAndTime,
  interpolateDayMinutes,
  resolveDayTimeStyle,
  wrapDayMinutes,
} from '@lemon/boards-sdk';

export type HorizontalDayTimeMode = 'auto' | 'manual';

export interface HorizontalDayTimeSnapshot {
  mode: HorizontalDayTimeMode;
  targetMinutes: number;
  visualMinutes: number;
  timeLabel: string;
  phaseLabel: string;
  phaseEmoji: string;
  transitionSpeed: DayTimeTransitionSpeed;
  adaptTheme: boolean;
  showRays: boolean;
  playing: boolean;
  liveMinutes: number;
}

export type HorizontalDayTimeAction =
  | { type: 'setAuto' }
  | { type: 'setMinutes'; minutes: number; immediate?: boolean }
  | { type: 'setTransitionSpeed'; speed: DayTimeTransitionSpeed }
  | { type: 'toggleTransitionSpeed' }
  | { type: 'toggleAdaptTheme' }
  | { type: 'toggleRays' }
  | { type: 'togglePlay' }
  | { type: 'reset' };

interface StoredPrefs {
  transitionSpeed?: DayTimeTransitionSpeed;
  adaptTheme?: boolean;
  showRays?: boolean;
}

const PREFS_STORAGE_KEY = 'lemon-boards:hline-daytime-prefs';
const TRANSITION_DURATION_MS = 1450;
const PLAY_MINUTES_PER_SECOND = 72;
const RAF_SIGNAL_INTERVAL_MS = 33;

function defaultTransitionSpeed(): DayTimeTransitionSpeed {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return prefersReducedMotion ? 'instant' : 'smooth';
}

function readStoredPrefs(): StoredPrefs {
  const fallback: StoredPrefs = {
    transitionSpeed: defaultTransitionSpeed(),
    adaptTheme: true,
    showRays: true,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as StoredPrefs;
    return {
      transitionSpeed:
        parsed.transitionSpeed === 'instant' || parsed.transitionSpeed === 'smooth'
          ? parsed.transitionSpeed
          : fallback.transitionSpeed,
      adaptTheme: typeof parsed.adaptTheme === 'boolean' ? parsed.adaptTheme : true,
      showRays: typeof parsed.showRays === 'boolean' ? parsed.showRays : true,
    };
  } catch {
    return fallback;
  }
}

function writeStoredPrefs(prefs: StoredPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors in private browsing.
  }
}

export function createDefaultDayTimeSnapshot(
  minutes: number = getMoscowDateAndTime().timeMinutes,
): HorizontalDayTimeSnapshot {
  const phase = describeDayTimePhase(minutes);
  return {
    mode: 'auto',
    targetMinutes: minutes,
    visualMinutes: minutes,
    timeLabel: formatDayMinutes(minutes),
    phaseLabel: phase.phaseLabel,
    phaseEmoji: phase.phaseEmoji,
    transitionSpeed: 'smooth',
    adaptTheme: true,
    showRays: true,
    playing: false,
    liveMinutes: minutes,
  };
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

@Injectable({ providedIn: 'root' })
export class HorizontalDayTimeService implements OnDestroy {
  private readonly ngZone = inject(NgZone);
  private readonly initialPrefs = readStoredPrefs();
  private readonly clockTimer: ReturnType<typeof setInterval> | null;
  private activeConsumers = 0;
  private transitionRafId = 0;
  private playRafId = 0;
  private lastPlayTs = 0;

  readonly baseStyle = signal<BoardStyleConfig>(DEFAULT_BOARD_STYLE);
  readonly liveMinutes = signal<number>(getMoscowDateAndTime().timeMinutes);
  readonly mode = signal<HorizontalDayTimeMode>('auto');
  readonly manualMinutes = signal<number>(this.liveMinutes());
  readonly visualMinutes = signal<number>(this.liveMinutes());
  readonly transitionSpeed = signal<DayTimeTransitionSpeed>(this.initialPrefs.transitionSpeed ?? 'smooth');
  readonly adaptTheme = signal<boolean>(this.initialPrefs.adaptTheme ?? true);
  readonly showRays = signal<boolean>(this.initialPrefs.showRays ?? true);
  readonly playing = signal<boolean>(false);

  readonly targetMinutes = computed(() =>
    this.mode() === 'auto' ? this.liveMinutes() : this.manualMinutes(),
  );

  readonly appTheme = computed<DayTimeThemeResult>(() => this.resolveStyle(this.baseStyle()));

  readonly snapshot = computed<HorizontalDayTimeSnapshot>(() => {
    const visual = this.visualMinutes();
    const phase = describeDayTimePhase(visual);
    return {
      mode: this.mode(),
      targetMinutes: this.targetMinutes(),
      visualMinutes: visual,
      timeLabel: formatDayMinutes(visual),
      phaseLabel: phase.phaseLabel,
      phaseEmoji: phase.phaseEmoji,
      transitionSpeed: this.transitionSpeed(),
      adaptTheme: this.adaptTheme(),
      showRays: this.showRays(),
      playing: this.playing(),
      liveMinutes: this.liveMinutes(),
    };
  });

  constructor() {
    this.clockTimer =
      typeof window === 'undefined'
        ? null
        : this.ngZone.runOutsideAngular(() =>
            setInterval(() => {
              if (this.activeConsumers <= 0) return;
              if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
              const nowMins = getMoscowDateAndTime().timeMinutes;
              if (nowMins === this.liveMinutes()) return;
              this.ngZone.run(() => {
                perfCount('daytime.clockTick');
                this.liveMinutes.set(nowMins);
                if (this.mode() === 'auto' && !this.playing() && !this.transitionRafId) {
                  this.animateTo(nowMins, false);
                }
              });
            }, 30_000),
          );
  }

  acquireConsumer(): void {
    this.activeConsumers += 1;
    if (this.activeConsumers === 1 && this.mode() === 'auto' && !this.playing()) {
      const nowMins = getMoscowDateAndTime().timeMinutes;
      if (nowMins !== this.liveMinutes()) {
        this.liveMinutes.set(nowMins);
        this.visualMinutes.set(nowMins);
      }
    }
  }

  releaseConsumer(): void {
    this.activeConsumers = Math.max(0, this.activeConsumers - 1);
    if (this.activeConsumers === 0) {
      this.stopTransition();
      this.stopPlay();
    }
  }

  ngOnDestroy(): void {
    if (this.clockTimer) clearInterval(this.clockTimer);
    this.stopTransition();
    this.stopPlay();
  }

  setBaseStyle(style: BoardStyleConfig | null | undefined): void {
    this.baseStyle.set(style ?? DEFAULT_BOARD_STYLE);
  }

  resolveStyle(baseStyle: BoardStyleConfig): DayTimeThemeResult {
    const minutes = this.visualMinutes();
    if (!this.adaptTheme()) {
      const phase = describeDayTimePhase(minutes);
      return {
        minutes,
        timeLabel: formatDayMinutes(minutes),
        ...phase,
        nightFactor: baseStyle.isDark ? 1 : 0,
        style: baseStyle,
      };
    }
    return resolveDayTimeStyle(baseStyle, minutes);
  }

  dispatch(action: HorizontalDayTimeAction): void {
    switch (action.type) {
      case 'setAuto':
        this.setAuto();
        break;
      case 'setMinutes':
        this.setMinutes(action.minutes, Boolean(action.immediate));
        break;
      case 'setTransitionSpeed':
        this.setTransitionSpeed(action.speed);
        break;
      case 'toggleTransitionSpeed':
        this.setTransitionSpeed(this.transitionSpeed() === 'smooth' ? 'instant' : 'smooth');
        break;
      case 'toggleAdaptTheme':
        this.adaptTheme.update((v) => !v);
        this.persistPrefs();
        break;
      case 'toggleRays':
        this.showRays.update((v) => !v);
        this.persistPrefs();
        break;
      case 'togglePlay':
        if (this.playing()) {
          this.stopPlay();
        } else {
          this.startPlay();
        }
        break;
      case 'reset':
        this.reset();
        break;
    }
  }

  private setAuto(): void {
    this.stopPlay();
    const nowMins = getMoscowDateAndTime().timeMinutes;
    this.liveMinutes.set(nowMins);
    this.mode.set('auto');
    this.animateTo(nowMins, false);
  }

  private reset(): void {
    this.stopPlay();
    this.stopTransition();
    this.transitionSpeed.set(defaultTransitionSpeed());
    this.adaptTheme.set(true);
    this.showRays.set(true);
    this.persistPrefs();
    const nowMins = getMoscowDateAndTime().timeMinutes;
    this.liveMinutes.set(nowMins);
    this.mode.set('auto');
    this.manualMinutes.set(nowMins);
    this.visualMinutes.set(nowMins);
  }

  private setMinutes(minutes: number, immediate: boolean): void {
    this.stopPlay();
    const wrapped = wrapDayMinutes(minutes);
    this.mode.set('manual');
    this.manualMinutes.set(wrapped);
    this.animateTo(wrapped, immediate);
  }

  private setTransitionSpeed(speed: DayTimeTransitionSpeed): void {
    this.transitionSpeed.set(speed);
    this.persistPrefs();
    if (speed === 'instant' && this.transitionRafId) {
      this.stopTransition();
      this.visualMinutes.set(this.targetMinutes());
    }
  }

  private animateTo(target: number, immediate: boolean): void {
    this.stopTransition();
    const goal = wrapDayMinutes(target);
    const start = this.visualMinutes();
    if (
      immediate ||
      !this.showRays() ||
      this.transitionSpeed() === 'instant' ||
      typeof requestAnimationFrame === 'undefined'
    ) {
      this.visualMinutes.set(goal);
      return;
    }

    let delta = Math.abs(goal - start);
    if (delta > 720) delta = 1440 - delta;
    if (delta < 1) {
      this.visualMinutes.set(goal);
      return;
    }

    const duration = Math.max(360, Math.round(TRANSITION_DURATION_MS * Math.min(1, 0.4 + delta / 540)));
    const startedAt = performance.now();
    let lastEmitTs = 0;

    this.ngZone.runOutsideAngular(() => {
      const step = (now: number) => {
        perfCount('daytime.rafTick');
        const elapsed = now - startedAt;
        const progress = Math.min(1, elapsed / duration);
        if (progress >= 1) {
          this.transitionRafId = 0;
          this.ngZone.run(() => this.visualMinutes.set(goal));
          return;
        }
        if (now - lastEmitTs >= RAF_SIGNAL_INTERVAL_MS) {
          lastEmitTs = now;
          const eased = easeInOutCubic(progress);
          const next = interpolateDayMinutes(start, goal, eased);
          this.ngZone.run(() => this.visualMinutes.set(next));
        }
        this.transitionRafId = requestAnimationFrame(step);
      };
      this.transitionRafId = requestAnimationFrame(step);
    });
  }

  private startPlay(): void {
    this.stopTransition();
    this.stopPlay();
    this.mode.set('manual');
    this.manualMinutes.set(this.visualMinutes());
    this.playing.set(true);
    this.lastPlayTs = performance.now();
    let current = this.visualMinutes();
    let lastEmitTs = this.lastPlayTs;

    this.ngZone.runOutsideAngular(() => {
      const tick = (now: number) => {
        if (!this.playing()) return;
        perfCount('daytime.rafTick');
        const dtSec = Math.min(0.1, Math.max(0, (now - this.lastPlayTs) / 1000));
        this.lastPlayTs = now;
        current = wrapDayMinutes(current + dtSec * PLAY_MINUTES_PER_SECOND);
        if (now - lastEmitTs >= RAF_SIGNAL_INTERVAL_MS) {
          lastEmitTs = now;
          const next = current;
          this.ngZone.run(() => {
            this.manualMinutes.set(next);
            this.visualMinutes.set(next);
          });
        }
        this.playRafId = requestAnimationFrame(tick);
      };
      this.playRafId = requestAnimationFrame(tick);
    });
  }

  private stopPlay(): void {
    if (this.playRafId && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.playRafId);
    }
    this.playRafId = 0;
    this.playing.set(false);
  }

  private stopTransition(): void {
    if (this.transitionRafId && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.transitionRafId);
    }
    this.transitionRafId = 0;
  }

  private persistPrefs(): void {
    writeStoredPrefs({
      transitionSpeed: this.transitionSpeed(),
      adaptTheme: this.adaptTheme(),
      showRays: this.showRays(),
    });
  }
}
