import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_LIMITS,
  BOARD_STYLE_PRESETS,
  clampBoardSize,
  clampNotePosition,
  computeTodoProgress,
  normalizeBoardSlug,
  normalizeBoardStyle,
  normalizePrivacy,
  normalizeTags,
  normalizeWorkstationUser,
  withSlugSuffix,
  canManageBoardMembers,
  canPostToBoard,
  canViewBoard,
  isAgentAccessBlocked,
  canPinNotes,
  mediaKindFromMime,
  seasonsFeedSlugForBoard,
  normalizeTowerElement,
  NOTE_STYLES,
  normalizeNoteStyle,
  boardIntegrationMode,
  buildSeasonsFeedUrl,
  buildTimelinesBoardUrl,
  parseTimelinesBoardRef,
  isTimelineBoard,
  normalizeBoardKind,
} from '../src';

test('note anchors are clamped into the bounded canvas', () => {
  const inside = clampNotePosition({ x: 640, y: 480, boardWidth: 1920, boardHeight: 1080 });
  assert.deepEqual(inside, { x: 640, y: 480 });

  const topLeft = clampNotePosition({ x: -500, y: -500, boardWidth: 1920, boardHeight: 1080 });
  assert.ok(topLeft.x >= BOARD_LIMITS.marginX);
  assert.ok(topLeft.y >= BOARD_LIMITS.marginY + 80);

  const bottomRight = clampNotePosition({ x: 99999, y: 99999, boardWidth: 1920, boardHeight: 1080 });
  assert.equal(bottomRight.x, 1920 - Math.max(BOARD_LIMITS.marginX, BOARD_LIMITS.defaultNoteWidth / 2));
  assert.equal(bottomRight.y, 1080 - BOARD_LIMITS.marginY - BOARD_LIMITS.pinStem);

  const nan = clampNotePosition({ x: Number.NaN, y: Number.NaN, boardWidth: 1920, boardHeight: 1080 });
  assert.ok(Number.isFinite(nan.x) && Number.isFinite(nan.y));
});

test('board sizes are clamped to supported bounds', () => {
  assert.deepEqual(clampBoardSize(undefined, undefined), { width: 1920, height: 1080 });
  assert.deepEqual(clampBoardSize(10, 99999), { width: 720, height: 2400 });
});

test('board slug transliterates Russian titles and stays unique-friendly', () => {
  assert.equal(normalizeBoardSlug('Рабочая доска · Идеи'), 'rabochaya-doska-idei');
  assert.equal(normalizeBoardSlug('  🍋 Lemon  Boards  '), 'lemon-boards');
  assert.equal(normalizeBoardSlug('!!!'), 'board');
  assert.equal(withSlugSuffix('ideas', 1), 'ideas');
  assert.equal(withSlugSuffix('ideas', 2), 'ideas-2');
});

test('workstations accept PC/ПК spellings and fall back safely', () => {
  assert.equal(normalizeWorkstationUser('PC-1'), 'ПК-1');
  assert.equal(normalizeWorkstationUser('пк2'), 'ПК-2');
  assert.equal(normalizeWorkstationUser('ПК 3'), 'ПК-3');
  assert.equal(normalizeWorkstationUser('PC-9'), null);
  assert.equal(normalizeWorkstationUser(null), null);
});

test('tags are normalized, hash-stripped, deduped and capped', () => {
  assert.deepEqual(normalizeTags(['#Идеи', ' идеи ', 'Задачи', '']), ['Идеи', 'Задачи']);
  assert.equal(normalizeTags(Array.from({ length: 20 }, (_, i) => `tag-${i}`)).length, 12);
  assert.deepEqual(normalizeTags('a,b,a'), ['a', 'b']);
});

test('todo progress computes percent and pending count', () => {
  assert.deepEqual(computeTodoProgress([]), { total: 0, completed: 0, pending: 0, percent: 0 });
  assert.deepEqual(
    computeTodoProgress([{ completed: true }, { completed: false }, { completed: true }]),
    { total: 3, completed: 2, pending: 1, percent: 67 },
  );
});

