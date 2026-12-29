import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import {
  ArtifactParadoxSummary,
  HERO_5D_BASELINE_T0,
  HERO_STYLE_POLARITIES,
  Hero5DBaselineProfile,
  HeroEvolutionDrift,
  HeroPolarityStyleProfile,
  HeroStylePolarity,
  LivingArtifact,
  RequestIdentity,
  SymbolicVisualCipher,
  SyzygyPrismComposition,
  applyArtifactTouch,
  buildArtifactParadoxSummary,
  buildSymbolicCipher,
  composeSyzygyPrism,
  computeArtifactEntropy,
  computeHeroEvolutionDrift,
  createLivingArtifact,
  harvestSubArtifact,
  markArtifactAsMonument,
  synthesizeMetaArtifact,
} from '@lemon/boards-sdk';
import { BoardAccessService } from '../boards/board-access.service';
import { DatabaseService } from '../database/database.service';
import {
  ApplyArtifactTouchDto,
  CreateLivingArtifactDto,
  HarvestSubArtifactDto,
  SynthesizeMetaArtifactDto,
} from './artifacts.dto';
import { ArtifactsRepository } from './artifacts.repository';

export interface EnrichedLivingArtifact extends LivingArtifact {
  liveEntropy: {
    entropyScore: number;
    isDormant: boolean;
    daysSinceOriginTouch: number;
  };
  paradoxSummary: ArtifactParadoxSummary;
  symbolicCipher: SymbolicVisualCipher;
}

export interface HeroArtifactContour {
  actorId: string;
  styleProfile: HeroPolarityStyleProfile | null;
  authoredRootIds: string[];
  currentlyLeadingIds: string[];
  lightTouches: number;
  darkTouches: number;
  dominantPolarity: 'LIGHT' | 'DARK' | 'BALANCED';
  totalTouches: number;
  reactions: Record<string, number>;
  recentContourEntries: Array<{
    artifactId: string;
    artifactTitle: string;
    polarity: 'LIGHT' | 'DARK';
    touchKind: string;
    reaction: string;
    comment: string;
    timestamp: string;
  }>;
}

export interface HeroLiveResume {
  actorId: string;
  displayName: string;
  generatedAt: string;
  wheelStatus: 'READY_TO_SPEND' | 'ACTIVE_BALANCE' | 'EXPERIENCE_HUNGRY';
  styleProfile: HeroPolarityStyleProfile | null;
  character5D: HeroEvolutionDrift;
  features: {
    tasksTotal: number;
    tasksDone: number;
    tasksActive: number;
    completionRate: number;
    leadershipRate: number;
    reviewRate: number;
    apBalance: number;
    gapBalance: number;
    apPerTask: number;
    gapInterestRatio: number;
    towerBreadth: number;
    polarityBalance: number;
    hadesInfluencePercent: number;
  };
  territories: string[];
  gestures: string[];
  waypoints: Array<{
    taskKey: string;
    title: string;
    role: string;
    influenceBps: number;
    contributionNote: string | null;
    status: string;
  }>;
  artifactContour: HeroArtifactContour;
  upstreams: {
    tasksConnected: boolean;
    economyConnected: boolean;
  };
}

@Injectable()
export class ArtifactsService {
  constructor(
    private readonly repo: ArtifactsRepository,
    private readonly db: DatabaseService,
    @Optional() private readonly access?: BoardAccessService,
  ) {}

  private enrich(artifact: LivingArtifact, nowIso?: string): EnrichedLivingArtifact {
    const liveEntropy = computeArtifactEntropy(artifact, nowIso);
    const effectiveState =
      liveEntropy.isDormant && artifact.state === 'ACTIVE' ? 'DORMANT' : artifact.state;
    const hydrated: LivingArtifact = {
      ...artifact,
      state: effectiveState,
      entropyScore: liveEntropy.entropyScore,
    };
    return {
      ...hydrated,
      liveEntropy,
      paradoxSummary: buildArtifactParadoxSummary(hydrated),
      symbolicCipher: buildSymbolicCipher(hydrated),
    };
  }

