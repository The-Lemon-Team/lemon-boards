import { Injectable } from '@nestjs/common';
import {
  ArtifactConceptTier,
  ArtifactLifecyclePhase,
  ArtifactState,
  ArtifactTouch,
  ArtifactTouchKind,
  ArtifactVisualLayer,
  ArtifactVisualSeed,
  HeroStylePolarity,
  LivingArtifact,
} from '@lemon/boards-sdk';
import { DatabaseService } from '../database/database.service';

function mapTouchRow(r: any): ArtifactTouch {
  return {
    id: r.id,
    artifactId: r.artifact_id,
    actorId: r.actor_id,
    actorName: r.actor_name,
    polarity: r.polarity as HeroStylePolarity,
    touchKind: r.touch_kind as ArtifactTouchKind,
    reaction: r.reaction ?? '',
    comment: r.comment ?? '',
    taskKey: r.task_key ?? null,
    timestamp: new Date(r.timestamp).toISOString(),
  };
}

function mapArtifactRow(r: any, touches: ArtifactTouch[]): LivingArtifact {
  return {
    id: r.id,
    boardId: r.board_id,
    collectionId: r.collection_id,
    projectSlug: r.project_slug ?? null,
    parentArtifactId: r.parent_artifact_id ?? null,
    mergedFromIds: Array.isArray(r.merged_from_ids) ? r.merged_from_ids : [],
    title: r.title,
    lore: r.lore ?? '',
    significance: r.significance ?? '',
    originDate: new Date(r.origin_date).toISOString(),
    originActorId: r.origin_actor_id,
    dominantActorId: r.dominant_actor_id,
    conceptTier: r.concept_tier as ArtifactConceptTier,
    lifecyclePhase: r.lifecycle_phase as ArtifactLifecyclePhase,
    state: r.state as ArtifactState,
    entropyScore: Number(r.entropy_score ?? 0),
    lastOriginTouchAt: new Date(r.last_origin_touch_at).toISOString(),
    lastTouchAt: new Date(r.last_touch_at).toISOString(),
    stateHash: r.state_hash,
    driftHash: r.drift_hash ?? null,
    visualSeed: (r.visual_seed ?? {
      baseAccent: '#6366f1',
      branchAccent: null,
      growthAngle: 0,
      ringsCount: 1,
      paradoxIndex: 0,
    }) as ArtifactVisualSeed,
    visualLayers: Array.isArray(r.visual_layers) ? (r.visual_layers as ArtifactVisualLayer[]) : [],
    touches,
    tags: Array.isArray(r.tags) ? r.tags : [],
    referenceSeeds: Array.isArray(r.reference_seeds) ? r.reference_seeds : [],
    counterImpulse: r.counter_impulse ?? null,
  };
}

/**
 * Persistence layer for Living Artifacts & cyclic touches.
 * Uses PostgreSQL when available, and falls back to an isolated in-memory Map in unit tests.
 */
@Injectable()
export class ArtifactsRepository {
  private readonly memArtifacts = new Map<string, LivingArtifact>();

  constructor(private readonly db: DatabaseService) {}