test('theme presets are complete and custom styles are sanitized', () => {
  for (const preset of Object.values(BOARD_STYLE_PRESETS)) {
    assert.equal(preset.gradient.length, 3);
    assert.match(preset.accent, /^#/);
  }
  const custom = normalizeBoardStyle({
    preset: 'midnight-ink',
    gradient: ['#000000', '#111111', '#222222'] as [string, string, string],
    pattern: 'stars',
    cardOpacity: 5,
    accent: 'not-a-color',
    decorations: ['stars', 'bogus' as never],
  });
  assert.equal(custom.isDark, true);
  assert.equal(custom.cardOpacity, 0.98);
  assert.equal(custom.accent, BOARD_STYLE_PRESETS['midnight-ink'].accent);
  assert.deepEqual(custom.decorations, ['stars']);

  const broken = normalizeBoardStyle({ preset: 'unknown' as never, gradient: ['x'] as never });
  assert.equal(broken.preset, 'pastel-day');
  assert.equal(broken.gradient.length, 3);
});

test('privacy contour: private boards require membership; public boards do not', () => {
  const members = [
    { boardId: 'b1', profileId: 'member-1', role: 'MEMBER' as const, canPost: true, canPin: true },
    { boardId: 'b1', profileId: 'viewer-1', role: 'VIEWER' as const, canPost: false, canPin: false },
    { boardId: 'b1', profileId: 'editor-1', role: 'EDITOR' as const, canPost: true, canPin: true },
  ];
  const privateBoard = { id: 'b1', privacy: 'PRIVATE' as const, allowAgents: true, ownerProfileId: 'owner-1' };

  assert.equal(canViewBoard(privateBoard, 'stranger', members), false);
  assert.equal(canViewBoard(privateBoard, 'member-1', members), true);
  assert.equal(canViewBoard(privateBoard, 'owner-1', members), true);
  assert.equal(canViewBoard(privateBoard, null, members), false);
  assert.equal(canPostToBoard(privateBoard, 'member-1', members), true);
  assert.equal(canPostToBoard(privateBoard, 'viewer-1', members), false);
  assert.equal(canPostToBoard(privateBoard, 'stranger', members), false);
  assert.equal(canManageBoardMembers(privateBoard, 'member-1', members), false);
  assert.equal(canManageBoardMembers(privateBoard, 'editor-1', members), true);

  const publicBoard = { id: 'b2', privacy: 'PUBLIC' as const, allowAgents: true, ownerProfileId: 'owner-1' };
  assert.equal(canViewBoard(publicBoard, 'stranger', []), true);
  assert.equal(canPostToBoard(publicBoard, 'stranger', []), true);
  assert.equal(canPostToBoard(publicBoard, null, []), false);
  assert.equal(canPinNotes(publicBoard, 'stranger', []), true);
});

test('allowAgents=false closes the board for MCP, agents, tokens and admin bypass', () => {
  const board = { id: 'b1', privacy: 'PUBLIC' as const, allowAgents: false, ownerProfileId: 'owner-1' };
  assert.equal(isAgentAccessBlocked(board, { isMcp: true }), true);
  assert.equal(isAgentAccessBlocked(board, { isAgent: true }), true);
  assert.equal(isAgentAccessBlocked(board, { isTokenAuth: true }), true);
  assert.equal(isAgentAccessBlocked(board, { isAdmin: true }), true);
  assert.equal(isAgentAccessBlocked(board, { isAdmin: false }), false);
  assert.equal(canViewBoard(board, 'owner-1', [], { isMcp: true }), false);
  assert.equal(canPostToBoard(board, 'owner-1', [], { isAgent: true }), false);
  assert.equal(canManageBoardMembers(board, 'owner-1', [], { isTokenAuth: true }), false);
  assert.equal(canViewBoard(board, 'owner-1', [], {}), true);

  const open = { ...board, allowAgents: true };
  assert.equal(isAgentAccessBlocked(open, { isMcp: true }), false);
  assert.equal(canPostToBoard(open, 'owner-1', [], { isMcp: true }), true);
});

test('media kinds, seasons feed slugs and tower normalization', () => {
  assert.equal(mediaKindFromMime('image/png'), 'IMAGE');
  assert.equal(mediaKindFromMime('audio/mpeg'), 'AUDIO');
  assert.equal(mediaKindFromMime('video/mp4'), 'VIDEO');
  assert.equal(mediaKindFromMime('application/pdf'), 'DOCUMENT');
  assert.equal(seasonsFeedSlugForBoard('ideas'), 'boards-ideas');
  assert.equal(normalizeTowerElement('fire'), 'FIRE');
  assert.equal(normalizeTowerElement('sky'), null);
  assert.equal(normalizePrivacy('public'), 'PUBLIC');
  assert.equal(normalizePrivacy('secret'), 'PRIVATE');
});

test('idea and calendar note styles are recognized and normalized', () => {
  assert.equal(normalizeNoteStyle('idea'), 'IDEA');
  assert.equal(normalizeNoteStyle('CALENDAR'), 'CALENDAR');
  assert.equal(normalizeNoteStyle('unknown'), 'MESSAGE');
  assert.equal(NOTE_STYLES.length, 9);
  assert.ok(NOTE_STYLES.includes('IDEA'));
  assert.ok(NOTE_STYLES.includes('CALENDAR'));
});

test('board integrations: standalone, Seasons, TimeLines and pass-through modes', () => {
  assert.equal(boardIntegrationMode({ seasonsEnabled: true }), 'SEASONS');
  assert.equal(boardIntegrationMode({ seasonsEnabled: false, timelinesEnabled: true }), 'TIMELINES');
  assert.equal(
    boardIntegrationMode({ seasonsEnabled: true, timelinesEnabled: true }),
    'TIMELINES_SEASONS',
  );
  assert.equal(boardIntegrationMode({ seasonsEnabled: false, timelinesEnabled: false }), 'NONE');
  assert.equal(
    buildSeasonsFeedUrl('http://127.0.0.1:3001/', 'boards-ideas'),
    'http://127.0.0.1:3001/all/boards-ideas',
  );
  assert.equal(
    buildTimelinesBoardUrl('http://127.0.0.1:3010/', 'boards-ideas'),
    'http://127.0.0.1:3010/timelines/boards-ideas',
  );
  assert.equal(buildTimelinesBoardUrl('http://127.0.0.1:3010', ''), null);
});

test('timeline board kind: mode, normalization and link parsing', () => {
  assert.equal(boardIntegrationMode({ boardKind: 'TIMELINE' }), 'TIMELINES');
  assert.equal(
    boardIntegrationMode({ boardKind: 'TIMELINE', seasonsEnabled: true, timelinesEnabled: false }),
    'TIMELINES',
  );
  assert.equal(boardIntegrationMode({ boardKind: 'CANVAS', seasonsEnabled: false }), 'NONE');

  assert.equal(normalizeBoardKind('TIMELINE'), 'TIMELINE');
  assert.equal(normalizeBoardKind('canvas'), 'CANVAS');
  assert.equal(normalizeBoardKind(null), 'CANVAS');
  assert.equal(isTimelineBoard({ boardKind: 'TIMELINE' }), true);
  assert.equal(isTimelineBoard({ boardKind: 'CANVAS' }), false);

  assert.equal(
    parseTimelinesBoardRef('http://127.0.0.1:4210/timelines/coding-sessions'),
    'coding-sessions',
  );
  assert.equal(
    parseTimelinesBoardRef('http://127.0.0.1:3010/api/timelines/boards/board-coding-sessions'),
    'board-coding-sessions',
  );
  assert.equal(parseTimelinesBoardRef('http://127.0.0.1:4210/timelines/coding-sessions?x=1#y'), 'coding-sessions');
  assert.equal(parseTimelinesBoardRef('timelines/coding-sessions'), 'coding-sessions');
  assert.equal(parseTimelinesBoardRef('  coding-sessions  '), 'coding-sessions');
  assert.equal(parseTimelinesBoardRef('board-coding-sessions'), 'board-coding-sessions');
  assert.equal(parseTimelinesBoardRef('https://example.com/other/path'), null);
  assert.equal(parseTimelinesBoardRef('http://127.0.0.1:4210/timelines'), null);
  assert.equal(parseTimelinesBoardRef('not a ref!'), null);
  assert.equal(parseTimelinesBoardRef(''), null);
});
