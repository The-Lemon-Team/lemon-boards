import { AsyncLocalStorage } from 'async_hooks';
import * as fs from 'fs';
import * as path from 'path';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('PerfTelemetry');
const MAX_SAMPLES_PER_ROUTE = 200;
const MAX_SLOW_LOG = 50;

export interface SqlPerfEntry {
  sql: string;
  durationMs: number;
  route: string | null;
  at: string;
}

export interface SlowHttpEntry {
  route: string;
  status: number;
  durationMs: number;
  responseBytes: number;
  sqlCount: number;
  sqlTxCount: number;
  sqlTotalMs: number;
  at: string;
}

interface HttpPerfContext {
  route: string;
  startedAt: number;
  sqlCount: number;
  sqlTxCount: number;
  sqlTotalMs: number;
  sqlMaxMs: number;
}

interface RouteAggregate {
  count: number;
  totalMs: number;
  maxMs: number;
  totalBytes: number;
  totalSqlCount: number;
  totalSqlTxCount: number;
  totalSqlMs: number;
  samples: number[];
}

const als = new AsyncLocalStorage<HttpPerfContext>();
const routes = new Map<string, RouteAggregate>();
let slowQueries: SqlPerfEntry[] = [];
let slowRequests: SlowHttpEntry[] = [];
let totalSqlQueries = 0;
let totalSqlTransactions = 0;
let totalSqlMs = 0;
let startedAtIso = new Date().toISOString();

let runtimeOverride: boolean | null = null;

export function isPerfTelemetryEnabled(): boolean {
  if (runtimeOverride !== null) return runtimeOverride;
  const raw = (process.env.PERF_LOG_ENABLED || '').trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes';
}

export function setPerfTelemetryEnabled(enabled: boolean | null): void {
  runtimeOverride = enabled;
}

function getSlowSqlThresholdMs(): number {
  const n = Number(process.env.PERF_SLOW_SQL_MS);
  return Number.isFinite(n) && n > 0 ? n : 25;
}

function getSlowHttpThresholdMs(): number {
  const n = Number(process.env.PERF_SLOW_HTTP_MS);
  return Number.isFinite(n) && n > 0 ? n : 120;
}

function sanitizeSqlPreview(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim().slice(0, 180);
}

/** Collapses dynamic IDs and slugs so per-endpoint stats group cleanly. */
export function normalizeRouteKey(method: string, rawUrl: string): string {
  const pathname = rawUrl.split('?')[0] || '/';
  const normalized = pathname
    .replace(/\/boards\/(?!cross-links\b|agent\b|from-timelines\b)([^/]+)/, '/boards/:slug')
    .replace(/\/notes\/[^/]+/, '/notes/:id')
    .replace(/\/comments\/[^/]+/, '/comments/:id')
    .replace(/\/likes\/[^/]+/, '/likes/:id')
    .replace(/\/attachments\/[^/]+/, '/attachments/:id')
    .replace(/\/members\/[^/]+/, '/members/:profileId')
    .replace(/\/templates\/[^/]+/, '/templates/:id')
    .replace(/\/runs\/[^/]+/, '/runs/:id')
    .replace(/\/steps\/[^/]+/, '/steps/:id')
    .replace(/\/media\/(?!upload\b|library\b|local\b)[^/]+/, '/media/:id')
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:uuid');
  return `${method.toUpperCase()} ${normalized}`;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

export function recordSqlQueryPerf(sql: string, durationMs: number): void {
  if (!isPerfTelemetryEnabled()) return;
  totalSqlQueries += 1;
  totalSqlMs += durationMs;

  const ctx = als.getStore();
  if (ctx) {
    ctx.sqlCount += 1;
    ctx.sqlTotalMs += durationMs;
    if (durationMs > ctx.sqlMaxMs) ctx.sqlMaxMs = durationMs;
  }

  if (durationMs >= getSlowSqlThresholdMs()) {
    const entry: SqlPerfEntry = {
      sql: sanitizeSqlPreview(sql),
      durationMs: Number(durationMs.toFixed(2)),
      route: ctx?.route ?? null,
      at: new Date().toISOString(),
    };
    slowQueries.push(entry);
    if (slowQueries.length > MAX_SLOW_LOG) slowQueries.shift();
    logger.warn(
      `[SLOW SQL] ${entry.durationMs}ms${entry.route ? ` (${entry.route})` : ''} :: ${entry.sql}`,
    );
  }
}

export function recordSqlTransactionPerf(): void {
  if (!isPerfTelemetryEnabled()) return;
  totalSqlTransactions += 1;
  const ctx = als.getStore();
  if (ctx) {
    ctx.sqlTxCount += 1;
  }
}

export function perfHttpMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!isPerfTelemetryEnabled()) {
    next();
    return;
  }
  const route = normalizeRouteKey(req.method || 'GET', req.originalUrl || req.url || '/');
  if (route.endsWith('/health/perf') || route.endsWith('/health/perf/reset') || route.endsWith('/health/perf/dump')) {
    next();
    return;
  }

  const ctx: HttpPerfContext = {
    route,
    startedAt: performance.now(),
    sqlCount: 0,
    sqlTxCount: 0,
    sqlTotalMs: 0,
    sqlMaxMs: 0,
  };

  let recordedBytes = 0;
  const origEnd = res.end.bind(res);
  res.end = ((chunk?: unknown, ...rest: unknown[]) => {
    if (typeof chunk === 'string') {
      recordedBytes += Buffer.byteLength(chunk);
    } else if (Buffer.isBuffer(chunk)) {
      recordedBytes += chunk.byteLength;
    }
    return (origEnd as (...args: unknown[]) => Response)(chunk, ...rest);
  }) as Response['end'];

  res.on('finish', () => {
    const durationMs = performance.now() - ctx.startedAt;
    const headerLen = Number(res.getHeader('content-length'));
    const responseBytes = Number.isFinite(headerLen) && headerLen > 0 ? headerLen : recordedBytes;

    let agg = routes.get(route);
    if (!agg) {
      agg = {
        count: 0,
        totalMs: 0,
        maxMs: 0,
        totalBytes: 0,
        totalSqlCount: 0,
        totalSqlTxCount: 0,
        totalSqlMs: 0,
        samples: [],
      };
      routes.set(route, agg);
    }
    agg.count += 1;
    agg.totalMs += durationMs;
    if (durationMs > agg.maxMs) agg.maxMs = durationMs;
    agg.totalBytes += responseBytes;
    agg.totalSqlCount += ctx.sqlCount;
    agg.totalSqlTxCount += ctx.sqlTxCount;
    agg.totalSqlMs += ctx.sqlTotalMs;
    agg.samples.push(durationMs);
    if (agg.samples.length > MAX_SAMPLES_PER_ROUTE) agg.samples.shift();

    if (durationMs >= getSlowHttpThresholdMs() || ctx.sqlCount >= 10) {
      const slow: SlowHttpEntry = {
        route,
        status: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
        responseBytes,
        sqlCount: ctx.sqlCount,
        sqlTxCount: ctx.sqlTxCount,
        sqlTotalMs: Number(ctx.sqlTotalMs.toFixed(2)),
        at: new Date().toISOString(),
      };
      slowRequests.push(slow);
      if (slowRequests.length > MAX_SLOW_LOG) slowRequests.shift();
      logger.warn(
        `[SLOW HTTP] ${slow.route} ${slow.status} ${slow.durationMs}ms | bytes=${slow.responseBytes} | sql=${slow.sqlCount} (tx=${slow.sqlTxCount}, ${slow.sqlTotalMs}ms)`,
      );
    }
  });

  als.run(ctx, () => next());
}

