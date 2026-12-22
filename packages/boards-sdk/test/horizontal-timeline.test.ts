import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BoardNoteView,
  axisDateKeyAtRatio,
  buildHorizontalRetroLayout,
  getMilestoneBadge,
  isMilestoneNote,
  seasonRangeForDate,
  shiftAnchorDateByHorizon,
} from '../src';

function makeNote(id: string, dateKey: string, extra: Partial<BoardNoteView> = {}): BoardNoteView {
  return {
    id,
    boardId: 'board-1',
    x: 100,
    y: 100,
    zIndex: 1,
    width: 240,
    style: 'MESSAGE',
    title: `Note ${id}`,
    semanticType: 'action',
    moodEmoji: null,
    dateKey,
    time: '12:00',
    timeMinutes: 720,
    actorId: null,
    actorName: 'Author',
    actorAvatar: null,
    actorAccent: null,
    actorTitle: null,
    subActorId: null,
    subActorName: null,
    subActorAvatar: null,
    workstationUser: null,
    authorProfileId: null,
    authorProfileName: null,
    content: `Content ${id}`,
    statusEmoji: null,
    accentColor: 'lemon',
    hasPin: false,
    isPinned: false,
    pinnedAt: null,
    isFavorite: false,
    favoritedAt: null,
    isPinnedToHero: false,
    likesCount: 0,
    likedDaysCount: 0,
    firstLikedAt: null,
    lastLikedAt: null,
    likeCadence: 'none',
    likeActorsPreview: [],
    reactionsSummary: [],
    commentsCount: 0,
    lastCommentAt: null,
    commentsPreview: [],
    tags: [],
    linkTitle: null,
    linkUrl: null,
    media: [],
    todoItems: [],
    todoStats: { total: 0, completed: 0, pending: 0, percent: 0 },
    eventAt: null,
    replyToNoteId: null,
    replyToAuthorName: null,
    replyToTextSnippet: null,
    weather: null,
    worldMoment: null,
    geo: null,
    sharedWithGroup: false,
    crossRefs: [],
    externalRef: null,
    seasonsNoteId: null,
    seasonsSyncedAt: null,
    timelinesNoteId: null,
    timelinesSyncedAt: null,
    origin: 'NATIVE',
    source: null,
    occurredAt: `${dateKey}T12:00:00+03:00`,
    hiddenAt: null,
    isEditable: true,
    createdAt: `${dateKey}T09:00:00.000Z`,
    updatedAt: `${dateKey}T09:00:00.000Z`,
    ...extra,
  };
}

test('isMilestoneNote & getMilestoneBadge detect tags, pins and favorites', () => {
  assert.equal(isMilestoneNote({ isPinned: false, isFavorite: false, tags: [] }), false);
  assert.equal(getMilestoneBadge({ isPinned: false, isFavorite: false, tags: [] }), null);

  assert.equal(isMilestoneNote({ isPinned: true, isFavorite: false, tags: [] }), true);
  assert.equal(getMilestoneBadge({ isPinned: true, isFavorite: false, tags: [] }), '📌 Важно');

  assert.equal(isMilestoneNote({ isPinned: false, isFavorite: true, tags: [] }), true);
  assert.equal(getMilestoneBadge({ isPinned: false, isFavorite: true, tags: [] }), '⭐ Избр.');

  assert.equal(getMilestoneBadge({ isPinned: true, isFavorite: false, tags: ['#release'] }), '🚀 Релиз');
  assert.equal(getMilestoneBadge({ isPinned: false, isFavorite: false, tags: ['infra'] }), '🖥️ Инфра');
  assert.equal(getMilestoneBadge({ isPinned: false, isFavorite: false, tags: ['platform'] }), '🧩 Платформа');
  assert.equal(getMilestoneBadge({ isPinned: false, isFavorite: false, tags: ['era'] }), '✨ Эпоха');
  assert.equal(getMilestoneBadge({ isPinned: false, isFavorite: false, tags: ['mvp'] }), '🏆 Веха');
});

