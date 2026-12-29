import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyArtifactTouch,
  BARON_SCOUT_PIPELINE,
  buildArtifactParadoxSummary,
  buildBaronFlatListSummary,
  buildReverseTimeForecast,
  composeSyzygyPrism,
  computeArtifactEntropy,
  computeHeroEvolutionDrift,
  COUNTER_TIME_ORDER_ACTORS,
  createLivingArtifact,
  evaluateAntipodeConsolidation,
  evaluateGaeaBassOscillation,
  evaluateHermesArtifactAuction,
  EXPOSITION_EPOCH_TIMELINE,
  HERO_5D_BASELINE_T0,
  HERO_STYLE_POLARITIES,
  harvestSubArtifact,
  markArtifactAsMonument,
  measurePoseidonDistillation,
  redirectOverkillWithJung,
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

  // Professor enters in DARK "Гневный теоретик" mode during hands-off friction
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
  assert.match(summary.headline, /Гневный теоретик/);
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

test('GEN-71 Alchemy Constellation polarities and Alexey x Nick 2x2 Diagonal Antipode Law', () => {
  assert.equal(HERO_STYLE_POLARITIES['actor-alexey']?.lightSide.name, 'Шуточный монах полёта');
  assert.equal(HERO_STYLE_POLARITIES['actor-starleader']?.lightSide.name, 'Алхимик тёплых аур');
  assert.equal(HERO_STYLE_POLARITIES['actor-starleader']?.darkSide.name, 'Растворяющийся капитан');
  assert.equal(HERO_STYLE_POLARITIES['actor-yunosha']?.darkSide.name, 'Невидимка за Тёмным Буддой');
  assert.equal(HERO_STYLE_POLARITIES['actor-buddha']?.darkSide.name, 'Монах под гнётом веселья');

  const hiddenEngine = evaluateAntipodeConsolidation('LIGHT', 'DARK');
  assert.equal(hiddenEngine.consolidated, true);
  assert.equal(hiddenEngine.mode, 'HIDDEN_ENGINE');

  const chaotic = evaluateAntipodeConsolidation('DARK', 'LIGHT');
  assert.equal(chaotic.consolidated, true);
  assert.equal(chaotic.mode, 'CHAOTIC_BREAKDOWN');

  assert.equal(evaluateAntipodeConsolidation('LIGHT', 'LIGHT').consolidated, false);
  assert.equal(evaluateAntipodeConsolidation('DARK', 'DARK').consolidated, false);
});

test('GEN-71 Hermes 4D polarities, stale-artifact auction, and BanHammer Overkill alert', () => {
  assert.equal(HERO_STYLE_POLARITIES['actor-hermes']?.lightSide.name, 'Юный вестник реликвий');
  assert.equal(HERO_STYLE_POLARITIES['actor-hermes']?.darkSide.name, '4D-Ревизор с БанХаммером');

  const art = createLivingArtifact({
    boardId: 'board-lemon-universe',
    collectionId: 'col-2026',
    projectSlug: 'proxy-working',
    title: 'Реликвия Proxy-Working & Флаги',
    lore: 'Старый козырь Миллиардера.',
    significance: 'Торг Гермеса для программистов.',
    originActorId: 'actor-hades',
    originPolarity: 'LIGHT',
    originDate: '2026-12-20T10:00:00.000Z',
  });

  const active = evaluateHermesArtifactAuction(art, '2026-12-21T10:00:00.000Z', 3);
  assert.equal(active.verdict, 'RELIC_TRANSMUTATION_READY');

  const stale = evaluateHermesArtifactAuction(art, '2026-12-26T10:00:00.000Z', 3);
  assert.equal(stale.verdict, 'FOR_SALE_BY_HERMES');

  const overkilled = applyArtifactTouch(art, {
    actorId: 'actor-hermes',
    polarity: 'DARK',
    touchKind: 'COUNTER_IMPULSE',
    reaction: '🔨',
    comment: 'Глобальный бан прокси — срочная переквалификация идеи!',
    counterSource: 'PREDICTOR_WORLD',
    timestamp: '2026-12-27T10:00:00.000Z',
  });
  const ban = evaluateHermesArtifactAuction(overkilled, '2026-12-27T12:00:00.000Z', 3);
  assert.equal(ban.verdict, 'BANHAMMER_OVERKILL_ALERT');
});

