import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as http from 'node:http';
import { AddressInfo } from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import { BoardsSeedService } from '../src/boards/boards.seed.service';
import { MediaIntegrationService } from '../src/integrations/media-integration.service';
import { SeedMediaService } from '../src/seed-media/seed-media.service';

test('BoardsSeedService restores seed media even when boards already exist', async () => {
  const prevMediaDir = process.env.LEMON_BOARDS_MEDIA_DIR;
  const tmpMediaDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lemon-boards-seed-unit-'));
  process.env.LEMON_BOARDS_MEDIA_DIR = tmpMediaDir;

  const media = new MediaIntegrationService();
  try {
    const seedMedia = new SeedMediaService(media);
    const fakeDb = { isAvailable: true } as never;
    const fakeRepo = { countBoards: async () => 5 } as never;
    let createBoardCalled = false;
    const fakeBoards = {
      createBoard: async () => {
        createBoardCalled = true;
      },
    } as never;
    const fakeNotes = {} as never;

    const service = new BoardsSeedService(fakeDb, fakeRepo, fakeBoards, fakeNotes, seedMedia);
    await service.onModuleInit();

    assert.equal(createBoardCalled, false);
    const svgStat = await fs.stat(path.join(tmpMediaDir, 'lemon-boards-demo.svg'));
    const wavStat = await fs.stat(path.join(tmpMediaDir, 'lemon-boards-ambient.wav'));
    assert.ok(svgStat.isFile() && svgStat.size > 0);
    assert.ok(wavStat.isFile() && wavStat.size > 0);
  } finally {
    media.onModuleDestroy();
    if (prevMediaDir === undefined) delete process.env.LEMON_BOARDS_MEDIA_DIR;
    else process.env.LEMON_BOARDS_MEDIA_DIR = prevMediaDir;
    await fs.rm(tmpMediaDir, { recursive: true, force: true });
  }
});

test('MediaIntegrationService.fetchProxyFile refreshes Media Hub auth token after 401', async () => {
  let loginCount = 0;
  let mediaRequests = 0;

  const server = http.createServer((req, res) => {
    if (req.url === '/api/auth/login' && req.method === 'POST') {
      loginCount += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          accessToken: `token-${loginCount}`,
          admin: { username: 'admin', role: 'ADMIN' },
        }),
      );
      return;
    }

    if (req.url === '/api/media/asset-1/file' && req.method === 'GET') {
      mediaRequests += 1;
      if (req.headers.authorization === 'Bearer token-1') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'expired' }));
        return;
      }
      if (req.headers.authorization === 'Bearer token-2') {
        res.writeHead(200, { 'Content-Type': 'image/png' });
        res.end(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
        return;
      }
      res.writeHead(403);
      res.end();
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;

  const prevUrl = process.env.LEMON_MEDIA_HUB_URL;
  const prevUser = process.env.LEMON_MEDIA_HUB_USERNAME;
  const prevPass = process.env.LEMON_MEDIA_HUB_PASSWORD;
  process.env.LEMON_MEDIA_HUB_URL = `http://127.0.0.1:${port}`;
  process.env.LEMON_MEDIA_HUB_USERNAME = 'admin';
  process.env.LEMON_MEDIA_HUB_PASSWORD = 'secret';

  const media = new MediaIntegrationService();
  try {
    const result = await media.fetchProxyFile('asset-1', {});
    assert.ok(result, 'expected proxy response after re-authentication');
    assert.equal(result.fellBack, false);
    assert.equal(result.upstream.status, 200);
    const bytes = Buffer.from(await result.upstream.arrayBuffer());
    assert.deepEqual(bytes, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    assert.equal(loginCount, 2);
    assert.equal(mediaRequests, 2);
  } finally {
    media.onModuleDestroy();
    if (prevUrl === undefined) delete process.env.LEMON_MEDIA_HUB_URL;
    else process.env.LEMON_MEDIA_HUB_URL = prevUrl;
    if (prevUser === undefined) delete process.env.LEMON_MEDIA_HUB_USERNAME;
    else process.env.LEMON_MEDIA_HUB_USERNAME = prevUser;
    if (prevPass === undefined) delete process.env.LEMON_MEDIA_HUB_PASSWORD;
    else process.env.LEMON_MEDIA_HUB_PASSWORD = prevPass;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('MediaIntegrationService.fetchProxyFile falls back to /file when /file/thumb 404s and works when auth fails', async () => {
  const requestedPaths: string[] = [];

  const server = http.createServer((req, res) => {
    requestedPaths.push(req.url || '');
    if (req.url === '/api/auth/login' && req.method === 'POST') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'bad credentials' }));
      return;
    }
    if (req.url === '/api/media/asset-2/file/thumb' && req.method === 'GET') {
      res.writeHead(404);
      res.end();
      return;
    }
    if (req.url === '/api/media/asset-2/file' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'image/webp' });
      res.end(Buffer.from([0x52, 0x49, 0x46, 0x46]));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;

  const prevUrl = process.env.LEMON_MEDIA_HUB_URL;
  const prevUser = process.env.LEMON_MEDIA_HUB_USERNAME;
  const prevPass = process.env.LEMON_MEDIA_HUB_PASSWORD;
  process.env.LEMON_MEDIA_HUB_URL = `http://127.0.0.1:${port}`;
  process.env.LEMON_MEDIA_HUB_USERNAME = 'admin';
  process.env.LEMON_MEDIA_HUB_PASSWORD = 'wrong';

  const media = new MediaIntegrationService();
  try {
    const result = await media.fetchProxyFile('asset-2', { variant: 'thumb' });
    assert.ok(result, 'expected fallback to original /file when /file/thumb returns 404');
    assert.equal(result.fellBack, true);
    assert.equal(result.upstream.status, 200);
    const bytes = Buffer.from(await result.upstream.arrayBuffer());
    assert.deepEqual(bytes, Buffer.from([0x52, 0x49, 0x46, 0x46]));
    assert.ok(requestedPaths.includes('/api/media/asset-2/file/thumb'));
    assert.ok(requestedPaths.includes('/api/media/asset-2/file'));
  } finally {
    media.onModuleDestroy();
    if (prevUrl === undefined) delete process.env.LEMON_MEDIA_HUB_URL;
    else process.env.LEMON_MEDIA_HUB_URL = prevUrl;
    if (prevUser === undefined) delete process.env.LEMON_MEDIA_HUB_USERNAME;
    else process.env.LEMON_MEDIA_HUB_USERNAME = prevUser;
    if (prevPass === undefined) delete process.env.LEMON_MEDIA_HUB_PASSWORD;
    else process.env.LEMON_MEDIA_HUB_PASSWORD = prevPass;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
