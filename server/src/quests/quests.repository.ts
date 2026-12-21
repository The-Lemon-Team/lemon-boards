import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  QuestDailyRunView,
  QuestDaySlot,
  QuestEntityRef,
  QuestExecutionMode,
  QuestKind,
  QuestMetricBinding,
  QuestMetricReadingView,
  QuestStatus,
  QuestStepConfig,
  QuestStepRunView,
  QuestTaskLink,
  QuestTemplateView,
} from '@lemon/boards-sdk';
import { DatabaseService } from '../database/database.service';

export interface RawQuestRunRow {
  id: string;
  board_id: string;
  template_id: string;
  date_key: string;
  status: QuestStatus;
  value_numeric: number | null;
  note_text: string | null;
  completed_at: Date | string | null;
  completed_by: string | null;
  task_sync_snapshot: Record<string, unknown> | null;
  projected_note_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(v: Date | string | null | undefined): string | null {
  if (!v) return null;
  return new Date(v).toISOString();
}

export function mapTemplateRow(r: any): QuestTemplateView {
  return {
    id: r.id,
    boardId: r.board_id,
    kind: r.kind as QuestKind,
    title: r.title,
    description: r.description ?? null,
    icon: r.icon || '🎯',
    accentColor: r.accent_color || 'lavender',
    sortOrder: Number(r.sort_order ?? 0),
    isArchived: Boolean(r.is_archived),
    daySlot: (r.day_slot || 'ANYTIME') as QuestDaySlot,
    scheduledTime: r.scheduled_time ?? null,
    weeklyTargetDays: Number(r.weekly_target_days ?? 4),
    defaultExecutionMode: (r.default_execution_mode || 'MANUAL') as QuestExecutionMode,
    stepsConfig: Array.isArray(r.steps_config) ? r.steps_config : [],
    taskLink: (r.task_link ?? null) as QuestTaskLink | null,
    entityRef: (r.entity_ref ?? null) as QuestEntityRef | null,
    metricBinding: (r.metric_binding ?? null) as QuestMetricBinding | null,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

export function mapStepRunRow(r: any): QuestStepRunView {
  return {
    id: r.id,
    runId: r.run_id,
    stepId: r.step_id,
    title: r.title,
    emoji: r.emoji ?? null,
    scheduleLabel: r.schedule_label ?? null,
    sortOrder: Number(r.sort_order ?? 0),
    status: r.status as QuestStatus,
    executionMode: (r.execution_mode || 'MANUAL') as QuestExecutionMode,
    externalUrl: r.external_url ?? null,
    promptUrl: r.prompt_url ?? null,
    entityRef: (r.entity_ref ?? null) as QuestEntityRef | null,
    taskLink: (r.task_link ?? null) as QuestTaskLink | null,
    confirmedBy: r.confirmed_by ?? null,
    confirmedAt: toIso(r.confirmed_at),
    artifactNote: r.artifact_note ?? null,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

@Injectable()
export class QuestsRepository {
  constructor(private readonly db: DatabaseService) {}

  async listTemplates(boardId: string, includeArchived = false): Promise<QuestTemplateView[]> {
    this.db.ensureAvailable();
    const res = await this.db.query(
      `SELECT * FROM quest_templates
       WHERE board_id = $1 ${includeArchived ? '' : 'AND is_archived = FALSE'}
       ORDER BY sort_order ASC, created_at ASC`,
      [boardId],
    );
    return res.rows.map(mapTemplateRow);
  }

  async findTemplateById(id: string): Promise<QuestTemplateView | null> {
    this.db.ensureAvailable();
    const res = await this.db.query(`SELECT * FROM quest_templates WHERE id = $1`, [id]);
    return res.rows[0] ? mapTemplateRow(res.rows[0]) : null;
  }

  async createTemplate(input: {
    id?: string;
    boardId: string;
    kind: QuestKind;
    title: string;
    description?: string | null;
    icon?: string;
    accentColor?: string;
    sortOrder?: number;
    daySlot?: QuestDaySlot;
    scheduledTime?: string | null;
    weeklyTargetDays?: number;
    defaultExecutionMode?: QuestExecutionMode;
    stepsConfig?: QuestStepConfig[];
    taskLink?: QuestTaskLink | null;
    entityRef?: QuestEntityRef | null;
    metricBinding?: QuestMetricBinding | null;
  }): Promise<QuestTemplateView> {
    this.db.ensureAvailable();
    const id = input.id || `qt-${crypto.randomUUID().slice(0, 12)}`;
    const steps = (input.stepsConfig ?? []).map((s, idx) => ({
      ...s,
      id: s.id?.trim() || `step-${idx + 1}`,
      title: s.title?.trim() || `Шаг ${idx + 1}`,
      sortOrder: s.sortOrder ?? idx,
      executionMode: s.executionMode ?? input.defaultExecutionMode ?? 'MANUAL',
    }));
    const res = await this.db.query(
      `INSERT INTO quest_templates
       (id, board_id, kind, title, description, icon, accent_color, sort_order, day_slot, scheduled_time, weekly_target_days, default_execution_mode, steps_config, task_link, entity_ref, metric_binding)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb)
       RETURNING *`,
      [
        id,
        input.boardId,
        input.kind,
        input.title.trim(),
        input.description ?? null,
        input.icon || '🎯',
        input.accentColor || 'lavender',
        input.sortOrder ?? 0,
        input.daySlot || 'ANYTIME',
        input.scheduledTime ?? null,
        input.weeklyTargetDays ?? (input.kind === 'ROUTINE' ? 7 : 4),
        input.defaultExecutionMode || 'MANUAL',
        JSON.stringify(steps),
        input.taskLink ? JSON.stringify(input.taskLink) : null,
        input.entityRef ? JSON.stringify(input.entityRef) : null,
        input.metricBinding ? JSON.stringify(input.metricBinding) : null,
      ],
    );
    return mapTemplateRow(res.rows[0]);
  }

  async updateTemplate(
    id: string,
    patch: {
      kind?: QuestKind;
      title?: string;
      description?: string | null;
      icon?: string;
      accentColor?: string;
      sortOrder?: number;
      isArchived?: boolean;
      daySlot?: QuestDaySlot;
      scheduledTime?: string | null;
      weeklyTargetDays?: number;
      defaultExecutionMode?: QuestExecutionMode;
      stepsConfig?: QuestStepConfig[];
      taskLink?: QuestTaskLink | null;
      entityRef?: QuestEntityRef | null;
      metricBinding?: QuestMetricBinding | null;
    },
  ): Promise<QuestTemplateView | null> {
    this.db.ensureAvailable();
    const existing = await this.findTemplateById(id);
    if (!existing) return null;
    const nextSteps =
      patch.stepsConfig !== undefined
        ? patch.stepsConfig.map((s, idx) => ({
            ...s,
            id: s.id?.trim() || `step-${idx + 1}`,
            title: s.title?.trim() || `Шаг ${idx + 1}`,
            sortOrder: s.sortOrder ?? idx,
            executionMode:
              s.executionMode ?? patch.defaultExecutionMode ?? existing.defaultExecutionMode,
          }))
        : existing.stepsConfig;
    const res = await this.db.query(
      `UPDATE quest_templates SET
         kind = $2,
         title = $3,
         description = $4,
         icon = $5,
         accent_color = $6,
         sort_order = $7,
         is_archived = $8,
         day_slot = $9,
         scheduled_time = $10,
         weekly_target_days = $11,
         default_execution_mode = $12,
         steps_config = $13::jsonb,
         task_link = $14::jsonb,
         entity_ref = $15::jsonb,
         metric_binding = $16::jsonb,
         updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        patch.kind ?? existing.kind,
        patch.title !== undefined ? patch.title.trim() : existing.title,
        patch.description !== undefined ? patch.description : existing.description,
        patch.icon ?? existing.icon,
        patch.accentColor ?? existing.accentColor,
        patch.sortOrder ?? existing.sortOrder,
        patch.isArchived ?? existing.isArchived,
        patch.daySlot ?? existing.daySlot,
        patch.scheduledTime !== undefined ? patch.scheduledTime : existing.scheduledTime,
        patch.weeklyTargetDays ?? existing.weeklyTargetDays,
        patch.defaultExecutionMode ?? existing.defaultExecutionMode,
        JSON.stringify(nextSteps),
        patch.taskLink !== undefined
          ? patch.taskLink
            ? JSON.stringify(patch.taskLink)
            : null
          : existing.taskLink
            ? JSON.stringify(existing.taskLink)
            : null,
        patch.entityRef !== undefined
          ? patch.entityRef
            ? JSON.stringify(patch.entityRef)
            : null
          : existing.entityRef
            ? JSON.stringify(existing.entityRef)
            : null,
        patch.metricBinding !== undefined
          ? patch.metricBinding
            ? JSON.stringify(patch.metricBinding)
            : null
          : existing.metricBinding
            ? JSON.stringify(existing.metricBinding)
            : null,
      ],
    );
    return res.rows[0] ? mapTemplateRow(res.rows[0]) : null;
  }

  async deleteTemplate(id: string): Promise<boolean> {
    this.db.ensureAvailable();
    const res = await this.db.query(`DELETE FROM quest_templates WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  }

  /** Idempotently ensures daily run rows (and checklist step runs) exist for all active templates. */
  async ensureDailyRuns(
    boardId: string,
    dateKey: string,
    templates: QuestTemplateView[],
  ): Promise<{ runs: RawQuestRunRow[]; stepsByRunId: Map<string, QuestStepRunView[]> }> {
    this.db.ensureAvailable();
    if (templates.length === 0) {
      return { runs: [], stepsByRunId: new Map() };
    }

    await this.db.withTransaction(async (client) => {
      for (const tpl of templates) {
        const runId = `qr-${crypto.createHash('sha1').update(`${tpl.id}:${dateKey}`).digest('hex').slice(0, 14)}`;
        await client.query(
          `INSERT INTO quest_daily_runs (id, board_id, template_id, date_key, status)
           VALUES ($1,$2,$3,$4,'OPEN')
           ON CONFLICT (template_id, date_key) DO NOTHING`,
          [runId, boardId, tpl.id, dateKey],
        );

        if (tpl.kind === 'CHECKLIST' && tpl.stepsConfig.length > 0) {
          const runRes = await client.query<{ id: string }>(
            `SELECT id FROM quest_daily_runs WHERE template_id = $1 AND date_key = $2`,
            [tpl.id, dateKey],
          );
          const actualRunId = runRes.rows[0]?.id;
          if (!actualRunId) continue;

          for (const step of tpl.stepsConfig) {
            const stepRowId = `qs-${crypto.createHash('sha1').update(`${actualRunId}:${step.id}`).digest('hex').slice(0, 14)}`;
            await client.query(
              `INSERT INTO quest_step_runs
               (id, run_id, step_id, title, emoji, schedule_label, sort_order, status, execution_mode, external_url, prompt_url, entity_ref, task_link)
               VALUES ($1,$2,$3,$4,$5,$6,$7,'OPEN',$8,$9,$10,$11::jsonb,$12::jsonb)
               ON CONFLICT (run_id, step_id) DO UPDATE SET
                 title = EXCLUDED.title,
                 emoji = EXCLUDED.emoji,
                 schedule_label = EXCLUDED.schedule_label,
                 sort_order = EXCLUDED.sort_order,
                 external_url = EXCLUDED.external_url,
                 prompt_url = EXCLUDED.prompt_url,
                 entity_ref = COALESCE(EXCLUDED.entity_ref, quest_step_runs.entity_ref),
                 task_link = COALESCE(EXCLUDED.task_link, quest_step_runs.task_link)`,
              [
                stepRowId,
                actualRunId,
                step.id,
                step.title,
                step.emoji ?? null,
                step.scheduleLabel ?? null,
                step.sortOrder ?? 0,
                step.executionMode || tpl.defaultExecutionMode || 'MANUAL',
                step.externalUrl ?? null,
                step.promptUrl ?? null,
                step.entityRef ? JSON.stringify(step.entityRef) : null,
                step.taskLink ? JSON.stringify(step.taskLink) : null,
              ],
            );
          }
        }
      }
    });

    const runsRes = await this.db.query<RawQuestRunRow>(
      `SELECT * FROM quest_daily_runs
       WHERE board_id = $1 AND date_key = $2`,
      [boardId, dateKey],
    );
    const runIds = runsRes.rows.map((r) => r.id);
    const stepsByRunId = new Map<string, QuestStepRunView[]>();
    if (runIds.length > 0) {
      const stepsRes = await this.db.query(
        `SELECT * FROM quest_step_runs
         WHERE run_id = ANY($1::text[])
         ORDER BY sort_order ASC, created_at ASC`,
        [runIds],
      );
      for (const row of stepsRes.rows) {
        const mapped = mapStepRunRow(row);
        const list = stepsByRunId.get(mapped.runId) ?? [];
        list.push(mapped);
        stepsByRunId.set(mapped.runId, list);
      }
    }
    return { runs: runsRes.rows, stepsByRunId };
  }

  async findRunById(runId: string): Promise<RawQuestRunRow | null> {
    this.db.ensureAvailable();
    const res = await this.db.query<RawQuestRunRow>(
      `SELECT * FROM quest_daily_runs WHERE id = $1`,
      [runId],
    );
    return res.rows[0] ?? null;
  }

  async updateRun(
    runId: string,
    patch: {
      status?: QuestStatus;
      valueNumeric?: number | null;
      noteText?: string | null;
      completedAt?: string | null;
      completedBy?: string | null;
      taskSyncSnapshot?: Record<string, unknown> | null;
      projectedNoteId?: string | null;
    },
  ): Promise<RawQuestRunRow | null> {
    this.db.ensureAvailable();
    const existing = await this.findRunById(runId);
    if (!existing) return null;
    const res = await this.db.query<RawQuestRunRow>(
      `UPDATE quest_daily_runs SET
         status = $2,
         value_numeric = $3,
         note_text = $4,
         completed_at = $5::timestamptz,
         completed_by = $6,
         task_sync_snapshot = $7::jsonb,
         projected_note_id = $8,
         updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        runId,
        patch.status ?? existing.status,
        patch.valueNumeric !== undefined ? patch.valueNumeric : existing.value_numeric,
        patch.noteText !== undefined ? patch.noteText : existing.note_text,
        patch.completedAt !== undefined ? patch.completedAt : toIso(existing.completed_at),
        patch.completedBy !== undefined ? patch.completedBy : existing.completed_by,
        patch.taskSyncSnapshot !== undefined
          ? patch.taskSyncSnapshot
            ? JSON.stringify(patch.taskSyncSnapshot)
            : null
          : existing.task_sync_snapshot
            ? JSON.stringify(existing.task_sync_snapshot)
            : null,
        patch.projectedNoteId !== undefined ? patch.projectedNoteId : existing.projected_note_id,
      ],
    );
    return res.rows[0] ?? null;
  }

  async findStepRun(runId: string, stepId: string): Promise<QuestStepRunView | null> {
    this.db.ensureAvailable();
    const res = await this.db.query(
      `SELECT * FROM quest_step_runs WHERE run_id = $1 AND step_id = $2`,
      [runId, stepId],
    );
    return res.rows[0] ? mapStepRunRow(res.rows[0]) : null;
  }

  async listStepsForRun(runId: string): Promise<QuestStepRunView[]> {
    this.db.ensureAvailable();
    const res = await this.db.query(
      `SELECT * FROM quest_step_runs WHERE run_id = $1 ORDER BY sort_order ASC, created_at ASC`,
      [runId],
    );
    return res.rows.map(mapStepRunRow);
  }

  async updateStepRun(
    runId: string,
    stepId: string,
    patch: {
      status?: QuestStatus;
      executionMode?: QuestExecutionMode;
      artifactNote?: string | null;
      confirmedBy?: string | null;
      confirmedAt?: string | null;
      externalUrl?: string | null;
      taskLink?: QuestTaskLink | null;
    },
  ): Promise<QuestStepRunView | null> {
    this.db.ensureAvailable();
    const existing = await this.findStepRun(runId, stepId);
    if (!existing) return null;
    const res = await this.db.query(
      `UPDATE quest_step_runs SET
         status = $3,
         execution_mode = $4,
         artifact_note = $5,
         confirmed_by = $6,
         confirmed_at = $7::timestamptz,
         external_url = $8,
         task_link = $9::jsonb,
         updated_at = NOW()
       WHERE run_id = $1 AND step_id = $2
       RETURNING *`,
      [
        runId,
        stepId,
        patch.status ?? existing.status,
        patch.executionMode ?? existing.executionMode,
        patch.artifactNote !== undefined ? patch.artifactNote : existing.artifactNote,
        patch.confirmedBy !== undefined ? patch.confirmedBy : existing.confirmedBy,
        patch.confirmedAt !== undefined ? patch.confirmedAt : existing.confirmedAt,
        patch.externalUrl !== undefined ? patch.externalUrl : existing.externalUrl,
        patch.taskLink !== undefined
          ? patch.taskLink
            ? JSON.stringify(patch.taskLink)
            : null
          : existing.taskLink
            ? JSON.stringify(existing.taskLink)
            : null,
      ],
    );
    return res.rows[0] ? mapStepRunRow(res.rows[0]) : null;
  }

  async getCompletedDateKeysMap(
    templateIds: string[],
    sinceDateKey: string,
  ): Promise<Map<string, string[]>> {
    this.db.ensureAvailable();
    const map = new Map<string, string[]>();
    if (templateIds.length === 0) return map;
    const res = await this.db.query<{ template_id: string; date_key: string }>(
      `SELECT template_id, date_key
       FROM quest_daily_runs
       WHERE template_id = ANY($1::text[])
         AND date_key >= $2
         AND status = 'DONE'
       ORDER BY date_key ASC`,
      [templateIds, sinceDateKey],
    );
    for (const row of res.rows) {
      const list = map.get(row.template_id) ?? [];
      list.push(row.date_key);
      map.set(row.template_id, list);
    }
    return map;
  }

  async recordMetric(input: {
    boardId: string;
    dateKey: string;
    source: string;
    metricKey: string;
    value: number;
    unit?: string | null;
    payload?: Record<string, unknown>;
  }): Promise<QuestMetricReadingView> {
    this.db.ensureAvailable();
    const id = `qm-${crypto.randomUUID().slice(0, 12)}`;
    const res = await this.db.query(
      `INSERT INTO quest_metric_readings (id, board_id, date_key, source, metric_key, value, unit, payload)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)
       RETURNING *`,
      [
        id,
        input.boardId,
        input.dateKey,
        input.source.trim(),
        input.metricKey.trim(),
        input.value,
        input.unit ?? null,
        JSON.stringify(input.payload ?? {}),
      ],
    );
    const r = res.rows[0];
    return {
      id: r.id,
      boardId: r.board_id,
      dateKey: r.date_key,
      source: r.source,
      metricKey: r.metric_key,
      value: Number(r.value),
      unit: r.unit ?? null,
      payload: r.payload ?? {},
      recordedAt: new Date(r.recorded_at).toISOString(),
    };
  }

  async getLatestMetricsForDay(boardId: string, dateKey: string): Promise<Map<string, number>> {
    this.db.ensureAvailable();
    const res = await this.db.query<{ metric_key: string; value: number }>(
      `SELECT DISTINCT ON (metric_key) metric_key, value
       FROM quest_metric_readings
       WHERE board_id = $1 AND date_key = $2
       ORDER BY metric_key, recorded_at DESC`,
      [boardId, dateKey],
    );
    const map = new Map<string, number>();
    for (const r of res.rows) {
      map.set(r.metric_key, Number(r.value));
    }
    return map;
  }

  /** Finds active quest templates matching an external entity ref (template-level or inside steps_config). */
  async findTemplatesMatchingEntity(
    system: string,
    entityId: string,
  ): Promise<Array<{ template: QuestTemplateView; boardSlug: string; boardTitle: string; privacy: string; allowAgents: boolean; stepConfig: QuestStepConfig | null }>> {
    this.db.ensureAvailable();
    const res = await this.db.query(
      `SELECT qt.*, b.slug AS board_slug, b.title AS board_title, b.privacy AS board_privacy, b.allow_agents AS board_allow_agents
       FROM quest_templates qt
       JOIN boards b ON b.id = qt.board_id
       WHERE qt.is_archived = FALSE
         AND b.is_archived = FALSE
         AND (
           (qt.entity_ref->>'system' = $1 AND qt.entity_ref->>'entityId' = $2)
           OR EXISTS (
             SELECT 1 FROM jsonb_array_elements(qt.steps_config) AS step
             WHERE step->'entityRef'->>'system' = $1
               AND step->'entityRef'->>'entityId' = $2
           )
         )
       ORDER BY qt.sort_order ASC, qt.created_at ASC`,
      [system, entityId],
    );
    return res.rows.map((r) => {
      const template = mapTemplateRow(r);
      const stepConfig =
        template.stepsConfig.find(
          (s) => s.entityRef?.system === system && s.entityRef?.entityId === entityId,
        ) ?? null;
      return {
        template,
        boardSlug: r.board_slug,
        boardTitle: r.board_title,
        privacy: r.board_privacy,
        allowAgents: Boolean(r.board_allow_agents),
        stepConfig,
      };
    });
  }
}

export type HydratedQuestRun = QuestDailyRunView;