test('GEN-71 Poseidon Water Mirror, Alchemical Distillation, and School of Course', () => {
  assert.equal(HERO_STYLE_POLARITIES['actor-poseidon']?.lightSide.name, 'Санта чистой дистилляции');
  assert.equal(HERO_STYLE_POLARITIES['actor-poseidon']?.darkSide.name, 'Строгий мастер чекина');

  const crystal = measurePoseidonDistillation(
    'Очень длинное и запутанное объяснение идеи в четыре строки,\nкоторое пытается рассказать всё сразу,\nдобавляет лишние библиотеки и воду,\nи теряет главный вектор смысла.',
    'Один предмет, один вектор: проверь текущую библиотеку на прочность.',
  );
  assert.equal(crystal.mirrorState, 'DISTILLED_CRYSTAL');
  assert.ok(crystal.compressionPercent >= 30);

  const storm = measurePoseidonDistillation(
    'Короткий вектор.',
    'Строка один\nСтрока два\nСтрока три с лишним шумом и раздутым потоком текста.',
  );
  assert.equal(storm.mirrorState, 'STORM_OVERFLOW');
});

test('GEN-71 Yuka Aphrodite polarities and Counter-Time Order mirror worst-case forecast', () => {
  assert.equal(HERO_STYLE_POLARITIES['actor-yuka']?.lightSide.name, 'Афродита забытых сокровищ');
  assert.equal(HERO_STYLE_POLARITIES['actor-yuka']?.darkSide.name, 'Искусительница тайных троп');
  assert.ok(COUNTER_TIME_ORDER_ACTORS.includes('actor-yuka'));
  assert.ok(COUNTER_TIME_ORDER_ACTORS.includes('actor-hermes'));
  assert.ok(COUNTER_TIME_ORDER_ACTORS.includes('actor-nick'));
  assert.ok(COUNTER_TIME_ORDER_ACTORS.includes('actor-yunosha'));
  assert.ok(COUNTER_TIME_ORDER_ACTORS.includes('actor-neurobi'));

  const forecast = buildReverseTimeForecast('Proxy-Working & Флаги', 82, 'подсветка козыря Миллиардера');
  assert.equal(forecast.optimisticScore, 82);
  assert.equal(forecast.mirrorPessimisticScore, 18);
  assert.match(forecast.yukaTensionWithAnsy, /Анси/);
});

test('GEN-71 Gaea Mother Earth polarities and Bass String oscillation trigger', () => {
  assert.equal(HERO_STYLE_POLARITIES['actor-gaea']?.lightSide.name, 'Все-обогатитель урожая');
  assert.equal(HERO_STYLE_POLARITIES['actor-gaea']?.darkSide.name, 'Слепая земная селекция');

  const fwd = evaluateGaeaBassOscillation(23, 27);
  assert.equal(fwd.direction, 'FORWARD_INITIATIVE');
  assert.equal(fwd.initiativeTriggered, true);
  assert.equal(fwd.polarityActive, 'LIGHT');

  const rev = evaluateGaeaBassOscillation(27, 25);
  assert.equal(rev.direction, 'REVERSE_INITIATIVE');
  assert.equal(rev.initiativeTriggered, true);
  assert.equal(rev.polarityActive, 'DARK');

  const flat = evaluateGaeaBassOscillation(25, 25);
  assert.equal(flat.direction, 'FLAT_SILENCE');
  assert.equal(flat.initiativeTriggered, false);
});

test('GEN-71 Sarah (Dark Alisa) shoulder-chakra mantle polarities', () => {
  assert.equal(HERO_STYLE_POLARITIES['actor-sarah']?.lightSide.name, 'Величественная заводила-улучшатель');
  assert.equal(HERO_STYLE_POLARITIES['actor-sarah']?.darkSide.name, 'Согласие на малое');
  assert.match(HERO_STYLE_POLARITIES['actor-sarah']?.wearableItem ?? '', /плащ/i);
});

test('GEN-71 Jasmine & Parvati polarities and 5 Exposition Epochs timeline', () => {
  assert.equal(HERO_STYLE_POLARITIES['actor-jasmine']?.lightSide.name, 'Зодчая полуцифровых статуй');
  assert.equal(HERO_STYLE_POLARITIES['actor-parvati']?.lightSide.name, 'Богиня танца и слияния');
  assert.equal(EXPOSITION_EPOCH_TIMELINE.length, 5);
  assert.equal(EXPOSITION_EPOCH_TIMELINE[0].epoch, 'DANCE');
  assert.equal(EXPOSITION_EPOCH_TIMELINE[3].epoch, 'HYBRID_STATUE');
  assert.equal(EXPOSITION_EPOCH_TIMELINE[4].epoch, 'GOD_GESTURE_UI');
});

