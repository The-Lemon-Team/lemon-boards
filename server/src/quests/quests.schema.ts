/**
 * Lemon Quests — isolated PostgreSQL schema hosted alongside Lemon Boards.
 * All statements are strictly additive & idempotent (`CREATE TABLE IF NOT EXISTS`).
 * Recurring quests NEVER live inside `board_notes`.
 */
export const QUESTS_TABLE_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS quest_templates (
    id TEXT PRIMARY KEY,
    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    icon TEXT NOT NULL DEFAULT '🎯',
    accent_color TEXT NOT NULL DEFAULT 'lavender',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    day_slot TEXT NOT NULL DEFAULT 'ANYTIME',
    scheduled_time TEXT,
    weekly_target_days INTEGER NOT NULL DEFAULT 4,
    default_execution_mode TEXT NOT NULL DEFAULT 'MANUAL',
    steps_config JSONB NOT NULL DEFAULT '[]'::jsonb,
    task_link JSONB,
    entity_ref JSONB,
    metric_binding JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT quest_templates_kind_chk CHECK (kind IN ('ROUTINE', 'CHECKLIST', 'HABIT_TREND')),
    CONSTRAINT quest_templates_slot_chk CHECK (day_slot IN ('MORNING', 'DAY', 'EVENING', 'ANYTIME')),
    CONSTRAINT quest_templates_exec_chk CHECK (default_execution_mode IN ('MANUAL', 'ASSISTED', 'DELEGATED'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_quest_templates_board ON quest_templates(board_id, is_archived, sort_order)`,
  `CREATE INDEX IF NOT EXISTS idx_quest_templates_entity ON quest_templates ((entity_ref->>'system'), (entity_ref->>'entityId')) WHERE entity_ref IS NOT NULL`,

  `CREATE TABLE IF NOT EXISTS quest_daily_runs (
    id TEXT PRIMARY KEY,
    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    template_id TEXT NOT NULL REFERENCES quest_templates(id) ON DELETE CASCADE,
    date_key TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'OPEN',
    value_numeric DOUBLE PRECISION,
    note_text TEXT,
    completed_at TIMESTAMPTZ,
    completed_by TEXT,
    task_sync_snapshot JSONB,
    projected_note_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (template_id, date_key),
    CONSTRAINT quest_daily_runs_status_chk CHECK (status IN ('OPEN', 'IN_PROGRESS', 'DELEGATED', 'NEEDS_REVIEW', 'DONE', 'SKIPPED'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_quest_daily_runs_board_date ON quest_daily_runs(board_id, date_key)`,
  `CREATE INDEX IF NOT EXISTS idx_quest_daily_runs_template_date ON quest_daily_runs(template_id, date_key DESC)`,

  `CREATE TABLE IF NOT EXISTS quest_step_runs (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES quest_daily_runs(id) ON DELETE CASCADE,
    step_id TEXT NOT NULL,
    title TEXT NOT NULL,
    emoji TEXT,
    schedule_label TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'OPEN',
    execution_mode TEXT NOT NULL DEFAULT 'MANUAL',
    external_url TEXT,
    prompt_url TEXT,
    entity_ref JSONB,
    task_link JSONB,
    confirmed_by TEXT,
    confirmed_at TIMESTAMPTZ,
    artifact_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (run_id, step_id),
    CONSTRAINT quest_step_runs_status_chk CHECK (status IN ('OPEN', 'IN_PROGRESS', 'DELEGATED', 'NEEDS_REVIEW', 'DONE', 'SKIPPED')),
    CONSTRAINT quest_step_runs_exec_chk CHECK (execution_mode IN ('MANUAL', 'ASSISTED', 'DELEGATED'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_quest_step_runs_run ON quest_step_runs(run_id, sort_order)`,
  `CREATE INDEX IF NOT EXISTS idx_quest_step_runs_entity ON quest_step_runs ((entity_ref->>'system'), (entity_ref->>'entityId')) WHERE entity_ref IS NOT NULL`,

  `CREATE TABLE IF NOT EXISTS quest_metric_readings (
    id TEXT PRIMARY KEY,
    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    date_key TEXT NOT NULL,
    source TEXT NOT NULL,
    metric_key TEXT NOT NULL,
    value DOUBLE PRECISION NOT NULL,
    unit TEXT,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_quest_metrics_board_date ON quest_metric_readings(board_id, date_key, metric_key)`,
];
