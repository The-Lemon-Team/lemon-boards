import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyArtifactTouch,
  buildArtifactParadoxSummary,
  composeSyzygyPrism,
  computeArtifactEntropy,
  createLivingArtifact,
  harvestSubArtifact,
  markArtifactAsMonument,
  synthesizeMetaArtifact,
} from '../src';

test('Living Artifact grows paradoxical LIGHT/DARK layers from hero positions and transitions to Monument + Entropy Takeover', () => {
  const t0 = '2026-12-01T10:00:00.000Z';
  let art = createLivingArtifact({
    boardId: 'board-lemon-universe',
    collectionId: 'col-monuments-2026',
    projectSlug: 'smart-botanik',
    title: 'Памятник Smart Botanik',
    lore: 'Первый комплексный эксперимент мониторинга растений.',
    significance: 'Собрал лендинг и IoT-контур воедино.',
    originActorId: 'actor-arni',
    originPolarity: 'LIGHT', // Ковбой
    conceptTier: 'ARCHITECTURE',
    originDate: t0,
    tags: ['smart-botanik', 'iot'],
  });

  assert.equal(art.visualLayers.length, 1);
  assert.equal(art.visualLayers[0].styleName, 'Ковбой');
  assert.equal(art.driftHash, null);

  // Professor enters in DARK "Скряга" mode during budget/audit squeeze
  art = applyArtifactTouch(art, {
    actorId: 'actor-professor',
    polarity: 'DARK',
    touchKind: 'REVISIT',
    reaction: 'skeptic',
    comment: 'Урезал лишние контейнеры, повесил замок на бюджет',
    timestamp: '2026-12-03T12:00:00.000Z',
  });
  // Alisa enters in DARK "Проклятие компании" QA audit mode
  art = applyArtifactTouch(art, {
    actorId: 'actor-alisa',
    polarity: 'DARK',
    touchKind: 'REVISIT',
    reaction: 'challenge',
    comment: 'Вернула лендинг на доработку адаптива',
    timestamp: '2026-12-04T15:00:00.000Z',
  });
  // Ansy shines in LIGHT "Звезда проекта" mode at release!
  art = applyArtifactTouch(art, {
    actorId: 'actor-ansy',
    polarity: 'LIGHT',
    touchKind: 'CONSOLIDATE',
    reaction: 'proud',
    comment: 'Упаковала витрину и подготовила релиз!',
    timestamp: '2026-12-06T18:00:00.000Z',
  });

  // Project ships -> becomes symbolic Monument
  art = markArtifactAsMonument(art, '2026-12-07T09:00:00.000Z');
  assert.equal(art.lifecyclePhase, 'RELEASE_MONUMENT');

  const summary = buildArtifactParadoxSummary(art);
  assert.equal(summary.lightCount, 2);
  assert.equal(summary.darkCount, 2);
  assert.ok(summary.paradoxIndex >= 85, `Expected high paradoxIndex, got ${summary.paradoxIndex}`);
  assert.match(summary.headline, /Ковбой/);
  assert.match(summary.headline, /Скряга/);
  assert.match(summary.headline, /Проклятие компании/);
  assert.match(summary.headline, /Звезда проекта/);

  // 20 days later without origin refresh -> entropy rises -> DORMANT -> Entropy Takeover!
  const entropy = computeArtifactEntropy(art, '2026-12-27T10:00:00.000Z', 14);
  assert.equal(entropy.isDormant, true);
  assert.ok(entropy.entropyScore >= 70);

  // ConceptTier barrier: SURFACE takeover cannot directly overtake ARCHITECTURE
  assert.throws(
    () =>
      applyArtifactTouch(art, {
        actorId: 'actor-berkhoven',
        polarity: 'DARK',
        touchKind: 'TAKEOVER',
        incomingConceptTier: 'SURFACE',
        reaction: 'troll',
        comment: 'Просто поменял кнопку',
      }),
    /Cannot overtake ARCHITECTURE/i,
  );

  // Entropy Claim succeeds naturally when curator is away
  const overtaken = applyArtifactTouch(art, {
    actorId: 'actor-hades',
    polarity: 'LIGHT',
    touchKind: 'ENTROPY_CLAIM',
    reaction: 'consolidate',
    comment: 'Прикарманил поддержку памятника по энтропии — готов собирать урожай!',
    timestamp: '2026-12-28T08:00:00.000Z',
  });
  assert.equal(overtaken.lifecyclePhase, 'ENTROPY_TAKEOVER');
  assert.equal(overtaken.dominantActorId, 'actor-hades');
  assert.equal(overtaken.state, 'HARVEST_READY');
  assert.ok(overtaken.driftHash?.startsWith('adr-'));

  // Harvest creates linked Sub-Artifact preserving root lineage
  const sub = harvestSubArtifact(overtaken, {
    title: 'Smart Botanik ESP32 Pump Branch',
    initiatorActorId: 'actor-hades',
    initiatorPolarity: 'LIGHT',
    timestamp: '2026-12-28T08:05:00.000Z',
  });
  assert.equal(sub.parentArtifactId, overtaken.id);
  assert.ok(sub.tags.includes(`root-actor:${art.originActorId}`));
});