  private async resolveBoardId(
    slugOrId: string,
    identity: RequestIdentity,
    mode: 'view' | 'post',
  ): Promise<string> {
    if (this.db.isAvailable && this.access) {
      const ctx = await this.access.requireBoard(slugOrId, identity, mode, { light: true });
      return ctx.row.id;
    }
    return slugOrId;
  }

  listHeroStylePolarities(): HeroPolarityStyleProfile[] {
    return Object.values(HERO_STYLE_POLARITIES);
  }

  listHero5DBaselines(): Hero5DBaselineProfile[] {
    return Object.values(HERO_5D_BASELINE_T0);
  }

  composeSyzygy(
    subjectActorId: string,
    prismActorId: string,
    prismPolarity: HeroStylePolarity = 'DARK',
  ): SyzygyPrismComposition {
    return composeSyzygyPrism(subjectActorId, prismActorId, prismPolarity);
  }

  async listBoardArtifacts(
    boardSlugOrId: string,
    identity: RequestIdentity,
    filter?: { collectionId?: string; projectSlug?: string; state?: string; nowIso?: string },
  ): Promise<EnrichedLivingArtifact[]> {
    const boardId = await this.resolveBoardId(boardSlugOrId, identity, 'view');
    const items = await this.repo.listByBoard(boardId, filter);
    return items.map((a) => this.enrich(a, filter?.nowIso));
  }

  async getArtifact(
    id: string,
    identity: RequestIdentity,
    nowIso?: string,
  ): Promise<EnrichedLivingArtifact> {
    const artifact = await this.repo.findById(id);
    if (!artifact) throw new NotFoundException(`Living Artifact '${id}' not found`);
    if (this.db.isAvailable && this.access) {
      await this.access.requireBoard(artifact.boardId, identity, 'view', { light: true });
    }
    return this.enrich(artifact, nowIso);
  }

  async createArtifact(
    boardSlugOrId: string,
    dto: CreateLivingArtifactDto,
    identity: RequestIdentity,
  ): Promise<EnrichedLivingArtifact> {
    const boardId = await this.resolveBoardId(boardSlugOrId, identity, 'post');
    const created = createLivingArtifact({
      boardId,
      collectionId: dto.collectionId,
      projectSlug: dto.projectSlug ?? null,
      title: dto.title,
      lore: dto.lore,
      significance: dto.significance,
      originActorId: dto.originActorId,
      originActorName: dto.originActorName,
      originPolarity: dto.originPolarity,
      conceptTier: dto.conceptTier,
      lifecyclePhase: dto.lifecyclePhase,
      originDate: dto.originDate,
      tags: dto.tags,
      taskKey: dto.taskKey ?? null,
    });
    const saved = await this.repo.saveArtifact(created);
    return this.enrich(saved);
  }

  async touchArtifact(
    id: string,
    dto: ApplyArtifactTouchDto,
    identity: RequestIdentity,
  ): Promise<EnrichedLivingArtifact> {
    const existing = await this.repo.findById(id);
    if (!existing) throw new NotFoundException(`Living Artifact '${id}' not found`);
    if (this.db.isAvailable && this.access) {
      await this.access.requireBoard(existing.boardId, identity, 'post', { light: true });
    }

    let updated: LivingArtifact;
    try {
      updated = applyArtifactTouch(existing, {
        actorId: dto.actorId,
        actorName: dto.actorName,
        polarity: dto.polarity,
        touchKind: dto.touchKind,
        reaction: dto.reaction,
        comment: dto.comment,
        taskKey: dto.taskKey ?? null,
        timestamp: dto.timestamp,
        customMotifToken: dto.customMotifToken,
        incomingConceptTier: dto.incomingConceptTier,
        counterSource: dto.counterSource,
        supersededByArtifactId: dto.supersededByArtifactId,
        referenceSeeds: dto.referenceSeeds,
      });
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : String(err));
    }

