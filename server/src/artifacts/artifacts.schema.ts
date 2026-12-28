/**
 * Lemon Living Artifacts — isolated PostgreSQL schema hosted alongside Lemon Boards.
 * All statements are strictly additive & idempotent (`CREATE TABLE IF NOT EXISTS`).
 * Artifacts are long-lived anchor entities (monuments, relics, habitats) separate from stream `board_notes`.
 */
export const ARTIFACTS_TABLE_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS living_artifacts (
    id TEXT PRIMARY KEY,
    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    collection_id TEXT NOT NULL,
    project_slug TEXT,
    parent_artifact_id TEXT REFERENCES living_artifacts(id) ON DELETE SET NULL,
    merged_from_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    title TEXT NOT NULL,
    lore TEXT NOT NULL DEFAULT '',
    significance TEXT NOT NULL DEFAULT '',
    origin_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    origin_actor_id TEXT NOT NULL,
    dominant_actor_id TEXT NOT NULL,
    concept_tier TEXT NOT NULL DEFAULT 'FEATURE',
    lifecycle_phase TEXT NOT NULL DEFAULT 'FORGE',
    state TEXT NOT NULL DEFAULT 'ACTIVE',
    entropy_score INTEGER NOT NULL DEFAULT 0,
    last_origin_touch_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_touch_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    state_hash TEXT NOT NULL,
    drift_hash TEXT,
    visual_seed JSONB NOT NULL DEFAULT '{}'::jsonb,
    visual_layers JSONB NOT NULL DEFAULT '[]'::jsonb,
    tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT living_artifacts_tier_chk CHECK (concept_tier IN ('SURFACE', 'FEATURE', 'ARCHITECTURE', 'SYNTHESIS')),
    CONSTRAINT living_artifacts_phase_chk CHECK (lifecycle_phase IN ('FORGE', 'RELEASE_MONUMENT', 'MAINTENANCE', 'ENTROPY_TAKEOVER', 'SUPERSEDED_LEGACY')),
    CONSTRAINT living_artifacts_state_chk CHECK (state IN ('ACTIVE', 'DORMANT', 'MUTATED', 'HARVEST_READY', 'SYNTHESIZED'))
  )`,
  `ALTER TABLE living_artifacts ADD COLUMN IF NOT EXISTS reference_seeds JSONB NOT NULL DEFAULT '[]'::jsonb`,
  `ALTER TABLE living_artifacts ADD COLUMN IF NOT EXISTS counter_impulse JSONB`,
  `CREATE INDEX IF NOT EXISTS idx_living_artifacts_board_col ON living_artifacts(board_id, collection_id, last_touch_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_living_artifacts_project ON living_artifacts(project_slug) WHERE project_slug IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_living_artifacts_drift ON living_artifacts(drift_hash) WHERE drift_hash IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_living_artifacts_actors ON living_artifacts(origin_actor_id, dominant_actor_id)`,

  `CREATE TABLE IF NOT EXISTS living_artifact_touches (
    id TEXT PRIMARY KEY,
    artifact_id TEXT NOT NULL REFERENCES living_artifacts(id) ON DELETE CASCADE,
    actor_id TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    polarity TEXT NOT NULL DEFAULT 'LIGHT',
    touch_kind TEXT NOT NULL DEFAULT 'REVISIT',
    reaction TEXT NOT NULL DEFAULT 'like',
    comment TEXT NOT NULL DEFAULT '',
    task_key TEXT,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT living_artifact_touches_polarity_chk CHECK (polarity IN ('LIGHT', 'DARK')),
    CONSTRAINT living_artifact_touches_kind_chk CHECK (touch_kind IN ('REFRESH', 'TAKEOVER', 'ENTROPY_CLAIM', 'BLESS', 'CONSOLIDATE', 'REVISIT', 'COUNTER_IMPULSE'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_living_artifact_touches_artifact ON living_artifact_touches(artifact_id, timestamp ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_living_artifact_touches_actor ON living_artifact_touches(actor_id, timestamp DESC)`,
];
