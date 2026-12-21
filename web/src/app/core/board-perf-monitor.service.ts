import { Injectable, NgZone, OnDestroy, inject, signal } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { Subscription } from 'rxjs';

const PERF_STORAGE_KEY = 'lemon-boards:perf';
const MAX_SAMPLES = 250;

interface PerfBucketState {
  calls: number;
  totalMs: number;
  maxMs: number;
  totalBytes: number;
  samples: number[];
}

export interface PerfBucketReport {
  bucket: string;
  calls: number;
  callsPerMin: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
  totalMs: number;
  totalKB: number;
}

export interface PerfSnapshotReport {
  enabled: boolean;
  elapsedSec: number;
  cdCycles: number;
  cdPerMin: number;
  longTasks: {
    count: number;
    maxMs: number;
    totalBlockingMs: number;
  };
  buckets: PerfBucketReport[];
}

interface CaptureBookmark {
  label: string;
  startedAt: number;
  cdCycles: number;
  longTaskCount: number;
  longTaskBlockingMs: number;
  buckets: Map<string, { calls: number; totalMs: number; totalBytes: number }>;
}

interface WindowPerfApi {
  readonly enabled: boolean;
  enable: () => void;
  disable: () => void;
  reset: () => void;
  snapshot: () => PerfSnapshotReport;
  report: () => PerfSnapshotReport;
  saveToServer: (label?: string) => Promise<{ saved: boolean; filename?: string; reason?: string }>;
  startCapture: (label?: string) => void;
  stopCapture: () => { label: string; durationSec: number; cdCycles: number; cdPerSec: number; longTasks: number; buckets: Record<string, { calls: number; totalMs: number; totalKB: number }> } | null;
}

declare global {
  interface Window {
    __lemonBoardsPerf?: WindowPerfApi;
  }
}