test('Grand Merge ("Тихий Синтез Аида") unites artifacts across towers into a SYNTHESIS Meta-Artifact', () => {
  const a1 = createLivingArtifact({
    boardId: 'board-tower-air',
    collectionId: 'col-2026',
    title: 'Projectarium Port Shield',
    lore: 'Порты и манифесты.',
    significance: 'Единый реестр.',
    originActorId: 'actor-easy',
    originPolarity: 'LIGHT',
    originDate: '2026-12-10T10:00:00.000Z',
  });
  const a2 = createLivingArtifact({
    boardId: 'board-tower-fire',
    collectionId: 'col-2026',
    title: 'Lemon Quick Embeddable',
    lore: 'Быстрый чат с флагами.',
    significance: 'Ноль трения.',
    originActorId: 'actor-ansy',
    originPolarity: 'LIGHT',
    originDate: '2026-12-12T10:00:00.000Z',
  });

  const meta = synthesizeMetaArtifact([a1, a2], {
    boardId: 'board-lemon-universe',
    collectionId: 'col-synthesis',
    title: 'Единый контур Quick Feedback & Mini-Vercel',
    lore: 'Аид тихо объединил созревшие идеи Воздуха и Огня в одно простое решение.',
    significance: 'Сдвигает спящих проказников и консолидирует все башни.',
    synthesizerActorId: 'actor-hades',
    synthesizerPolarity: 'LIGHT',
    timestamp: '2026-12-28T08:10:00.000Z',
  });

  assert.equal(meta.state, 'SYNTHESIZED');
  assert.equal(meta.conceptTier, 'SYNTHESIS');
  assert.deepEqual(meta.mergedFromIds, [a1.id, a2.id]);
  assert.equal(meta.visualLayers.length, 3);
});

test('Syzygy Cross-Prism equips unisex hero wearables (Easy in Arni hat/coat <=> Arni with Easy cyber-arm)', () => {
  const easyViaArni = composeSyzygyPrism('actor-easy', 'actor-arni', 'DARK');
  assert.ok(easyViaArni.syzygyHash.startsWith('syz-'));
  assert.equal(easyViaArni.prismStyleName, 'Отшельник');
  assert.match(easyViaArni.equippedWearable, /шляпа и длинное пальто/i);

  const arniViaEasy = composeSyzygyPrism('actor-arni', 'actor-easy', 'LIGHT');
  assert.ok(arniViaEasy.syzygyHash.startsWith('syz-'));
  assert.equal(arniViaEasy.prismStyleName, 'Архитектор-первопроходец');
  assert.match(arniViaEasy.equippedWearable, /Кибер-рука Изи/i);
  assert.notEqual(easyViaArni.syzygyHash, arniViaEasy.syzygyHash);
});