    const latestTouch = updated.touches[updated.touches.length - 1];
    const saved = await this.repo.saveArtifact(updated, latestTouch);
    return this.enrich(saved, dto.timestamp);
  }

  async markAsMonument(id: string, identity: RequestIdentity): Promise<EnrichedLivingArtifact> {
    const existing = await this.repo.findById(id);
    if (!existing) throw new NotFoundException(`Living Artifact '${id}' not found`);
    if (this.db.isAvailable && this.access) {
      await this.access.requireBoard(existing.boardId, identity, 'post', { light: true });
    }
    const updated = markArtifactAsMonument(existing);
    const saved = await this.repo.saveArtifact(updated);
    return this.enrich(saved);
  }

  async harvestArtifact(
    id: string,
    dto: HarvestSubArtifactDto,
    identity: RequestIdentity,
  ): Promise<EnrichedLivingArtifact> {
    const parent = await this.repo.findById(id);
    if (!parent) throw new NotFoundException(`Living Artifact '${id}' not found`);
    if (this.db.isAvailable && this.access) {
      await this.access.requireBoard(parent.boardId, identity, 'post', { light: true });
    }
    const child = harvestSubArtifact(parent, {
      title: dto.title,
      lore: dto.lore,
      significance: dto.significance,
      initiatorActorId: dto.initiatorActorId,
      initiatorActorName: dto.initiatorActorName,
      initiatorPolarity: dto.initiatorPolarity,
      tags: dto.tags,
    });
    const saved = await this.repo.saveArtifact(child);
    return this.enrich(saved);
  }

  async synthesizeArtifacts(
    boardSlugOrId: string,
    dto: SynthesizeMetaArtifactDto,
    identity: RequestIdentity,
  ): Promise<EnrichedLivingArtifact> {
    const boardId = await this.resolveBoardId(boardSlugOrId, identity, 'post');
    const sources: LivingArtifact[] = [];
    for (const srcId of dto.sourceArtifactIds ?? []) {
      const found = await this.repo.findById(srcId);
      if (!found) throw new NotFoundException(`Source artifact '${srcId}' not found`);
      if (this.db.isAvailable && this.access) {
        await this.access.requireBoard(found.boardId, identity, 'view', { light: true });
      }
      sources.push(found);
    }

    let meta: LivingArtifact;
    try {
      meta = synthesizeMetaArtifact(sources, {
        boardId,
        collectionId: dto.collectionId,
        title: dto.title,
        lore: dto.lore,
        significance: dto.significance,
        synthesizerActorId: dto.synthesizerActorId,
        synthesizerActorName: dto.synthesizerActorName,
        synthesizerPolarity: dto.synthesizerPolarity,
        projectSlug: dto.projectSlug ?? null,
        tags: dto.tags,
      });
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : String(err));
    }

    const saved = await this.repo.saveArtifact(meta);
    return this.enrich(saved);
  }

  async getHeroArtifactContour(
    actorId: string,
    identity: RequestIdentity,
  ): Promise<HeroArtifactContour> {
    const clean = actorId.trim().toLowerCase();
    const raw = await this.repo.listAllForActor(clean);
    const accessible: LivingArtifact[] = [];
    for (const art of raw) {
      if (this.db.isAvailable && this.access) {
        try {
          await this.access.requireBoard(art.boardId, identity, 'view', { light: true });
          accessible.push(art);
        } catch {
          // Skip private boards the caller cannot access
        }
      } else {
        accessible.push(art);
      }
    }

    const authoredRootIds = accessible
      .filter((a) => a.originActorId.toLowerCase() === clean)
      .map((a) => a.id);
    const currentlyLeadingIds = accessible
      .filter((a) => a.dominantActorId.toLowerCase() === clean)
      .map((a) => a.id);

    let lightTouches = 0;
    let darkTouches = 0;
    const reactions: Record<string, number> = {};
    const entries: HeroArtifactContour['recentContourEntries'] = [];

    for (const art of accessible) {
      for (const t of art.touches) {
        if (t.actorId.toLowerCase() !== clean) continue;
        if (t.polarity === 'LIGHT') lightTouches += 1;
        else darkTouches += 1;
        reactions[t.reaction] = (reactions[t.reaction] ?? 0) + 1;
        entries.push({
          artifactId: art.id,
          artifactTitle: art.title,
          polarity: t.polarity,
          touchKind: t.touchKind,
          reaction: t.reaction,
          comment: t.comment,
          timestamp: t.timestamp,
        });
      }
    }

    entries.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    const dominantPolarity =
      lightTouches > darkTouches ? 'LIGHT' : darkTouches > lightTouches ? 'DARK' : 'BALANCED';

    return {
      actorId,
      styleProfile: HERO_STYLE_POLARITIES[clean] ?? null,
      authoredRootIds,
      currentlyLeadingIds,
      lightTouches,
      darkTouches,
      dominantPolarity,
      totalTouches: lightTouches + darkTouches,
      reactions,
      recentContourEntries: entries.slice(0, 20),
    };
  }

  /**
   * Step 1 MVP (GEN-70): Live Hero Resume combining Living Artifact contours (lemon-boards),
   * task contributions/waypoints/gestures (lemon-tasks), and AP/GAP balances (lemon-economy).
   * Resilient: degrades gracefully if upstream services are temporarily unreachable.
   */
  async getHeroLiveResume(
    actorId: string,
    identity: RequestIdentity,
    injected?: { tasks?: any[]; economyAccounts?: any[] },
  ): Promise<HeroLiveResume> {
    const clean = actorId.trim().toLowerCase();
    const contour = await this.getHeroArtifactContour(actorId, identity);

    const tasksApiBase = (
      process.env.LEMON_TASKS_API_URL || 'http://host.docker.internal:3030/api'
    ).replace(/\/+$/, '');
    const economyApiBase = (
      process.env.LEMON_ECONOMY_API_URL || 'http://host.docker.internal:3020/api'
    ).replace(/\/+$/, '');

    let tasksConnected = Boolean(injected?.tasks);
    let heroTasks: any[] = injected?.tasks ?? [];
    if (!injected?.tasks && this.db.isAvailable) {
      try {
        const res = await fetch(
          `${tasksApiBase}/tasks?performerActorId=${encodeURIComponent(actorId)}`,
          { signal: AbortSignal.timeout(3500) },
        );
        if (res.ok) {
          const body = await res.json();
          if (Array.isArray(body)) {
            heroTasks = body;
            tasksConnected = true;
          }
        }
      } catch {
        tasksConnected = false;
      }
    }

    let economyConnected = Boolean(injected?.economyAccounts);
    let economyAccounts: any[] = injected?.economyAccounts ?? [];
    if (!injected?.economyAccounts && this.db.isAvailable) {
      try {
        const res = await fetch(`${economyApiBase}/economy/overview`, {
          signal: AbortSignal.timeout(3500),
        });
        if (res.ok) {
          const body: any = await res.json();
          if (Array.isArray(body?.accounts)) {
            economyAccounts = body.accounts;
            economyConnected = true;
          }
        }
      } catch {
        economyConnected = false;
      }
    }

    let apBalance = 0;
    let gapBalance = 0;
    let econName: string | null = null;
    const matchedEcon = economyAccounts.find(
      (a) =>
        typeof a?.id === 'string' &&
        a.id.toLowerCase() === `acc:char:${clean}`,
    );
    if (matchedEcon) {
      econName = matchedEcon.displayName ?? null;
      apBalance = Number(matchedEcon.balances?.AP ?? 0);
      gapBalance = Number(matchedEcon.balances?.GAP ?? 0);
    }

    let tasksDone = 0;
    let tasksActive = 0;
    let leadCount = 0;
    let reviewCount = 0;
    let hadesCoTasks = 0;
    const towers = new Set<string>();
    const tagCounts = new Map<string, number>();
    const gestureCounts = new Map<string, number>();
    const waypoints: HeroLiveResume['waypoints'] = [];
    let resolvedName = contour.styleProfile?.displayName ?? econName ?? actorId;

    for (const t of heroTasks) {
      const st = String(t.status || '').toUpperCase();
      if (st === 'DONE') tasksDone += 1;
      else if (st === 'IN_PROGRESS' || st === 'IN_REVIEW') tasksActive += 1;
      if (t.towerElement) towers.add(String(t.towerElement).toUpperCase());

      const performers = Array.isArray(t.performers) ? t.performers : [];
      if (performers.some((p: any) => String(p?.actorId || '').toLowerCase() === 'actor-hades')) {
        hadesCoTasks += 1;
      }
      const selfPerf = performers.find(
        (p: any) =>
          String(p?.actorId || '').toLowerCase() === clean ||
          String(p?.accountId || '').toLowerCase() === clean,
      );
      if (selfPerf) {
        if (selfPerf.displayName && resolvedName === actorId) {
          resolvedName = String(selfPerf.displayName);
        }
        if (selfPerf.role === 'LEAD') leadCount += 1;
        if (selfPerf.role === 'REVIEWER') reviewCount += 1;
        for (const g of Array.isArray(selfPerf.gestureTags) ? selfPerf.gestureTags : []) {
          gestureCounts.set(String(g), (gestureCounts.get(String(g)) ?? 0) + 1);
        }
        if (selfPerf.isWaypoint || selfPerf.contributionNote || Number(selfPerf.influenceBps ?? 0) > 0) {
          waypoints.push({
            taskKey: String(t.key || t.id),
            title: String(t.title || ''),
            role: String(selfPerf.role || 'PERFORMER'),
            influenceBps: Number(selfPerf.influenceBps ?? 0),
            contributionNote: selfPerf.contributionNote ?? null,
            status: st,
          });
        }
      }

      if (t.gestureVector) {
        gestureCounts.set(String(t.gestureVector), (gestureCounts.get(String(t.gestureVector)) ?? 0) + 1);
      }

      for (const rawTag of Array.isArray(t.tags) ? t.tags : []) {
        const tl = String(rawTag || '').trim().toLowerCase();
        if (
          !tl ||
          tl === 'space-bounty' ||
          tl.startsWith('bounty:') ||
          tl.startsWith('reward:') ||
          tl.startsWith('paid:') ||
          tl.startsWith('note:') ||
          tl.startsWith('ach:')
        ) {
          continue;
        }
        tagCounts.set(tl, (tagCounts.get(tl) ?? 0) + 1);
      }
    }

    const tasksTotal = heroTasks.length;
    const completionRate = tasksTotal > 0 ? Math.round((tasksDone / tasksTotal) * 1000) / 1000 : 0;
    const leadershipRate = tasksTotal > 0 ? Math.round((leadCount / tasksTotal) * 1000) / 1000 : 0;
    const reviewRate = tasksTotal > 0 ? Math.round((reviewCount / tasksTotal) * 1000) / 1000 : 0;
    const apPerTask = tasksTotal > 0 ? Math.round((apBalance / tasksTotal) * 10) / 10 : apBalance;
    const gapInterestRatio =
      apBalance > 0 ? Math.round((gapBalance / apBalance) * 1000) / 1000 : 0;
    const polarityBalance =
      contour.totalTouches > 0
        ? Math.round(((contour.lightTouches - contour.darkTouches) / contour.totalTouches) * 1000) / 1000
        : 0;
    const hadesInfluencePercent =
      clean === 'actor-hades'
        ? 100
        : tasksTotal > 0
          ? Math.min(100, Math.round((hadesCoTasks / tasksTotal) * 100))
          : 0;

    const wheelStatus: HeroLiveResume['wheelStatus'] =
      apBalance >= 4000
        ? 'READY_TO_SPEND'
        : apBalance < 1000 && tasksDone <= 2
          ? 'EXPERIENCE_HUNGRY'
          : 'ACTIVE_BALANCE';

    const territories = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag]) => tag);
    const gestures = Array.from(gestureCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([g]) => g);

    const character5D = computeHeroEvolutionDrift(actorId, {
      tasksTotal,
      tasksDone,
      leadershipRate,
      reviewRate,
      towerBreadth: towers.size,
      polarityBalance,
      gapInterestRatio,
      hadesInfluencePercent,
      territories,
    });

    return {
      actorId,
      displayName: resolvedName,
      generatedAt: new Date().toISOString(),
      wheelStatus,
      styleProfile: contour.styleProfile,
      character5D,
      features: {
        tasksTotal,
        tasksDone,
        tasksActive,
        completionRate,
        leadershipRate,
        reviewRate,
        apBalance,
        gapBalance,
        apPerTask,
        gapInterestRatio,
        towerBreadth: towers.size,
        polarityBalance,
        hadesInfluencePercent,
      },
      territories,
      gestures,
      waypoints: waypoints.slice(0, 15),
      artifactContour: contour,
      upstreams: {
        tasksConnected,
        economyConnected,
      },
    };
  }
}
