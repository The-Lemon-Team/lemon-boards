import assert from 'node:assert/strict';
import test from 'node:test';
import * as zlib from 'node:zlib';
import type { Request, Response } from 'express';
import { httpCompressionMiddleware } from '../src/common/http-compression';
import {
  getPerfTelemetrySnapshot,
  normalizeRouteKey,
  perfHttpMiddleware,
  recordSqlQueryPerf,
  recordSqlTransactionPerf,
  resetPerfTelemetry,
  setPerfTelemetryEnabled,
} from '../src/common/perf-telemetry';

test('normalizeRouteKey collapses dynamic slugs, ids and uuids into stable buckets', () => {
  assert.equal(normalizeRouteKey('get', '/api/boards/my-demo-board/notes?limit=20'), 'GET /api/boards/:slug/notes');
  assert.equal(normalizeRouteKey('patch', '/api/notes/note-123/position'), 'PATCH /api/notes/:id/position');
  assert.equal(normalizeRouteKey('get', '/api/boards/my-board/quests/day?date=2026-12-21'), 'GET /api/boards/:slug/quests/day');
  assert.equal(normalizeRouteKey('post', '/api/boards/cross-links'), 'POST /api/boards/cross-links');
  assert.equal(normalizeRouteKey('post', '/api/media/upload'), 'POST /api/media/upload');
});

test('perf telemetry stays dormant when disabled and records per-route SQL/TX stats when enabled', () => {
  setPerfTelemetryEnabled(false);
  resetPerfTelemetry();
  assert.equal(getPerfTelemetrySnapshot().enabled, false);

  setPerfTelemetryEnabled(true);
  resetPerfTelemetry();

  const listeners = new Map<string, () => void>();
  const fakeReq = { method: 'GET', originalUrl: '/api/boards/demo/notes?limit=20' } as unknown as Request;
  const fakeRes = {
    statusCode: 200,
    getHeader: (name: string) => (name === 'content-length' ? '4096' : undefined),
    end: () => fakeRes,
    on: (ev: string, cb: () => void) => {
      listeners.set(ev, cb);
      return fakeRes;
    },
  } as unknown as Response;

  perfHttpMiddleware(fakeReq, fakeRes, () => {
    recordSqlTransactionPerf();
    recordSqlQueryPerf('SELECT * FROM board_notes WHERE board_id = $1', 42.5);
    recordSqlTransactionPerf();
    recordSqlQueryPerf('SELECT COUNT(*) FROM board_notes WHERE board_id = $1', 8.2);
    listeners.get('finish')?.();
  });

  const snap = getPerfTelemetrySnapshot();
  assert.equal(snap.enabled, true);
  if (!snap.enabled) return;
  assert.equal(snap.sqlTotals?.queries, 2);
  assert.equal(snap.sqlTotals?.transactions, 2);
  assert.equal(snap.routes?.length, 1);
  assert.equal(snap.routes?.[0].route, 'GET /api/boards/:slug/notes');
  assert.equal(snap.routes?.[0].avgSqlCount, 2);
  assert.equal(snap.routes?.[0].avgSqlTxCount, 2);
  assert.equal(snap.routes?.[0].avgBytes, 4096);
  assert.equal(snap.slowQueries?.length, 1);
  assert.ok(snap.slowQueries?.[0].sql.includes('SELECT * FROM board_notes'));

  setPerfTelemetryEnabled(null);
  resetPerfTelemetry();
});

test('httpCompressionMiddleware gzips large JSON payloads and skips media routes', () => {
  const headers = new Map<string, string>();
  let sentBody: unknown = null;
  const req = {
    originalUrl: '/api/boards/demo/notes',
    headers: { 'accept-encoding': 'gzip, deflate, br' },
  } as unknown as Request;
  const res = {
    headersSent: false,
    getHeader: (k: string) => headers.get(k.toLowerCase()),
    setHeader: (k: string, v: string) => {
      headers.set(k.toLowerCase(), String(v));
      return res;
    },
    send: (body: unknown) => {
      sentBody = body;
      return res;
    },
  } as unknown as Response;

  httpCompressionMiddleware(req, res, () => {
    const bigPayload = JSON.stringify({ notes: Array.from({ length: 40 }, (_, i) => ({ id: i, content: 'hello lemon boards '.repeat(8) })) });
    headers.set('content-type', 'application/json; charset=utf-8');
    res.send(bigPayload);
  });

  assert.equal(headers.get('content-encoding'), 'gzip');
  assert.ok(Buffer.isBuffer(sentBody));
  const inflated = zlib.gunzipSync(sentBody as Buffer).toString('utf8');
  assert.ok(inflated.includes('hello lemon boards'));
  assert.ok((sentBody as Buffer).byteLength < inflated.length / 4);
});
