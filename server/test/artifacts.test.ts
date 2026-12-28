import test from 'node:test';
import assert from 'node:assert/strict';
import { RequestIdentity } from '@lemon/boards-sdk';
import { ArtifactsRepository } from '../src/artifacts/artifacts.repository';
import { ArtifactsService } from '../src/artifacts/artifacts.service';
import { DatabaseService } from '../src/database/database.service';
import { BOARDS_MCP_TOOLS, BoardsMcpExecutor } from '../src/mcp/boards-mcp.executor';

const AGENT_IDENTITY: RequestIdentity = {
  profileId: 'a7e49c10-9100-4b22-a811-9000a6e17001',
  profileName: 'AI Agents',
  profileType: 'AGENT',
  isAdmin: false,
  isAgent: true,
  viaToken: true,
};

function createArtifactsFixture() {
  const db = new DatabaseService();
  const repo = new ArtifactsRepository(db);
  const service = new ArtifactsService(repo, db);
  const mcp = new BoardsMcpExecutor(
    {} as any,
    {} as any,
    {} as any,
    undefined,
    undefined,
    undefined,
    service,
  );
  return { service, mcp };
}

test('Living Artifacts service & MCP: LIGHT/DARK layers, Monument, Entropy Claim, Harvest, Grand Merge & Hero Contour', async () => {
  const { service, mcp } = createArtifactsFixture();

  const toolNames = BOARDS_MCP_TOOLS.map((t) => t.name);
  for (const expected of [
    'boards_list_artifacts',
    'boards_create_artifact',
    'boards_touch_artifact',
    'boards_harvest_artifact',
    'boards_synthesize_artifacts',
    'boards_get_hero_artifact_contour',
  ]) {
    assert.ok(toolNames.includes(expected), `Missing MCP tool ${expected}`);
  }

  const styles = service.listHeroStylePolarities();
  assert.ok(styles.some((s) => s.actorId === 'actor-arni' && s.lightSide.name === 'Ковбой' && s.darkSide.name === 'Отшельник'));
  assert.ok(styles.some((s) => s.actorId === 'actor-alisa' && s.lightSide.name === 'Душа компании' && s.darkSide.name === 'Проклятие компании'));

  // 1. Create Living Artifact via MCP
  const art1 = (await mcp.executeTool(
    'boards_create_artifact',
    {
      slug: 'lemon-universe',
      collectionId: 'col-monuments-2026',
      projectSlug: 'smart-botanik',
      title: 'Памятник Smart Botanik',
      lore: 'Первый комплексный IoT и лендинг-эксперимент.',
      significance: 'Точка опоры для огородного сезона 2027.',
      originActorId: 'actor-arni',
      originPolarity: 'LIGHT',
      conceptTier: 'ARCHITECTURE',
      tags: ['smart-botanik', 'iot'],
    },
    AGENT_IDENTITY,
  )) as any;

  assert.equal(art1.visualLayers.length, 1);
  assert.equal(art1.visualLayers[0].styleName, 'Ковбой');

  // 2. Touch with Professor DARK (Скряга) and Ansy LIGHT (Звезда проекта) via MCP
  await mcp.executeTool(
    'boards_touch_artifact',
    {
      artifactId: art1.id,
      actorId: 'actor-professor',
      polarity: 'DARK',
      touchKind: 'REVISIT',
      reaction: 'skeptic',
      comment: 'Проверил смету и повесил замок скряги',
    },
    AGENT_IDENTITY,
  );
  const touched = (await mcp.executeTool(
    'boards_touch_artifact',
    {
      artifactId: art1.id,
      actorId: 'actor-ansy',
      polarity: 'LIGHT',
      touchKind: 'CONSOLIDATE',
      reaction: 'proud',
      comment: 'Звезда релиза: всё готово к показу!',
    },
    AGENT_IDENTITY,
  )) as any;

  assert.equal(touched.visualLayers.length, 3);
  assert.ok(touched.paradoxSummary.paradoxIndex > 50);

  // 3. Mark as Monument & Entropy Claim by Hades
  const monument = await service.markAsMonument(art1.id, AGENT_IDENTITY);
  assert.equal(monument.lifecyclePhase, 'RELEASE_MONUMENT');

  const claimed = (await mcp.executeTool(
    'boards_touch_artifact',
    {
      artifactId: art1.id,
      actorId: 'actor-hades',
      polarity: 'LIGHT',
      touchKind: 'ENTROPY_CLAIM',
      reaction: 'consolidate',
      comment: 'Подхватил поддержку памятника по энтропии',
    },
    AGENT_IDENTITY,
  )) as any;

  assert.equal(claimed.lifecyclePhase, 'ENTROPY_TAKEOVER');
  assert.equal(claimed.state, 'HARVEST_READY');
  assert.equal(claimed.dominantActorId, 'actor-hades');

  // 4. Harvest into linked Sub-Artifact via MCP
  const sub = (await mcp.executeTool(
    'boards_harvest_artifact',
    {
      artifactId: art1.id,
      title: 'Smart Botanik ESP32 Pump Branch',
      initiatorActorId: 'actor-hades',
      initiatorPolarity: 'LIGHT',
    },
    AGENT_IDENTITY,
  )) as any;

  assert.equal(sub.parentArtifactId, art1.id);

  // 5. Grand Merge Synthesis via MCP
  const meta = (await mcp.executeTool(
    'boards_synthesize_artifacts',
    {
      slug: 'lemon-universe',
      sourceArtifactIds: [art1.id, sub.id],
      collectionId: 'col-synthesis',
      title: 'Единый Сад Smart Botanik 2027',
      lore: 'Синтез памятника и ESP32-ветки в единый живой контур.',
      significance: 'Консолидация Земли и Железа.',
      synthesizerActorId: 'actor-hades',
      synthesizerPolarity: 'LIGHT',
    },
    AGENT_IDENTITY,
  )) as any;

  assert.equal(meta.state, 'SYNTHESIZED');
  assert.equal(meta.conceptTier, 'SYNTHESIS');
  assert.deepEqual(meta.mergedFromIds, [art1.id, sub.id]);

  // 6. Hero Contour for lemon-heroes vectors
  const hadesContour = (await mcp.executeTool(
    'boards_get_hero_artifact_contour',
    { actorId: 'actor-hades' },
    AGENT_IDENTITY,
  )) as any;

  assert.equal(hadesContour.dominantPolarity, 'LIGHT');
  assert.equal(hadesContour.totalTouches, 1);
  assert.ok(hadesContour.currentlyLeadingIds.includes(art1.id));
  assert.ok(hadesContour.authoredRootIds.includes(meta.id));

  // 7. Board artifact list includes all 3 artifacts
  const list = (await mcp.executeTool(
    'boards_list_artifacts',
    { slug: 'lemon-universe' },
    AGENT_IDENTITY,
  )) as any[];
  assert.equal(list.length, 3);
});

