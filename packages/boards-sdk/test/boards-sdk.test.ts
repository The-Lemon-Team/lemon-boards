import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_LIMITS,
  BOARD_STYLE_DARK_VARIANTS,
  BOARD_STYLE_LIGHT_VARIANTS,
  BOARD_STYLE_PRESETS,
  resolveThemeVariant,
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
  BOARD_THEME_PRESETS,
  computeCelestialOrb,
  formatDayMinutes,
  hexRelativeLuminance,
  interpolateDayMinutes,
  resolveDayTimeStyle,
  wrapDayMinutes,
  normalizeBoardMode,
  normalizeFilterPresets,
  normalizeDesktopConfig,
  normalizeFolderSlug,
  normalizeFolderIcon,
  normalizeFolderColor,
  normalizeSimpleBoards,
  classifyLikeCadence,
  BOARD_COMMENT_EMOTION_PRESETS,
  normalizeEmotionEmoji,
  buildCommentSnippet,
  DEFAULT_REACTION_EMOJI,
  BOARD_REACTION_PRESETS,
  normalizeReactionEmoji,
  normalizeNoteGeo,
  parseNoteGeoText,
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
  assert.deepEqual(clampBoardSize(10, 99999), { width: 720, height: BOARD_LIMITS.maxHeight });
  assert.deepEqual(clampBoardSize(99999, 10), { width: BOARD_LIMITS.maxWidth, height: BOARD_LIMITS.minHeight });
});

test('manual stack widgets and multi-tag/exclude filter criteria are normalized', () => {
  const cfg = normalizeDesktopConfig(
    {
      hideNotes: true,
      widgets: [
        {
          id: 'w-manual',
          kind: 'MANUAL_STACK',
          title: 'Идеи UX',
          x: 600,
          y: 500,
          width: 320,
          noteIds: ['n1', 'n2', 'n1', ''],
        },
        {
          id: 'w-filter',
          kind: 'FILTER_STACK',
          title: 'Живой поток',
          x: 1000,
          y: 500,
          width: 320,
          criteria: { tags: ['#news', 'ui'], excludeTags: ['#done', 'archive'] },
        },
        {
          id: 'w-collection',
          kind: 'COLLECTION_STACK',
          title: '📌 Основная',
          x: 1400,
          y: 500,
          width: 320,
          collectionId: 'simple-main',
        },
      ],
    },
    3200,
    2000,
  );
  assert.equal(cfg.widgets.length, 3);
  assert.equal(cfg.widgets[0].kind, 'MANUAL_STACK');
  assert.deepEqual(cfg.widgets[0].noteIds, ['n1', 'n2']);
  assert.deepEqual(cfg.widgets[1].criteria?.tags, ['news', 'ui']);
  assert.deepEqual(cfg.widgets[1].criteria?.excludeTags, ['done', 'archive']);
  assert.equal(cfg.widgets[2].kind, 'COLLECTION_STACK');
  assert.equal(cfg.widgets[2].collectionId, 'simple-main');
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
    posterUrl: '/posters/midnight-cosmos.svg',
  });
  assert.equal(custom.isDark, true);
  assert.equal(custom.cardOpacity, 0.98);
  assert.equal(custom.accent, BOARD_STYLE_PRESETS['midnight-ink'].accent);
  assert.deepEqual(custom.decorations, ['stars']);
  assert.equal(custom.posterUrl, '/posters/midnight-cosmos.svg');

  const broken = normalizeBoardStyle({
    preset: 'unknown' as never,
    gradient: ['x'] as never,
    posterUrl: 'javascript:alert(1)',
  });
  assert.equal(broken.preset, 'pastel-day');
  assert.equal(broken.gradient.length, 3);
  assert.equal(broken.posterUrl, null);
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

test('day-time minutes wrap, format and interpolate along shortest 24h arc', () => {
  assert.equal(wrapDayMinutes(-60), 1380);
  assert.equal(wrapDayMinutes(1440), 0);
  assert.equal(formatDayMinutes(375), '06:15');
  assert.equal(formatDayMinutes(1440), '00:00');

  // 23:00 -> 01:00 crosses midnight forward (+120 min), midpoint is 00:00 (0)
  assert.equal(Math.round(interpolateDayMinutes(23 * 60, 60, 0.5)), 0);
  // 01:00 -> 23:00 crosses midnight backward (-120 min), midpoint is 00:00 (0)
  assert.equal(Math.round(interpolateDayMinutes(60, 23 * 60, 0.5)), 0);
});

