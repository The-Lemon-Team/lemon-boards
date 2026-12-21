import {
  QuestHabitStatsView,
  QuestHabitWeekDay,
  QuestRunProgress,
  QuestStepRunView,
  QuestTrendDirection,
} from './quests.types';

export interface CanonicalPredictorTopicSeed {
  topicId: string;
  title: string;
  shortTitle: string;
  emoji: string;
  scheduleLabelUtc: string;
  drivePromptUrl: string;
}

/**
 * Offline fallback catalog matching the 11 canonical topics in `lemon-predictor`.
 * Live topics are fetched from `LEMON_PREDICTOR_API_URL/topics` when reachable.
 */
export const CANONICAL_PREDICTOR_TOPICS: readonly CanonicalPredictorTopicSeed[] = [
  {
    topicId: 'topic_open_weight_vs_closed',
    title: 'Open-weight против закрытых ИИ-моделей',
    shortTitle: 'Open-weight vs Closed',
    emoji: '🔓',
    scheduleLabelUtc: '07:30 UTC',
    drivePromptUrl: 'https://docs.google.com/document/d/1Z3sWHulz2Rf4HqQ2l8q9gb_15bIRhfvF5_25f3Zx4o/edit',
  },
  {
    topicId: 'topic_autonomous_swe',
    title: 'Автономная разработка ПО',
    shortTitle: 'Autonomous SWE',
    emoji: '🧠',
    scheduleLabelUtc: '08:00 UTC',
    drivePromptUrl: 'https://docs.google.com/document/d/1QPPDMo4y2aPApoX4PWvzREYjVYkXuH9Wzo6xF74334c/edit',
  },
  {
    topicId: 'topic_fault_tolerant_quantum',
    title: 'Квантовые вычисления с коррекцией ошибок',
    shortTitle: 'Fault-Tolerant Quantum',
    emoji: '⚛️',
    scheduleLabelUtc: '08:30 UTC',
    drivePromptUrl: 'https://docs.google.com/document/d/1hX2M0U3160GkIskGrltlm9r4dJtLLr1h9XrI2yeC_q4/edit',
  },
  {
    topicId: 'topic_memory_safe_systems',
    title: 'Безопасные языки в системном ПО',
    shortTitle: 'Memory-Safe Systems',
    emoji: '🦀',
    scheduleLabelUtc: '09:00 UTC',
    drivePromptUrl: 'https://docs.google.com/document/d/1kRQJlAeklwx8CA7t6zn2mMM3t7ggSKCXxzTd_pyHwWc/edit',
  },
  {
    topicId: 'topic_post_quantum_crypto',
    title: 'Постквантовая криптография (PQC)',
    shortTitle: 'Post-Quantum Crypto',
    emoji: '🔐',
    scheduleLabelUtc: '10:00 UTC',
    drivePromptUrl: 'https://docs.google.com/document/d/1-_Dd0QI2EssRelxttvBMKk1o31H7teW-V0MSDvR294g/edit',
  },
  {
    topicId: 'topic_wasm_cloud_runtimes',
    title: 'Эволюция сред исполнения (Wasm и альтернативы контейнерам)',
    shortTitle: 'Wasm Cloud Runtimes',
    emoji: '🕸️',
    scheduleLabelUtc: '11:00 UTC',
    drivePromptUrl: 'https://docs.google.com/document/d/1QHXvWKpSQHnE0aVgSI4mhPhCS_iFlxyh_noqP1I4NMI/edit',
  },
  {
    topicId: 'topic_cuda_alternatives',
    title: 'Разрушение монополии CUDA',
    shortTitle: 'CUDA Alternatives',
    emoji: '🔥',
    scheduleLabelUtc: '13:00 UTC',
    drivePromptUrl: 'https://docs.google.com/document/d/1aqcfPD9e93Hxptde6lHrOOfC_meFUSRAPbarlEpLOOE/edit',
  },
  {
    topicId: 'topic_reusable_heavy_space',
    title: 'Многоразовый тяжёлый космос и орбитальная экономика',
    shortTitle: 'Reusable Heavy Space',
    emoji: '🚀',
    scheduleLabelUtc: '14:00 UTC',
    drivePromptUrl: 'https://docs.google.com/document/d/13WCwj7vHyj4-8CzWW5dvUVXC-XzA9BZmWIdoQAQlRZQ/edit',
  },
  {
    topicId: 'topic_ai_drug_discovery',
    title: 'AI в разработке лекарств',
    shortTitle: 'AI Drug Discovery',
    emoji: '🧪',
    scheduleLabelUtc: '15:00 UTC',
    drivePromptUrl: 'https://docs.google.com/document/d/1nOqTo6Ciqqx_HclMunVmhQLA9UDyfg2BFJcumUj_Qfg/edit',
  },
  {
    topicId: 'topic_ai_datacenter_energy_smr',
    title: 'Энергетика для дата-центров (SMR и новая генерация)',
    shortTitle: 'AI Datacenter Energy & SMR',
    emoji: '☢️',
    scheduleLabelUtc: '16:00 UTC',
    drivePromptUrl: 'https://docs.google.com/document/d/15iFqmmmfQI_AI1Y5_AZr_BdOMDoQixqDfjlVFc9qcb0/edit',
  },
  {
    topicId: 'topic_ai_regulation_copyright',
    title: 'Регулирование и авторское право в ИИ',
    shortTitle: 'AI Regulation & Copyright',
    emoji: '⚖️',
    scheduleLabelUtc: '17:00 UTC',
    drivePromptUrl: 'https://docs.google.com/document/d/1gN_RHxB4g34Xa1YzG9TpmiPowvxjvFmJmRXkECKRa4A/edit',
  },
];