test('GEN-71 Akin (Professor apprentice) zero-friction & strategic wait polarities', () => {
  assert.equal(
    HERO_STYLE_POLARITIES['actor-akin']?.lightSide.name,
    'Хранитель инкремента («Только улучшаем»)',
  );
  assert.equal(
    HERO_STYLE_POLARITIES['actor-akin']?.darkSide.name,
    'Мастер стратегического выжидания',
  );
});

test('GEN-71 Elf-Worker (Hyper-Hermes) & Okatsiya (Second Dark Alisa) polarities', () => {
  assert.match(HERO_STYLE_POLARITIES['actor-elf-worker']?.lightSide.name ?? '', /Самоуверенность/);
  assert.match(HERO_STYLE_POLARITIES['actor-elf-worker']?.darkSide.name ?? '', /Самоуверенность/);
  assert.equal(HERO_STYLE_POLARITIES['actor-okatsiya']?.lightSide.name, 'Пророк смены ракурса');
  assert.match(HERO_STYLE_POLARITIES['actor-okatsiya']?.darkSide.name ?? '', /Ожидание провала/);
});

test('GEN-71 Hakasi modular monolith & total system warmth polarities', () => {
  assert.equal(HERO_STYLE_POLARITIES['actor-hakasi']?.lightSide.name, 'Зодчая модульного монолита');
  assert.equal(HERO_STYLE_POLARITIES['actor-hakasi']?.darkSide.name, 'Гравитация поглощения');
});

test('GEN-71 Baron (30th hero) territory scouting pipeline & flat causal lists', () => {
  assert.equal(
    HERO_STYLE_POLARITIES['actor-baron']?.lightSide.name,
    'Разведчик-гастроном плоских списков',
  );
  assert.equal(BARON_SCOUT_PIPELINE.length, 6);
  const summary = buildBaronFlatListSummary([
    {
      actionDone: 'Нанесли 12 кафе Алексеевской на карту',
      outcomeExpected: 'Живая гастро-разведка для продвижения Анси',
      verdict: 'KEEP_BEST',
      comment: 'Сильная точка входа в город',
    },
    {
      actionDone: 'Сложный 3D-фильтр меню',
      outcomeExpected: 'Перегруз интерфейса',
      verdict: 'DROP_WORST',
      comment: 'Нарушает плоский список Баррона',
    },
  ]);
  assert.equal(summary.keptCount, 1);
  assert.equal(summary.droppedCount, 1);
  assert.match(summary.flatChecklist[0], /Сделали:.*Получаем:/);
});

test('GEN-71 Carl Jung polarities and Overkill escape-path redirect (feed-app -> lemon-watchers)', () => {
  assert.equal(HERO_STYLE_POLARITIES['actor-jung']?.lightSide.name, 'Картограф канона и тайных путей');
  assert.equal(HERO_STYLE_POLARITIES['actor-jung']?.darkSide.name, 'Догматик единственных констант');

  const feedApp = createLivingArtifact({
    boardId: 'board-lemon-universe',
    collectionId: 'col-2026',
    projectSlug: 'feed-app',
    title: 'Feed-App (погребённый козырь)',
    lore: 'Исходный агрегатор лент.',
    significance: 'Выжил через отходной путь lemon-watchers.',
    originActorId: 'actor-arni',
    originPolarity: 'DARK',
  });
  const overkilled = applyArtifactTouch(feedApp, {
    actorId: 'actor-hermes',
    polarity: 'DARK',
    touchKind: 'COUNTER_IMPULSE',
    reaction: '🔨',
    comment: 'Поглощение старой архитектуры feed-app.',
    counterSource: 'INTERNAL_OVERKILL',
  });
  const redirect = redirectOverkillWithJung(
    overkilled,
    'Самобытность полезного потока новостей',
    'lemon-watchers',
  );
  assert.equal(redirect.emergentNicheSlug, 'lemon-watchers');
  assert.match(redirect.escapePathHeadline, /lemon-watchers/);
});