test('Counter-Impulse (Overkill -> SUPERSEDED_LEGACY with referenceSeeds) & Symbolic Visual Cipher (Sleepy Berkhoven <=> Star Ansy)', async () => {
  const { mcp } = createArtifactsFixture();

  const obsidian = (await mcp.executeTool(
    'boards_create_artifact',
    {
      slug: 'lemon-universe',
      collectionId: 'col-legacy-relics',
      projectSlug: 'obsidian-notes',
      title: 'Obsidian Vault (Олдовая база)',
      lore: 'Ранняя база знаний до эпохи lemon-seasons.',
      significance: 'Граф на карте и низкое трение «идея -> Note».',
      originActorId: 'actor-berkhoven',
      originPolarity: 'DARK', // Сонный тролль
    },
    AGENT_IDENTITY,
  )) as any;

  // Counter-impulse: lemon-seasons + AI overkill, while preserving golden referenceSeeds
  const superseded = (await mcp.executeTool(
    'boards_touch_artifact',
    {
      artifactId: obsidian.id,
      actorId: 'actor-ansy',
      polarity: 'LIGHT', // Звезда проекта
      touchKind: 'COUNTER_IMPULSE',
      counterSource: 'INTERNAL_OVERKILL',
      reaction: 'evolve',
      comment: 'lemon-seasons + AI поглотил Obsidian, оставив олдам референсы графа и низкого трения',
      referenceSeeds: ['Граф заметок на карте', 'Низкое трение: идея -> Note'],
    },
    AGENT_IDENTITY,
  )) as any;

  assert.equal(superseded.lifecyclePhase, 'SUPERSEDED_LEGACY');
  assert.equal(superseded.counterImpulse.source, 'INTERNAL_OVERKILL');
  assert.deepEqual(superseded.referenceSeeds, [
    'Граф заметок на карте',
    'Низкое трение: идея -> Note',
  ]);

  // Symbolic Visual Cipher captures the mirror symmetry: Sleepy Berkhoven (DARK) <=> Star Ansy (LIGHT)
  assert.ok(superseded.symbolicCipher.cipherHash.startsWith('cph-'));
  assert.equal(superseded.symbolicCipher.mirrorPairs.length, 1);
  assert.equal(superseded.symbolicCipher.mirrorPairs[0].darkActorId, 'actor-berkhoven');
  assert.equal(superseded.symbolicCipher.mirrorPairs[0].lightActorId, 'actor-ansy');
  assert.match(superseded.symbolicCipher.scenePrompt, /Сонный тролль/);
  assert.match(superseded.symbolicCipher.scenePrompt, /Звезда проекта/);
});

