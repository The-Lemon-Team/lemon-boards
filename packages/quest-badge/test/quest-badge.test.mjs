import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchInternalQuestMatches } from '../dist/index.js';

test('fetchInternalQuestMatches makes zero requests when enabled=false', async () => {
  let called = 0;
  const res = await fetchInternalQuestMatches({
    enabled: false,
    system: 'predictor',
    entityId: 'topic_autonomous_swe',
    apiBase: 'http://127.0.0.1:3060/api',
    fetchImpl: async () => {
      called += 1;
      throw new Error('must not be called');
    },
  });
  assert.equal(called, 0);
  assert.deepEqual(res, []);
});

test('fetchInternalQuestMatches returns [] silently when API is offline', async () => {
  const res = await fetchInternalQuestMatches({
    enabled: true,
    system: 'predictor',
    entityId: 'topic_autonomous_swe',
    apiBase: 'http://127.0.0.1:9/api',
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  assert.deepEqual(res, []);
});

test('fetchInternalQuestMatches parses matched quest pill payload', async () => {
  const res = await fetchInternalQuestMatches({
    enabled: true,
    system: 'predictor',
    entityId: 'topic_autonomous_swe',
    dateKey: '2026-12-20',
    apiBase: 'http://127.0.0.1:3060/api/',
    fetchImpl: async (url) => {
      assert.equal(
        String(url),
        'http://127.0.0.1:3060/api/quests/internal/by-entity?system=predictor&entityId=topic_autonomous_swe&date=2026-12-20',
      );
      return new Response(
        JSON.stringify({
          matches: [
            {
              boardId: 'b1',
              boardSlug: 'daily',
              boardTitle: 'Daily',
              templateId: 't1',
              questTitle: 'Predictor',
              questKind: 'CHECKLIST',
              runId: 'r1',
              dateKey: '2026-12-20',
              stepId: 'topic_autonomous_swe',
              stepTitle: 'Autonomous SWE',
              status: 'OPEN',
              executionMode: 'MANUAL',
              progress: { total: 11, completed: 2, needsReview: 0, delegated: 0, percent: 18 },
              openUrlPath: '/boards/daily?mode=quests&date=2026-12-20',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].progress.completed, 2);
});