  async saveArtifact(artifact: LivingArtifact, newTouch?: ArtifactTouch): Promise<LivingArtifact> {
    if (!this.db.isAvailable) {
      this.memArtifacts.set(artifact.id, {
        ...artifact,
        visualLayers: [...artifact.visualLayers],
        touches: [...artifact.touches],
        tags: [...artifact.tags],
        mergedFromIds: [...artifact.mergedFromIds],
      });
      return this.memArtifacts.get(artifact.id)!;
    }

    await this.db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO living_artifacts (
          id, board_id, collection_id, project_slug, parent_artifact_id, merged_from_ids,
          title, lore, significance, origin_date, origin_actor_id, dominant_actor_id,
          concept_tier, lifecycle_phase, state, entropy_score, last_origin_touch_at, last_touch_at,
          state_hash, drift_hash, visual_seed, visual_layers, tags, reference_seeds, counter_impulse, updated_at
        ) VALUES (
          $1,$2,$3,$4,$5,$6::jsonb,
          $7,$8,$9,$10::timestamptz,$11,$12,
          $13,$14,$15,$16,$17::timestamptz,$18::timestamptz,
          $19,$20,$21::jsonb,$22::jsonb,$23::jsonb,$24::jsonb,$25::jsonb,NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          collection_id = EXCLUDED.collection_id,
          project_slug = EXCLUDED.project_slug,
          parent_artifact_id = EXCLUDED.parent_artifact_id,
          merged_from_ids = EXCLUDED.merged_from_ids,
          title = EXCLUDED.title,
          lore = EXCLUDED.lore,
          significance = EXCLUDED.significance,
          dominant_actor_id = EXCLUDED.dominant_actor_id,
          concept_tier = EXCLUDED.concept_tier,
          lifecycle_phase = EXCLUDED.lifecycle_phase,
          state = EXCLUDED.state,
          entropy_score = EXCLUDED.entropy_score,
          last_origin_touch_at = EXCLUDED.last_origin_touch_at,
          last_touch_at = EXCLUDED.last_touch_at,
          state_hash = EXCLUDED.state_hash,
          drift_hash = EXCLUDED.drift_hash,
          visual_seed = EXCLUDED.visual_seed,
          visual_layers = EXCLUDED.visual_layers,
          tags = EXCLUDED.tags,
          reference_seeds = EXCLUDED.reference_seeds,
          counter_impulse = EXCLUDED.counter_impulse,
          updated_at = NOW()`,
        [
          artifact.id,
          artifact.boardId,
          artifact.collectionId,
          artifact.projectSlug,
          artifact.parentArtifactId,
          JSON.stringify(artifact.mergedFromIds),
          artifact.title,
          artifact.lore,
          artifact.significance,
          artifact.originDate,
          artifact.originActorId,
          artifact.dominantActorId,
          artifact.conceptTier,
          artifact.lifecyclePhase,
          artifact.state,
          artifact.entropyScore,
          artifact.lastOriginTouchAt,
          artifact.lastTouchAt,
          artifact.stateHash,
          artifact.driftHash,
          JSON.stringify(artifact.visualSeed),
          JSON.stringify(artifact.visualLayers),
          JSON.stringify(artifact.tags),
          JSON.stringify(artifact.referenceSeeds ?? []),
          artifact.counterImpulse ? JSON.stringify(artifact.counterImpulse) : null,
        ],
      );

      if (newTouch) {
        await client.query(
          `INSERT INTO living_artifact_touches
           (id, artifact_id, actor_id, actor_name, polarity, touch_kind, reaction, comment, task_key, timestamp)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::timestamptz)
           ON CONFLICT (id) DO NOTHING`,
          [
            newTouch.id,
            newTouch.artifactId,
            newTouch.actorId,
            newTouch.actorName,
            newTouch.polarity,
            newTouch.touchKind,
            newTouch.reaction,
            newTouch.comment,
            newTouch.taskKey ?? null,
            newTouch.timestamp,
          ],
        );
      }
    });

    return (await this.findById(artifact.id)) ?? artifact;
  }

  async findById(id: string): Promise<LivingArtifact | null> {
    if (!this.db.isAvailable) {
      return this.memArtifacts.get(id) ?? null;
    }
    const res = await this.db.query(`SELECT * FROM living_artifacts WHERE id = $1 LIMIT 1`, [id]);
    if (res.rows.length === 0) return null;
    const touchesRes = await this.db.query(
      `SELECT * FROM living_artifact_touches WHERE artifact_id = $1 ORDER BY timestamp ASC`,
      [id],
    );
    return mapArtifactRow(res.rows[0], touchesRes.rows.map(mapTouchRow));
  }

  async listByBoard(
    boardId: string,
    filter?: { collectionId?: string; projectSlug?: string; state?: string },
  ): Promise<LivingArtifact[]> {
    if (!this.db.isAvailable) {
      return Array.from(this.memArtifacts.values())
        .filter((a) => {
          if (a.boardId !== boardId) return false;
          if (filter?.collectionId && a.collectionId !== filter.collectionId) return false;
          if (filter?.projectSlug && a.projectSlug !== filter.projectSlug) return false;
          if (filter?.state && a.state !== filter.state) return false;
          return true;
        })
        .sort((a, b) => b.lastTouchAt.localeCompare(a.lastTouchAt));
    }

    const conds: string[] = ['board_id = $1'];
    const params: unknown[] = [boardId];
    if (filter?.collectionId) {
      params.push(filter.collectionId);
      conds.push(`collection_id = $${params.length}`);
    }
    if (filter?.projectSlug) {
      params.push(filter.projectSlug);
      conds.push(`project_slug = $${params.length}`);
    }
    if (filter?.state) {
      params.push(filter.state);
      conds.push(`state = $${params.length}`);
    }
    const res = await this.db.query(
      `SELECT * FROM living_artifacts WHERE ${conds.join(' AND ')} ORDER BY last_touch_at DESC`,
      params,
    );
    if (res.rows.length === 0) return [];
    const ids = res.rows.map((r) => r.id as string);
    const touchesRes = await this.db.query(
      `SELECT * FROM living_artifact_touches WHERE artifact_id = ANY($1::text[]) ORDER BY timestamp ASC`,
      [ids],
    );
    const touchesByArt = new Map<string, ArtifactTouch[]>();
    for (const tr of touchesRes.rows) {
      const list = touchesByArt.get(tr.artifact_id) ?? [];
      list.push(mapTouchRow(tr));
      touchesByArt.set(tr.artifact_id, list);
    }
    return res.rows.map((r) => mapArtifactRow(r, touchesByArt.get(r.id) ?? []));
  }

  async listAllForActor(actorId: string): Promise<LivingArtifact[]> {
    const clean = actorId.trim().toLowerCase();
    if (!this.db.isAvailable) {
      return Array.from(this.memArtifacts.values()).filter(
        (a) =>
          a.originActorId.toLowerCase() === clean ||
          a.dominantActorId.toLowerCase() === clean ||
          a.touches.some((t) => t.actorId.toLowerCase() === clean) ||
          a.visualLayers.some((l) => l.actorId.toLowerCase() === clean),
      );
    }
    const res = await this.db.query(
      `SELECT DISTINCT la.* FROM living_artifacts la
       LEFT JOIN living_artifact_touches lat ON lat.artifact_id = la.id
       WHERE LOWER(la.origin_actor_id) = $1
          OR LOWER(la.dominant_actor_id) = $1
          OR LOWER(COALESCE(lat.actor_id, '')) = $1
       ORDER BY la.last_touch_at DESC`,
      [clean],
    );
    if (res.rows.length === 0) return [];
    const ids = res.rows.map((r) => r.id as string);
    const touchesRes = await this.db.query(
      `SELECT * FROM living_artifact_touches WHERE artifact_id = ANY($1::text[]) ORDER BY timestamp ASC`,
      [ids],
    );
    const touchesByArt = new Map<string, ArtifactTouch[]>();
    for (const tr of touchesRes.rows) {
      const list = touchesByArt.get(tr.artifact_id) ?? [];
      list.push(mapTouchRow(tr));
      touchesByArt.set(tr.artifact_id, list);
    }
    return res.rows.map((r) => mapArtifactRow(r, touchesByArt.get(r.id) ?? []));
  }
}
