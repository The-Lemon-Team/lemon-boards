/**
 * Lemon Quests — isolated domain contracts hosted inside Lemon Boards.
 *
 * Recurring quest templates, daily runs, step executions, habit trends and
 * metric bindings live in their own tables (`quest_*`) and never pollute
 * `board_notes`.
 */

export type QuestKind = 'ROUTINE' | 'CHECKLIST' | 'HABIT_TREND';
export type QuestDaySlot = 'MORNING' | 'DAY' | 'EVENING' | 'ANYTIME';
export type QuestExecutionMode = 'MANUAL' | 'ASSISTED' | 'DELEGATED';
export type QuestStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'DELEGATED'
  | 'NEEDS_REVIEW'
  | 'DONE'
  | 'SKIPPED';
export type QuestTrendDirection = 'UP' | 'STEADY' | 'DOWN';
export type QuestMetricSource = 'manual' | 'miband' | 'predictor';
export type QuestMetricOperator = '>=' | '<=';
export type QuestMetricMode = 'SUGGEST' | 'AUTO_COMPLETE';

/** Universal pointer from a quest or step to an external entity (e.g. a Predictor topic). */
export interface QuestEntityRef {
  system: string;
  entityType: string;
  entityId: string;
  label?: string | null;
  url?: string | null;
}

/** Optional soft-link to a Lemon Tasks card or a specific checklist todoItem. */
export interface QuestTaskLink {
  taskId: string;
  taskKey: string;
  boardId: string;
  todoId?: string | null;
  title: string;
  cachedStatus?: string | null;
  cachedTodoStatus?: string | null;
  syncedAt?: string | null;
}

/** Future-ready declarative rule connecting a quest to telemetry (e.g. Mi Band steps). */
export interface QuestMetricBinding {
  source: QuestMetricSource;
  metricKey: string;
  operator: QuestMetricOperator;
  threshold: number;
  unit?: string | null;
  mode: QuestMetricMode;
}

export interface QuestStepConfig {
  id: string;
  title: string;
  emoji?: string | null;
  scheduleLabel?: string | null;
  externalUrl?: string | null;
  promptUrl?: string | null;
  executionMode?: QuestExecutionMode;
  entityRef?: QuestEntityRef | null;
  taskLink?: QuestTaskLink | null;
  sortOrder: number;
}

export interface QuestTemplateView {
  id: string;
  boardId: string;
  kind: QuestKind;
  title: string;
  description: string | null;
  icon: string;
  accentColor: string;
  sortOrder: number;
  isArchived: boolean;
  daySlot: QuestDaySlot;
  scheduledTime: string | null;
  weeklyTargetDays: number;
  defaultExecutionMode: QuestExecutionMode;
  stepsConfig: QuestStepConfig[];
  taskLink: QuestTaskLink | null;
  entityRef: QuestEntityRef | null;
  metricBinding: QuestMetricBinding | null;
  createdAt: string;
  updatedAt: string;
}

export interface QuestStepRunView {
  id: string;
  runId: string;
  stepId: string;
  title: string;
  emoji: string | null;
  scheduleLabel: string | null;
  sortOrder: number;
  status: QuestStatus;
  executionMode: QuestExecutionMode;
  externalUrl: string | null;
  promptUrl: string | null;
  entityRef: QuestEntityRef | null;
  taskLink: QuestTaskLink | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
  artifactNote: string | null;
  /** Live enrichment populated from lemon-predictor when reachable (never persisted in Predictor DB). */
  predictorReportPresent?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QuestRunProgress {
  total: number;
  completed: number;
  needsReview: number;
  delegated: number;
  percent: number;
}

export interface QuestHabitWeekDay {
  dateKey: string;
  label: string;
  completed: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export interface QuestHabitStatsView {
  weeklyTargetDays: number;
  weekCompletedCount: number;
  weekGoalMet: boolean;
  currentWeeklyStreak: number;
  bestWeeklyStreak: number;
  recent7DaysCount: number;
  prev7DaysCount: number;
  last30DaysCount: number;
  trend: QuestTrendDirection;
  weekDays: QuestHabitWeekDay[];
}

export interface QuestDailyRunView {
  id: string;
  boardId: string;
  templateId: string;
  dateKey: string;
  status: QuestStatus;
  valueNumeric: number | null;
  noteText: string | null;
  completedAt: string | null;
  completedBy: string | null;
  taskSyncSnapshot: Record<string, unknown> | null;
  projectedNoteId: string | null;
  template: QuestTemplateView;
  steps: QuestStepRunView[];
  progress: QuestRunProgress;
  habitStats?: QuestHabitStatsView;
  metricHint?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QuestDaySummary {
  routineTotal: number;
  routineCompleted: number;
  checklistStepsTotal: number;
  checklistStepsCompleted: number;
  checklistNeedsReview: number;
  habitTotal: number;
  habitCompletedToday: number;
  overallPercent: number;
}

export interface QuestDayBundleView {
  boardId: string;
  boardSlug: string;
  dateKey: string;
  routines: QuestDailyRunView[];
  checklists: QuestDailyRunView[];
  habits: QuestDailyRunView[];
  summary: QuestDaySummary;
  predictorReachable: boolean;
  tasksBridgeReachable: boolean;
}

export interface QuestMetricReadingView {
  id: string;
  boardId: string;
  dateKey: string;
  source: string;
  metricKey: string;
  value: number;
  unit: string | null;
  payload: Record<string, unknown>;
  recordedAt: string;
}

/** Response shape for the internal cross-project pill (<lemon-internal-quest-pill>). */
export interface QuestInternalEntityMatchView {
  boardId: string;
  boardSlug: string;
  boardTitle: string;
  templateId: string;
  questTitle: string;
  questKind: QuestKind;
  runId: string;
  dateKey: string;
  stepId: string | null;
  stepTitle: string | null;
  status: QuestStatus;
  executionMode: QuestExecutionMode;
  progress: QuestRunProgress;
  openUrlPath: string;
}

/* ─────────────────────────── Input contracts ─────────────────────────── */

export interface CreateQuestTemplateInput {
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
}

export interface UpdateQuestTemplateInput extends Partial<CreateQuestTemplateInput> {
  isArchived?: boolean;
}

export interface ToggleQuestRunInput {
  dateKey?: string;
  status?: QuestStatus;
  valueNumeric?: number | null;
  noteText?: string | null;
  completedBy?: string | null;
}

export interface UpdateQuestStepRunInput {
  status?: QuestStatus;
  executionMode?: QuestExecutionMode;
  artifactNote?: string | null;
  confirmedBy?: string | null;
  externalUrl?: string | null;
}

export interface LinkQuestToTaskInput {
  templateId: string;
  stepId?: string | null;
  dateKey?: string | null;
  taskId: string;
  taskKey: string;
  boardId: string;
  todoId?: string | null;
  title: string;
}

export interface CreateTaskFromQuestInput {
  templateId: string;
  stepId?: string | null;
  dateKey?: string | null;
  tasksBoardId: string;
  existingTaskId?: string | null;
  title?: string;
  description?: string;
  includeStepsAsTodos?: boolean;
}

export interface IngestQuestMetricInput {
  dateKey?: string;
  source: string;
  metricKey: string;
  value: number;
  unit?: string | null;
  payload?: Record<string, unknown>;
}