test('GEN-70 Step 1: getHeroLiveResume aggregates tasks + economy + artifacts and boards_compose_syzygy works via MCP', async () => {
  const { service, mcp } = createArtifactsFixture();

  const art = await service.createArtifact(
    'lemon-universe',
    {
      collectionId: 'col-2026',
      title: 'Памятник Сизигии',
      lore: 'Объединение резюме и артефактов.',
      significance: 'Шаг 1 GEN-70.',
      originActorId: 'actor-easy',
      originPolarity: 'LIGHT',
    },
    AGENT_IDENTITY,
  );
  await service.touchArtifact(
    art.id,
    {
      actorId: 'actor-easy',
      polarity: 'DARK',
      touchKind: 'REVISIT',
      reaction: 'vanguard',
      comment: 'Подопытная: вышла первой под критику',
    },
    AGENT_IDENTITY,
  );

  const resume = await service.getHeroLiveResume('actor-easy', AGENT_IDENTITY, {
    tasks: [
      {
        id: 't1',
        key: 'GEN-64',
        title: 'Рыбалка v1.0.0',
        status: 'DONE',
        towerElement: 'GENESIS',
        tags: ['alekseevskaya-fishing', 'genesis'],
        performers: [
          {
            actorId: 'actor-easy',
            displayName: 'Изи (Easy)',
            role: 'PERFORMER',
            influenceBps: 1389,
            contributionNote: 'Модульные снасти',
            isWaypoint: true,
            gestureTags: ['NEUROBI_GEOMETRY'],
          },
          { actorId: 'actor-hades', role: 'CHECKIN' },
        ],
      },
      {
        id: 't2',
        key: 'GEN-70',
        title: 'MVP Сизигии',
        status: 'IN_PROGRESS',
        towerElement: 'AIR',
        tags: ['syzygy', 'air'],
        performers: [
          {
            actorId: 'actor-easy',
            displayName: 'Изи (Easy)',
            role: 'LEAD',
            influenceBps: 3000,
            contributionNote: 'Подопытная / первый ход',
            isWaypoint: true,
          },
        ],
      },
    ],
    economyAccounts: [
      { id: 'acc:char:actor-easy', displayName: 'Easy (Изи)', balances: { AP: 3085, GAP: 700 } },
    ],
  });

  assert.equal(resume.wheelStatus, 'ACTIVE_BALANCE');
  assert.equal(resume.features.tasksTotal, 2);
  assert.equal(resume.features.tasksDone, 1);
  assert.equal(resume.features.leadershipRate, 0.5);
  assert.equal(resume.features.apBalance, 3085);
  assert.equal(resume.features.gapBalance, 700);
  assert.equal(resume.features.gapInterestRatio, 0.227);
  assert.equal(resume.features.hadesInfluencePercent, 50);
  assert.equal(resume.waypoints.length, 2);
  assert.equal(resume.styleProfile?.wearableItem, 'Кибер-рука Изи с проектором схем');

  const syz = (await mcp.executeTool(
    'boards_compose_syzygy',
    { subjectActorId: 'actor-easy', prismActorId: 'actor-arni', prismPolarity: 'DARK' },
    AGENT_IDENTITY,
  )) as any;
  assert.ok(syz.syzygyHash.startsWith('syz-'));
  assert.match(syz.equippedWearable, /шляпа и длинное пальто/i);
});
