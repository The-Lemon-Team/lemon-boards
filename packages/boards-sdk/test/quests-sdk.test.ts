import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CANONICAL_PREDICTOR_TOPICS,
  computeHabitStats,
  computeRunProgress,
  getIsoWeekStart,
  normalizeDesktopConfig,
  shiftDateKey,
} from '../src';

test('CANONICAL_PREDICTOR_TOPICS contains all 11 unique topics', () => {
  assert.equal(CANONICAL_PREDICTOR_TOPICS.length, 11);
  const ids = new Set(CANONICAL_PREDICTOR_TOPICS.map((t) => t.topicId));
  assert.equal(ids.size, 11);
});

test('shiftDateKey and getIsoWeekStart handle week and month boundaries', () => {
  assert.equal(shiftDateKey('2026-12-20', 1), '2026-12-21');
  assert.equal(shiftDateKey('2026-12-31', 1), '2027-01-01');
  // 2026-12-20 is Sunday -> ISO week starts Monday 2026-12-14
  assert.equal(getIsoWeekStart('2026-12-20'), '2026-12-14');
  assert.equal(getIsoWeekStart('2026-12-14'), '2026-12-14');
});

test('computeRunProgress counts DONE/SKIPPED, NEEDS_REVIEW, and DELEGATED', () => {
  const progress = computeRunProgress([
    { status: 'DONE' },
    { status: 'SKIPPED' },
    { status: 'NEEDS_REVIEW' },
    { status: 'DELEGATED' },
    { status: 'OPEN' },
  ]);
  assert.equal(progress.total, 5);
  assert.equal(progress.completed, 2);
  assert.equal(progress.needsReview, 1);
  assert.equal(progress.delegated, 1);
  assert.equal(progress.percent, 40);
});

test('computeHabitStats computes soft weekly streak without premature mid-week reset', () => {
  // Reference day: Wednesday 2026-12-16 (week starts 2026-12-14)
  // Week -2 (2026-11-30): 4 days -> goal met
  // Week -1 (2026-12-07): 5 days -> goal met
  // Current week (2026-12-14): 2 days so far -> not yet met, must preserve streak = 2!
  const completed = [
    '2026-11-30', '2026-12-01', '2026-12-03', '2026-12-05',
    '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-11', '2026-12-13',
    '2026-12-14', '2026-12-16',
  ];
  const stats = computeHabitStats(completed, 4, '2026-12-16');
  assert.equal(stats.weekCompletedCount, 2);
  assert.equal(stats.weekGoalMet, false);
  assert.equal(stats.currentWeeklyStreak, 2);
  assert.equal(stats.bestWeeklyStreak, 2);
  assert.equal(stats.weekDays.length, 7);
  assert.equal(stats.weekDays[2].isToday, true);

  // When current week hits target (4 days), streak increments to 3
  const statsMet = computeHabitStats(
    [...completed, '2026-12-15', '2026-12-17'],
    4,
    '2026-12-17',
  );
  assert.equal(statsMet.weekGoalMet, true);
  assert.equal(statsMet.currentWeeklyStreak, 3);
  assert.equal(statsMet.bestWeeklyStreak, 3);
  assert.equal(statsMet.trend, 'UP');
});

test('normalizeDesktopConfig accepts the 3 quest widget kinds and preserves questTemplateIds', () => {
  const cfg = normalizeDesktopConfig({
    hideNotes: false,
    pinnedNoteIds: [],
    widgets: [
      { id: 'w-routine', kind: 'QUEST_ROUTINE', title: 'Рутина', x: 300, y: 300, width: 360 },
      {
        id: 'w-check',
        kind: 'QUEST_CHECKLIST',
        title: 'Predictor',
        x: 700,
        y: 300,
        width: 400,
        questTemplateIds: ['tpl-1', 'tpl-2'],
      },
      { id: 'w-habit', kind: 'QUEST_HABIT_TREND', title: 'Привычки', x: 1100, y: 300, width: 360 },
    ],
  });
  assert.equal(cfg.widgets.length, 3);
  assert.equal(cfg.widgets[0].kind, 'QUEST_ROUTINE');
  assert.deepEqual(cfg.widgets[1].questTemplateIds, ['tpl-1', 'tpl-2']);
  assert.equal(cfg.widgets[2].kind, 'QUEST_HABIT_TREND');
});