test('intermediate day-time themes preserve valid colors and readable contrast across 24h', () => {
  for (const preset of BOARD_THEME_PRESETS) {
    const base = BOARD_STYLE_PRESETS[preset];
    for (const minute of [0, 270, 345, 375, 510, 780, 1050, 1170, 1230, 1275, 1380]) {
      const resolved = resolveDayTimeStyle(base, minute);
      assert.equal(resolved.style.gradient.length, 3);
      for (const hex of [...resolved.style.gradient, resolved.style.accent, resolved.style.cardTint]) {
        assert.match(hex, /^#[0-9A-F]{6}$/);
      }
      const cardLum = hexRelativeLuminance(resolved.style.cardTint);
      assert.equal(resolved.style.isDark, cardLum < 0.36);
    }
  }

  // Pastel-day intermediate check: dawn differs from both midnight and noon
  const pastelBase = BOARD_STYLE_PRESETS['pastel-day'];
  const night = resolveDayTimeStyle(pastelBase, 0);
  const dawn = resolveDayTimeStyle(pastelBase, 375);
  const noon = resolveDayTimeStyle(pastelBase, 780);
  const twilight = resolveDayTimeStyle(pastelBase, 1225);
  assert.equal(night.style.isDark, true);
  assert.equal(dawn.style.isDark, false);
  assert.equal(noon.style.isDark, false);
  assert.notEqual(dawn.style.gradient[0], night.style.gradient[0]);
  assert.notEqual(dawn.style.gradient[0], noon.style.gradient[0]);
  assert.ok(twilight.nightFactor > 0.3 && twilight.nightFactor < 0.9);
});

test('celestial orb morphs smoothly between moon and sun without axis boundary jumps', () => {
  const midnight = computeCelestialOrb(0, 8, 24);
  const preDawn = computeCelestialOrb(479, 8, 24);
  const axisStart = computeCelestialOrb(480, 8, 24);
  const dawnMorph = computeCelestialOrb(360, 8, 24);
  const noon = computeCelestialOrb(780, 8, 24);
  const duskMorph = computeCelestialOrb(1170, 8, 24);
  const night = computeCelestialOrb(1380, 8, 24);

  assert.equal(midnight.moonFactor, 1);
  assert.equal(midnight.isNight, true);
  assert.ok(midnight.starsOpacity > 0.9);

  assert.ok(dawnMorph.moonFactor > 0.1 && dawnMorph.moonFactor < 0.9);
  assert.equal(noon.moonFactor, 0);
  assert.equal(noon.isNight, false);
  assert.equal(noon.sunRaysOpacity, 1);
  assert.equal(noon.starsOpacity, 0);

  assert.ok(duskMorph.moonFactor > 0.1 && duskMorph.moonFactor < 0.9);
  assert.equal(night.moonFactor, 1);
  assert.equal(night.isNight, true);

  // Continuous across 08:00 boundary when startHour=8
  assert.ok(Math.abs(preDawn.leftPct - axisStart.leftPct) < 0.2);
  assert.ok(Math.abs(preDawn.topPct - axisStart.topPct) < 0.5);
});

test('desktop mode, filter presets and desktop widgets normalize cleanly', () => {
  assert.equal(normalizeBoardMode('desktop'), 'DESKTOP');
  assert.equal(normalizeBoardMode('workspace'), 'DESKTOP');

  const presets = normalizeFilterPresets([
    { id: 'drafts', name: 'Черновики', icon: '📝', criteria: { tag: '#draft', favoriteOnly: true } },
    { id: 'drafts', name: 'Duplicate id', criteria: {} },
    { name: '   ' },
  ]);
  assert.equal(presets.length, 1);
  assert.equal(presets[0].criteria.tag, 'draft');
  assert.equal(presets[0].criteria.favoriteOnly, true);

  const defaults = normalizeDesktopConfig(null, 1920, 1080);
  assert.equal(defaults.hideNotes, true);
  assert.equal(defaults.widgets.length, 1);
  assert.equal(defaults.widgets[0].kind, 'ALL_NOTES_STACK');

  const custom = normalizeDesktopConfig(
    {
      hideNotes: true,
      pinnedNoteIds: ['n1', 'n1', ''],
      widgets: [
        { id: 'w1', kind: 'MEDIA_GALLERY', title: 'Медиа', x: 5000, y: 10, width: 300 },
        { id: 'w2', kind: 'UNKNOWN_KIND' },
      ],
    },
    1920,
    1080,
  );
  assert.equal(custom.hideNotes, true);
  assert.deepEqual(custom.pinnedNoteIds, ['n1']);
  assert.equal(custom.widgets.length, 1);
  assert.ok(custom.widgets[0].x <= 1920 && custom.widgets[0].y >= 108);
});

test('board folder helpers normalize slug, icon and color safely', () => {
  assert.equal(normalizeFolderSlug('Работа и проекты'), 'rabota-i-proekty');
  assert.equal(normalizeFolderSlug('!!!'), 'folder');
  assert.equal(normalizeFolderIcon('  🚀  '), '🚀');
  assert.equal(normalizeFolderIcon(''), '📁');
  assert.equal(normalizeFolderColor('#2481cc'), '#2481cc');
  assert.equal(normalizeFolderColor('not-hex'), '#7c3aed');
});

test('simpleBoards normalize defaults, placements, and widgets cleanly', () => {
  const defaults = normalizeSimpleBoards(null, 1920, 1080);
  assert.equal(defaults.length, 1);
  assert.equal(defaults[0].id, 'simple-main');
  assert.equal(defaults[0].widgets.length, 1);

  const custom = normalizeSimpleBoards(
    [
      {
        id: 'ideas',
        title: 'Идеи',
        icon: '💡',
        pinnedNoteIds: ['n1', 'n1'],
        placements: { n1: { x: 9999, y: 10 } },
        widgets: [],
      },
      { id: 'ideas', title: 'Duplicate' },
    ],
    1920,
    1080,
  );
  assert.equal(custom.length, 1);
  assert.deepEqual(custom[0].pinnedNoteIds, ['n1']);
  assert.ok(custom[0].placements.n1.x <= 1920 && custom[0].placements.n1.y >= 108);
  assert.equal(custom[0].widgets.length, 0);
});

test('classifyLikeCadence categorizes daily, weekly, persistent, recurring, once and none accurately', () => {
  assert.equal(classifyLikeCadence([], 0).cadence, 'none');
  assert.equal(classifyLikeCadence(['2026-11-01'], 1).cadence, 'once');
  assert.equal(classifyLikeCadence(['2026-11-01', '2026-11-01'], 2).cadence, 'once');
  assert.equal(classifyLikeCadence(['2026-11-01', '2026-11-02', '2026-11-03'], 3).cadence, 'daily');
  assert.equal(classifyLikeCadence(['2026-11-01', '2026-11-08', '2026-11-15'], 3).cadence, 'weekly');
  assert.equal(classifyLikeCadence(['2026-11-01', '2026-11-25'], 2).cadence, 'persistent');
  assert.equal(classifyLikeCadence(['2026-11-01', '2026-11-04'], 2).cadence, 'recurring');

  const topBoard = normalizeSimpleBoards([
    {
      id: 'top',
      title: 'Топ идей',
      icon: '🏆',
      pinnedNoteIds: ['n1'],
      placements: {},
      widgets: [{ id: 'w-top', kind: 'TOP_LIKED_STACK', title: 'Топ', x: 500, y: 400, width: 320 }],
    },
  ]);
  assert.equal(topBoard[0].widgets[0].kind, 'TOP_LIKED_STACK');
});

test('normalizeReactionEmoji handles presets, custom emojis, and filter criteria', () => {
  assert.equal(DEFAULT_REACTION_EMOJI, '❤️');
  assert.ok(BOARD_REACTION_PRESETS.includes('👎'));
  assert.ok(BOARD_REACTION_PRESETS.includes('🔥'));
  assert.equal(normalizeReactionEmoji(), '❤️');
  assert.equal(normalizeReactionEmoji('   '), '❤️');
  assert.equal(normalizeReactionEmoji(' 👍 '), '👍');
  assert.equal(normalizeReactionEmoji('🤝'), '🤝');

  const presets = normalizeFilterPresets([
    { id: 'fire', name: 'Огонь', criteria: { reactionEmoji: ' 🔥 ' } },
    { id: 'empty', name: 'Пусто', criteria: { reactionEmoji: '   ' } },
  ]);
  assert.equal(presets[0].criteria.reactionEmoji, '🔥');
  assert.equal(presets[1].criteria.reactionEmoji, undefined);
});

test('comments & emotions helpers normalize emojis and build compact snippets', () => {
  assert.ok(BOARD_COMMENT_EMOTION_PRESETS.length >= 8);
  assert.ok(BOARD_COMMENT_EMOTION_PRESETS.includes('😊'));
  assert.ok(BOARD_COMMENT_EMOTION_PRESETS.includes('🔥'));
  assert.equal(normalizeEmotionEmoji(null), null);
  assert.equal(normalizeEmotionEmoji('   '), null);
  assert.equal(normalizeEmotionEmoji('  🔥  '), '🔥');
  assert.equal(normalizeEmotionEmoji('💡✨'), '💡✨');
  assert.equal(buildCommentSnippet('  Привет,\n   мир!  '), 'Привет, мир!');
  assert.equal(buildCommentSnippet('a'.repeat(150), 20), `${'a'.repeat(19)}…`);
});

test('resolveThemeVariant keeps preset and scenery across light/dark modes for all 7 themes', () => {
  assert.ok(BOARD_THEME_PRESETS.includes('cyberpunk-neon'));
  assert.ok(BOARD_THEME_PRESETS.includes('deep-cosmos'));

  for (const preset of BOARD_THEME_PRESETS) {
    assert.ok(BOARD_STYLE_LIGHT_VARIANTS[preset], `light variant missing for ${preset}`);
    assert.ok(BOARD_STYLE_DARK_VARIANTS[preset], `dark variant missing for ${preset}`);

    const base = { ...BOARD_STYLE_PRESETS[preset], posterUrl: '/posters/custom.svg' };
    const dark = resolveThemeVariant(base, true);
    const light = resolveThemeVariant(base, false);

    assert.equal(dark.preset, preset);
    assert.equal(dark.isDark, true);
    assert.equal(dark.posterUrl, '/posters/custom.svg');

    assert.equal(light.preset, preset);
    assert.equal(light.isDark, false);
    assert.equal(light.posterUrl, '/posters/custom.svg');
  }
});

test('note geo coordinates normalize, validate bounds, and parse inline markers', () => {
  assert.equal(normalizeBoardMode('globe'), 'GLOBE');
  assert.equal(normalizeBoardMode('earth'), 'GLOBE');

  assert.deepEqual(normalizeNoteGeo({ lat: 55.7558123, lon: 37.6173, label: '  Москва  ', country: ' Россия ' }), {
    lat: 55.75581,
    lon: 37.6173,
    label: 'Москва',
    country: 'Россия',
  });
  assert.equal(normalizeNoteGeo({ lat: 95, lon: 10 }), null);
  assert.equal(normalizeNoteGeo({ lat: 10, lon: -190 }), null);
  assert.equal(normalizeNoteGeo({ lat: Number.NaN, lon: 0 }), null);
  assert.equal(normalizeNoteGeo(null), null);

  assert.deepEqual(parseNoteGeoText('Поездка @geo(35.6762, 139.6503, Токио) осенью'), {
    lat: 35.6762,
    lon: 139.6503,
    label: 'Токио',
    country: null,
  });
  assert.deepEqual(parseNoteGeoText('48.8566, 2.3522'), {
    lat: 48.8566,
    lon: 2.3522,
    label: null,
    country: null,
  });
  assert.equal(parseNoteGeoText('обычный текст без координат'), null);
});