test('seasonRangeForDate handles all seasons and leap year February', () => {
  const spring = seasonRangeForDate('2026-04-12');
  assert.equal(spring.seasonId, 'spring');
  assert.equal(spring.startKey, '2026-03-01');
  assert.equal(spring.endKey, '2026-05-31');

  const summer = seasonRangeForDate('2026-07-26');
  assert.equal(summer.seasonId, 'summer');
  assert.equal(summer.startKey, '2026-06-01');
  assert.equal(summer.endKey, '2026-08-31');

  const autumn = seasonRangeForDate('2026-11-15');
  assert.equal(autumn.seasonId, 'autumn');
  assert.equal(autumn.startKey, '2026-09-01');
  assert.equal(autumn.endKey, '2026-11-30');

  const winterJan = seasonRangeForDate('2026-01-10');
  assert.equal(winterJan.seasonId, 'winter');
  assert.equal(winterJan.startKey, '2025-12-01');
  assert.equal(winterJan.endKey, '2026-02-28');

  const winterDecLeap = seasonRangeForDate('2027-12-05');
  assert.equal(winterDecLeap.seasonId, 'winter');
  assert.equal(winterDecLeap.startKey, '2027-12-01');
  assert.equal(winterDecLeap.endKey, '2028-02-29');
});

test('shiftAnchorDateByHorizon shifts day, month, season and year accurately', () => {
  assert.equal(shiftAnchorDateByHorizon('day', '2026-07-26', 1), '2026-07-27');
  assert.equal(shiftAnchorDateByHorizon('month', '2026-01-31', 1), '2026-02-28');
  assert.equal(shiftAnchorDateByHorizon('season', '2026-01-15', 1), '2026-04-15');
  assert.equal(shiftAnchorDateByHorizon('year', '2026-11-06', -1), '2025-11-06');
});

test('axisDateKeyAtRatio maps ratio boundaries to exact dates', () => {
  assert.equal(axisDateKeyAtRatio('year', '2026-06-01', 0), '2026-01-01');
  assert.equal(axisDateKeyAtRatio('year', '2026-06-01', 1), '2026-12-31');
  assert.equal(axisDateKeyAtRatio('month', '2026-07-10', 0), '2026-07-01');
  assert.equal(axisDateKeyAtRatio('month', '2026-07-10', 0.5), '2026-07-16');
  assert.equal(axisDateKeyAtRatio('month', '2026-07-10', 1), '2026-07-31');
});

test('buildHorizontalRetroLayout prioritizes milestones, filters milestonesOnly, detects peaks and sets drill targets', () => {
  const notes = [
    makeNote('regular-1', '2026-11-06', { timeMinutes: 540 }),
    makeNote('milestone-1', '2026-11-06', { timeMinutes: 900, tags: ['release'], isPinned: true }),
    makeNote('regular-2', '2026-11-07', { timeMinutes: 600 }),
    makeNote('regular-3', '2026-11-08', { timeMinutes: 660 }),
    makeNote('other-month', '2026-07-26', { tags: ['milestone'] }),
    makeNote('hidden-note', '2026-11-06', { hiddenAt: '2026-11-06T12:00:00Z' }),
  ];

  const yearLayout = buildHorizontalRetroLayout(notes, 'year', '2026-06-01', {
    scale: 'wide',
    displayStyle: 'beacons',
  });

  assert.equal(yearLayout.milestoneCount, 2);
  assert.equal(yearLayout.notes.length, 5);
  assert.ok(yearLayout.peakCount >= 1);
  assert.equal(yearLayout.ticks.length, 12);
  assert.deepEqual(yearLayout.ticks[10].drillTarget, { horizon: 'month', dateKey: '2026-11-01' });

  const novCluster = yearLayout.clusters.find((c) => c.notes.some((n) => n.id === 'milestone-1'));
  assert.ok(novCluster);
  assert.equal(novCluster.isMilestone, true);
  assert.equal(novCluster.notes[0].id, 'milestone-1');
  assert.equal(novCluster.milestoneBadge, '🚀 Релиз');

  const milestonesOnly = buildHorizontalRetroLayout(notes, 'year', '2026-06-01', {
    scale: 'wide',
    displayStyle: 'beacons',
    milestonesOnly: true,
  });
  assert.equal(milestonesOnly.milestoneCount, 2);
  assert.equal(milestonesOnly.notes.length, 2);

  const monthLayout = buildHorizontalRetroLayout(notes, 'month', '2026-11-10', {
    scale: 'wide',
    displayStyle: 'cards',
  });
  assert.equal(monthLayout.notes.length, 4);
  assert.equal(monthLayout.ticks[0].drillTarget?.horizon, 'day');
  assert.equal(monthLayout.ticks[0].drillTarget?.dateKey, '2026-11-01');
  assert.ok(monthLayout.densityBars.some((b) => b.isPeak));
});