export function resetPerfTelemetry(): void {
  routes.clear();
  slowQueries = [];
  slowRequests = [];
  totalSqlQueries = 0;
  totalSqlTransactions = 0;
  totalSqlMs = 0;
  startedAtIso = new Date().toISOString();
}

export function getPerfTelemetrySnapshot() {
  const enabled = isPerfTelemetryEnabled();
  if (!enabled) {
    return {
      enabled: false,
      hint: 'Set PERF_LOG_ENABLED=1 to enable request and SQL performance telemetry.',
    };
  }
  const routeStats = Array.from(routes.entries())
    .map(([route, agg]) => {
      const sorted = [...agg.samples].sort((a, b) => a - b);
      const count = Math.max(1, agg.count);
      return {
        route,
        count: agg.count,
        avgMs: Number((agg.totalMs / count).toFixed(2)),
        p50Ms: percentile(sorted, 50),
        p95Ms: percentile(sorted, 95),
        maxMs: Number(agg.maxMs.toFixed(2)),
        avgBytes: Math.round(agg.totalBytes / count),
        avgSqlCount: Number((agg.totalSqlCount / count).toFixed(2)),
        avgSqlTxCount: Number((agg.totalSqlTxCount / count).toFixed(2)),
        avgSqlMs: Number((agg.totalSqlMs / count).toFixed(2)),
      };
    })
    .sort((a, b) => b.p95Ms - a.p95Ms || b.count - a.count);

  return {
    enabled: true,
    since: startedAtIso,
    thresholds: {
      slowSqlMs: getSlowSqlThresholdMs(),
      slowHttpMs: getSlowHttpThresholdMs(),
    },
    sqlTotals: {
      queries: totalSqlQueries,
      transactions: totalSqlTransactions,
      totalMs: Number(totalSqlMs.toFixed(2)),
      avgMs: totalSqlQueries > 0 ? Number((totalSqlMs / totalSqlQueries).toFixed(2)) : 0,
    },
    routes: routeStats,
    slowRequests: [...slowRequests].reverse(),
    slowQueries: [...slowQueries].reverse(),
  };
}

export function dumpPerfReportToDisk(payload: {
  label?: string;
  url?: string;
  frontend?: unknown;
}): {
  saved: boolean;
  filename?: string;
  filePath?: string;
  reason?: string;
} {
  if (!isPerfTelemetryEnabled()) {
    return { saved: false, reason: 'PERF_LOG_ENABLED is off' };
  }
  const cwd = process.cwd();
  const repoRoot = path.basename(cwd) === 'server' ? path.resolve(cwd, '..') : cwd;
  const dir = path.join(repoRoot, '.verify', 'perf-reports');
  fs.mkdirSync(dir, { recursive: true });

  const now = new Date();
  const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safeLabel = String(payload.label || 'session')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || 'session';
  const filename = `perf-${stamp}-${safeLabel}.json`;
  const filePath = path.join(dir, filename);

  const report = {
    savedAt: now.toISOString(),
    label: safeLabel,
    url: payload.url ?? null,
    frontend: payload.frontend ?? null,
    backend: getPerfTelemetrySnapshot(),
  };
  fs.writeFileSync(filePath, JSON.stringify(report, null, 2), 'utf8');
  logger.log(`[PERF DUMP] Saved combined FE+BE report -> .verify/perf-reports/${filename}`);
  return { saved: true, filename, filePath };
}