test('GEN-71 Ganesh (Guardian Chameleon & Master of Living Currency) polarities', () => {
  assert.equal(
    HERO_STYLE_POLARITIES['actor-ganesh']?.lightSide.name,
    'Хранитель путников и живой валюты',
  );
  assert.equal(HERO_STYLE_POLARITIES['actor-ganesh']?.darkSide.name, 'Красный клеймитель стен');
});

test('GEN-71 Switchy (Underdog defender & Stasis switch) polarities', () => {
  assert.equal(
    HERO_STYLE_POLARITIES['actor-switchy']?.lightSide.name,
    'Страж олдскульных андердогов',
  );
  assert.equal(HERO_STYLE_POLARITIES['actor-switchy']?.darkSide.name, 'Тумблер жёсткого анабиоза');
});

test('GEN-71 Orc-Worker (Scout & Minefield Sapper) polarities', () => {
  assert.equal(
    HERO_STYLE_POLARITIES['actor-orc-worker']?.lightSide.name,
    'Разведчик-сапёр («Готов ко всему»)',
  );
  assert.equal(
    HERO_STYLE_POLARITIES['actor-orc-worker']?.darkSide.name,
    'Тяжёлая поступь («Сломать всё появлением»)',
  );
});

test('GEN-71 Dario Barmoley (Shinigami · Air · Atomic Token Decomposition) polarities', () => {
  assert.match(HERO_STYLE_POLARITIES['actor-shinigami']?.displayName ?? '', /Дарио Бармолей/);
  assert.equal(
    HERO_STYLE_POLARITIES['actor-shinigami']?.lightSide.name,
    'Воздушный архитектор атомов',
  );
  assert.match(HERO_STYLE_POLARITIES['actor-shinigami']?.darkSide.name ?? '', /Перефразируйте/);
});

test('GEN-71 JM Joint (36th hero — Local Ships, Grunge & Hands-in-Earth) completes full 36-hero pantheon', () => {
  assert.match(HERO_STYLE_POLARITIES['actor-jm-joint']?.lightSide.name ?? '', /мира будущего/);
  assert.match(HERO_STYLE_POLARITIES['actor-jm-joint']?.darkSide.name ?? '', /Хватит планировать/);
});

test('GEN-71 Kzhali (37th hero — Local Adventurer, Herbs/Mushrooms & Mother Earth Guide) polarities', () => {
  assert.equal(
    HERO_STYLE_POLARITIES['actor-kzhali']?.lightSide.name,
    'Проводник Матери Земли по урожаю',
  );
  assert.equal(HERO_STYLE_POLARITIES['actor-kzhali']?.darkSide.name, 'Он слишком много знает');
});

test('GEN-71 SmartBotanik (38th hero — Introverted Seedling Lab & Ogorod 2027) polarities', () => {
  assert.equal(
    HERO_STYLE_POLARITIES['actor-smart-botanik']?.lightSide.name,
    'Всё растёт и благоухает',
  );
  assert.equal(
    HERO_STYLE_POLARITIES['actor-smart-botanik']?.darkSide.name,
    'Засидевшийся на нажитом',
  );
  assert.equal(Object.keys(HERO_STYLE_POLARITIES).length, 38);
});

test('GEN-71 5D T0 baseline parity across all 38 heroes & live evolution drift engine', () => {
  const styleKeys = Object.keys(HERO_STYLE_POLARITIES).sort();
  const base5DKeys = Object.keys(HERO_5D_BASELINE_T0).sort();
  assert.deepEqual(base5DKeys, styleKeys, 'Every styled hero must have a frozen 5D T0 profile');
  assert.equal(base5DKeys.length, 38);

  // Professor Reason recalibration check
  const prof = HERO_5D_BASELINE_T0['actor-professor'];
  assert.equal(prof.primaryProfession, 'SYNTHESIZER');
  assert.ok(prof.coordsT0.z >= 70);

  const easyDrift = computeHeroEvolutionDrift('actor-easy', {
    tasksTotal: 24,
    tasksDone: 8,
    leadershipRate: 0.5,
    reviewRate: 0,
    towerBreadth: 2,
    polarityBalance: 0,
    gapInterestRatio: 0.227,
    hadesInfluencePercent: 8,
    territories: ['genesis', 'air', 'lemon-heroes', 'deploy', 'roadmap-2027'],
  });
  assert.equal(easyDrift.baselineT0.primaryProfession, 'ENGINEER');
  assert.ok(easyDrift.liveCoords.x >= -100 && easyDrift.liveCoords.x <= 100);
  assert.ok(easyDrift.driftSummary.length > 10);
});