const WEEKDAY_LABELS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] as const;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Formats a Date as YYYY-MM-DD in Europe/Moscow time. */
export function getMoscowDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function isValidDateKey(value?: string | null): value is string {
  return typeof value === 'string' && DATE_KEY_RE.test(value.trim());
}

/** Pure UTC calendar arithmetic on YYYY-MM-DD keys (DST-safe). */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/** Returns ISO weekday index: 0 = Monday, ..., 6 = Sunday. */
function isoWeekdayIndex(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return (dt.getUTCDay() + 6) % 7;
}

export function getIsoWeekStart(dateKey: string): string {
  return shiftDateKey(dateKey, -isoWeekdayIndex(dateKey));
}

export function computeRunProgress(
  steps: ReadonlyArray<Pick<QuestStepRunView, 'status'>>,
): QuestRunProgress {
  const total = steps.length;
  if (total === 0) {
    return { total: 0, completed: 0, needsReview: 0, delegated: 0, percent: 0 };
  }
  let completed = 0;
  let needsReview = 0;
  let delegated = 0;
  for (const s of steps) {
    if (s.status === 'DONE' || s.status === 'SKIPPED') completed += 1;
    else if (s.status === 'NEEDS_REVIEW') needsReview += 1;
    else if (s.status === 'DELEGATED') delegated += 1;
  }
  return {
    total,
    completed,
    needsReview,
    delegated,
    percent: Math.round((completed / total) * 100),
  };
}

/**
 * Computes soft habit analytics:
 * - Current ISO week Mon..Sun dots & goal completion
 * - Soft weekly streak (consecutive weeks hitting `weeklyTargetDays`;
 *   an unfinished current week does NOT break the streak mid-week!)
 * - Rolling 7-day trend vs the preceding 7 days (`UP` / `STEADY` / `DOWN`)
 */
export function computeHabitStats(
  completedDateKeys: readonly string[],
  weeklyTargetDays: number,
  referenceDateKey: string,
): QuestHabitStatsView {
  const target = Math.max(1, Math.min(7, Math.round(weeklyTargetDays || 4)));
  const doneSet = new Set(completedDateKeys.filter((k) => isValidDateKey(k)));

  const currentWeekStart = getIsoWeekStart(referenceDateKey);
  const weekDays: QuestHabitWeekDay[] = [];
  let weekCompletedCount = 0;

  for (let i = 0; i < 7; i++) {
    const dk = shiftDateKey(currentWeekStart, i);
    const completed = doneSet.has(dk);
    if (completed) weekCompletedCount += 1;
    weekDays.push({
      dateKey: dk,
      label: WEEKDAY_LABELS[i],
      completed,
      isToday: dk === referenceDateKey,
      isFuture: dk > referenceDateKey,
    });
  }

  const countInWeek = (weekStart: string): number => {
    let count = 0;
    for (let i = 0; i < 7; i++) {
      if (doneSet.has(shiftDateKey(weekStart, i))) count += 1;
    }
    return count;
  };

  // Current soft weekly streak: if current week already hit target, count it;
  // otherwise count consecutive prior completed weeks without resetting prematurely.
  let currentWeeklyStreak = 0;
  let probeStart = weekCompletedCount >= target ? currentWeekStart : shiftDateKey(currentWeekStart, -7);
  for (let w = 0; w < 52; w++) {
    if (countInWeek(probeStart) >= target) {
      currentWeeklyStreak += 1;
      probeStart = shiftDateKey(probeStart, -7);
    } else {
      break;
    }
  }

  // Best weekly streak across all recorded weeks (up to 52 weeks back from reference week).
  let bestWeeklyStreak = 0;
  let running = 0;
  for (let w = 51; w >= 0; w--) {
    const ws = shiftDateKey(currentWeekStart, -w * 7);
    if (countInWeek(ws) >= target) {
      running += 1;
      if (running > bestWeeklyStreak) bestWeeklyStreak = running;
    } else {
      running = 0;
    }
  }

  // Rolling 7d vs previous 7d and last 30d counts
  let recent7DaysCount = 0;
  let prev7DaysCount = 0;
  let last30DaysCount = 0;
  for (let i = 0; i < 30; i++) {
    const dk = shiftDateKey(referenceDateKey, -i);
    if (doneSet.has(dk)) {
      last30DaysCount += 1;
      if (i < 7) recent7DaysCount += 1;
      else if (i < 14) prev7DaysCount += 1;
    }
  }

  let trend: QuestTrendDirection = 'STEADY';
  if (recent7DaysCount > prev7DaysCount) trend = 'UP';
  else if (recent7DaysCount < prev7DaysCount) trend = 'DOWN';

  return {
    weeklyTargetDays: target,
    weekCompletedCount,
    weekGoalMet: weekCompletedCount >= target,
    currentWeeklyStreak,
    bestWeeklyStreak,
    recent7DaysCount,
    prev7DaysCount,
    last30DaysCount,
    trend,
    weekDays,
  };
}