let perfEnabled = false;
let startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
let cdCycles = 0;
let longTaskCount = 0;
let longTaskMaxMs = 0;
let longTaskBlockingMs = 0;
const buckets = new Map<string, PerfBucketState>();
let activeCapture: CaptureBookmark | null = null;

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function getOrCreateBucket(name: string): PerfBucketState {
  let state = buckets.get(name);
  if (!state) {
    state = { calls: 0, totalMs: 0, maxMs: 0, totalBytes: 0, samples: [] };
    buckets.set(name, state);
  }
  return state;
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

export function isBoardPerfEnabled(): boolean {
  return perfEnabled;
}

export function perfCount(bucket: string, delta = 1, extraBytes = 0): void {
  if (!perfEnabled) return;
  const state = getOrCreateBucket(bucket);
  state.calls += delta;
  state.totalBytes += extraBytes;
}

export function perfRecordDuration(bucket: string, durationMs: number, extraBytes = 0): void {
  if (!perfEnabled) return;
  const state = getOrCreateBucket(bucket);
  state.calls += 1;
  state.totalMs += durationMs;
  if (durationMs > state.maxMs) state.maxMs = durationMs;
  state.totalBytes += extraBytes;
  state.samples.push(durationMs);
  if (state.samples.length > MAX_SAMPLES) state.samples.shift();
}

export function perfMeasure<T>(bucket: string, fn: () => T): T {
  if (!perfEnabled) return fn();
  const t0 = nowMs();
  try {
    return fn();
  } finally {
    perfRecordDuration(bucket, nowMs() - t0);
  }
}

export function buildBoardPerfSnapshot(): PerfSnapshotReport {
  const elapsedSec = Math.max(0.001, (nowMs() - startedAt) / 1000);
  const perMinFactor = 60 / elapsedSec;
  const rows: PerfBucketReport[] = Array.from(buckets.entries())
    .map(([bucket, state]) => {
      const sorted = [...state.samples].sort((a, b) => a - b);
      const timedCount = state.samples.length;
      return {
        bucket,
        calls: state.calls,
        callsPerMin: Number((state.calls * perMinFactor).toFixed(1)),
        avgMs: timedCount > 0 ? Number((state.totalMs / state.calls).toFixed(2)) : 0,
        p95Ms: percentile(sorted, 95),
        maxMs: Number(state.maxMs.toFixed(2)),
        totalMs: Number(state.totalMs.toFixed(2)),
        totalKB: Number((state.totalBytes / 1024).toFixed(1)),
      };
    })
    .sort((a, b) => b.totalMs - a.totalMs || b.calls - a.calls);

  return {
    enabled: perfEnabled,
    elapsedSec: Number(elapsedSec.toFixed(1)),
    cdCycles,
    cdPerMin: Number((cdCycles * perMinFactor).toFixed(1)),
    longTasks: {
      count: longTaskCount,
      maxMs: Number(longTaskMaxMs.toFixed(1)),
      totalBlockingMs: Number(longTaskBlockingMs.toFixed(1)),
    },
    buckets: rows,
  };
}

function resetCounters(): void {
  startedAt = nowMs();
  cdCycles = 0;
  longTaskCount = 0;
  longTaskMaxMs = 0;
  longTaskBlockingMs = 0;
  buckets.clear();
  activeCapture = null;
}

@Injectable({ providedIn: 'root' })
export class BoardPerfMonitorService implements OnDestroy {
  private readonly ngZone = inject(NgZone);
  private readonly router = inject(Router);
  private zoneSub: Subscription | null = null;
  private routerSub: Subscription | null = null;
  private longTaskObserver: PerformanceObserver | null = null;
  private navStartedAt = 0;

  readonly enabled = signal(false);

  constructor() {
    if (typeof window === 'undefined') return;
    const shouldEnable = this.resolveInitialEnabled();
    this.exposeWindowApi();
    if (shouldEnable) {
      this.enable(false);
    }
  }

  private resolveInitialEnabled(): boolean {
    try {
      const params = new URLSearchParams(window.location.search);
      const q = params.get('perf');
      if (q === '1' || q === 'true') {
        window.localStorage.setItem(PERF_STORAGE_KEY, '1');
        return true;
      }
      if (q === '0' || q === 'false') {
        window.localStorage.removeItem(PERF_STORAGE_KEY);
        return false;
      }
      return window.localStorage.getItem(PERF_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private exposeWindowApi(): void {
    const api: WindowPerfApi = {
      get enabled() {
        return perfEnabled;
      },
      enable: () => this.enable(true),
      disable: () => this.disable(),
      reset: () => resetCounters(),
      snapshot: () => buildBoardPerfSnapshot(),
      report: () => this.printReport(),
      saveToServer: (label?: string) => this.saveToServer(label),
      startCapture: (label = 'capture') => this.startCapture(label),
      stopCapture: () => this.stopCapture(),
    };
    window.__lemonBoardsPerf = api;
  }

  enable(persist = true): void {
    if (persist) {
      try {
        window.localStorage.setItem(PERF_STORAGE_KEY, '1');
      } catch {
        // Ignore storage restrictions.
      }
    }
    if (perfEnabled) return;
    perfEnabled = true;
    this.enabled.set(true);
    resetCounters();
    this.attachObservers();
    // eslint-disable-next-line no-console
    console.info('[LemonBoards Perf] Telemetry enabled. Run window.__lemonBoardsPerf.report() to inspect.');
  }

  disable(): void {
    perfEnabled = false;
    this.enabled.set(false);
    this.detachObservers();
    try {
      window.localStorage.removeItem(PERF_STORAGE_KEY);
    } catch {
      // Ignore storage restrictions.
    }
  }

  reset(): void {
    resetCounters();
  }

  snapshot(): PerfSnapshotReport {
    return buildBoardPerfSnapshot();
  }

  async saveToServer(label = 'session'): Promise<{ saved: boolean; filename?: string; reason?: string }> {
    const frontend = buildBoardPerfSnapshot();
    const url = typeof window !== 'undefined' ? window.location.href : null;
    try {
      const resp = await fetch('/api/health/perf/dump', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, url, frontend }),
      });
      if (!resp.ok) {
        return { saved: false, reason: `HTTP ${resp.status}` };
      }
      return (await resp.json()) as { saved: boolean; filename?: string; reason?: string };
    } catch (err) {
      return { saved: false, reason: err instanceof Error ? err.message : String(err) };
    }
  }

  async resetAll(): Promise<void> {
    resetCounters();
    try {
      await fetch('/api/health/perf/reset', { method: 'POST' });
    } catch {
      // Ignore backend reset errors.
    }
  }

  private attachObservers(): void {
    this.detachObservers();
    this.ngZone.runOutsideAngular(() => {
      this.zoneSub = this.ngZone.onMicrotaskEmpty.subscribe(() => {
        if (!perfEnabled) return;
        cdCycles += 1;
      });
      this.routerSub = this.router.events.subscribe((ev) => {
        if (!perfEnabled) return;
        if (ev instanceof NavigationStart) {
          this.navStartedAt = nowMs();
        } else if (ev instanceof NavigationEnd && this.navStartedAt > 0) {
          perfRecordDuration('router.navigation', nowMs() - this.navStartedAt);
          this.navStartedAt = 0;
        }
      });
      if (typeof PerformanceObserver !== 'undefined') {
        try {
          this.longTaskObserver = new PerformanceObserver((list) => {
            if (!perfEnabled) return;
            for (const entry of list.getEntries()) {
              longTaskCount += 1;
              if (entry.duration > longTaskMaxMs) longTaskMaxMs = entry.duration;
              longTaskBlockingMs += Math.max(0, entry.duration - 50);
            }
          });
          this.longTaskObserver.observe({ type: 'longtask', buffered: true });
        } catch {
          this.longTaskObserver = null;
        }
      }
    });
  }

  private detachObservers(): void {
    this.zoneSub?.unsubscribe();
    this.zoneSub = null;
    this.routerSub?.unsubscribe();
    this.routerSub = null;
    this.longTaskObserver?.disconnect();
    this.longTaskObserver = null;
  }

  private startCapture(label: string): void {
    if (!perfEnabled) this.enable(false);
    const snapBuckets = new Map<string, { calls: number; totalMs: number; totalBytes: number }>();
    for (const [k, v] of buckets.entries()) {
      snapBuckets.set(k, { calls: v.calls, totalMs: v.totalMs, totalBytes: v.totalBytes });
    }
    activeCapture = {
      label,
      startedAt: nowMs(),
      cdCycles,
      longTaskCount,
      longTaskBlockingMs,
      buckets: snapBuckets,
    };
  }

  private stopCapture() {
    if (!activeCapture) return null;
    const cap = activeCapture;
    activeCapture = null;
    const durationSec = Math.max(0.001, (nowMs() - cap.startedAt) / 1000);
    const deltaCd = cdCycles - cap.cdCycles;
    const deltaLongTasks = longTaskCount - cap.longTaskCount;
    const deltaBuckets: Record<string, { calls: number; totalMs: number; totalKB: number }> = {};
    for (const [k, v] of buckets.entries()) {
      const prev = cap.buckets.get(k);
      const calls = v.calls - (prev?.calls ?? 0);
      const totalMs = v.totalMs - (prev?.totalMs ?? 0);
      const totalBytes = v.totalBytes - (prev?.totalBytes ?? 0);
      if (calls > 0 || totalMs > 0 || totalBytes > 0) {
        deltaBuckets[k] = {
          calls,
          totalMs: Number(totalMs.toFixed(2)),
          totalKB: Number((totalBytes / 1024).toFixed(1)),
        };
      }
    }
    const result = {
      label: cap.label,
      durationSec: Number(durationSec.toFixed(2)),
      cdCycles: deltaCd,
      cdPerSec: Number((deltaCd / durationSec).toFixed(2)),
      longTasks: deltaLongTasks,
      buckets: deltaBuckets,
    };
    // eslint-disable-next-line no-console
    console.info(`[LemonBoards Perf] Capture "${result.label}" (${result.durationSec}s):`, result);
    return result;
  }

  private printReport(): PerfSnapshotReport {
    const snap = buildBoardPerfSnapshot();
    // eslint-disable-next-line no-console
    console.group(
      `[LemonBoards Perf] ${snap.elapsedSec}s | CD: ${snap.cdCycles} (${snap.cdPerMin}/min) | LongTasks: ${snap.longTasks.count} (TBT ${snap.longTasks.totalBlockingMs}ms, max ${snap.longTasks.maxMs}ms)`,
    );
    // eslint-disable-next-line no-console
    if (snap.buckets.length) console.table(snap.buckets);
    // eslint-disable-next-line no-console
    console.groupEnd();
    return snap;
  }

  ngOnDestroy(): void {
    this.detachObservers();
  }
}
