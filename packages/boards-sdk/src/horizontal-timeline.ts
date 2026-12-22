/**
 * Pure retrospective layout engine for Horizontal Timeline (`month` / `season` / `year`).
 *
 * Keeps all date math, seasonal banding, activity-peak detection, milestone prioritization,
 * adaptive clustering, and drill-down target computation framework-agnostic so both Angular
 * components and Node tests share a single source of truth.
 */
import { getMoscowDateAndTime } from './helpers';
import { BoardNoteView } from './types';

export type HorizontalHorizon = 'day' | 'month' | 'season' | 'year';
export type HorizontalRetroHorizon = Exclude<HorizontalHorizon, 'day'>;
export type HorizontalSeasonId = 'winter' | 'spring' | 'summer' | 'autumn';
export type HorizontalRoadScale = 'fit' | 'wide' | 'ultra' | 'panorama';
export type HorizontalDisplayStyle = 'cards' | 'compact' | 'beacons';

export interface HorizontalDrillTarget {
  horizon: HorizontalHorizon;
  dateKey: string;
}

export interface HorizontalAxisTick {
  key: string;
  label: string;
  sublabel?: string;
  leftPct: number;
  major: boolean;
  drillTarget?: HorizontalDrillTarget;
}

export interface HorizontalAxisBand {
  key: string;
  label: string;
  icon: string;
  leftPct: number;
  widthPct: number;
  tone: HorizontalSeasonId | 'era';
  count: number;
  isPeak: boolean;
}

export interface HorizontalDensityBar {
  key: string;
  leftPct: number;
  widthPct: number;
  count: number;
  heightPct: number;
  isPeak: boolean;
  label: string;
}

export interface HorizontalJumpPill {
  key: string;
  label: string;
  pct: number;
  count: number;
  isPeak: boolean;
  drillTarget?: HorizontalDrillTarget;
}

export interface HorizontalPeriodChip {
  key: string;
  label: string;
  count: number;
  isActive: boolean;
  isPeak: boolean;
  anchorDateKey: string;
}

export interface HorizontalRetroCluster {
  key: string;
  bucketKey: string;
  timeLabel: string;
  rangeLabel: string;
  leftPct: number;
  stemHeightPx: number;
  notes: BoardNoteView[];
  isMilestone: boolean;
  milestoneBadge: string | null;
  isPeak: boolean;
}

export interface HorizontalPeriodMeta {
  horizon: HorizontalRetroHorizon;
  startKey: string;
  endKey: string;
  title: string;
  subtitle: string;
  seasonId?: HorizontalSeasonId;
}

export interface HorizontalRetroLayout {
  period: HorizontalPeriodMeta;
  notes: BoardNoteView[];
  clusters: HorizontalRetroCluster[];
  ticks: HorizontalAxisTick[];
  bands: HorizontalAxisBand[];
  densityBars: HorizontalDensityBar[];
  quickJumps: HorizontalJumpPill[];
  periodChips: HorizontalPeriodChip[];
  peakCount: number;
  milestoneCount: number;
}

export interface HorizontalRetroOptions {
  scale: HorizontalRoadScale;
  displayStyle: HorizontalDisplayStyle;
  milestonesOnly?: boolean;
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

const MONTHS_SHORT = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
const MONTHS_FULL = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];
const MONTHS_GEN = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

const SEASON_META: Record<HorizontalSeasonId, { label: string; icon: string }> = {
  winter: { label: 'Зима', icon: '❄️' },
  spring: { label: 'Весна', icon: '🌸' },
  summer: { label: 'Лето', icon: '☀️' },
  autumn: { label: 'Осень', icon: '🍂' },
};

const MILESTONE_TAG_SET = new Set([
  'milestone',
  'release',
  'infra',
  'platform',
  'era',
  'mvp',
  'веха',
  'релиз',
]);

function normalizeTag(raw: string): string {
  return raw.trim().replace(/^#+/, '').toLowerCase();
}

function parseDateKeyUTC(key: string): Date {
  const safe = DATE_KEY_RE.test(key) ? key : '2026-01-01';
  const [y, m, d] = safe.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatDateKeyUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysInMonthUTC(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

function diffDaysInclusive(startKey: string, endKey: string): number {
  const s = parseDateKeyUTC(startKey).getTime();
  const e = parseDateKeyUTC(endKey).getTime();
  return Math.max(1, Math.round((e - s) / DAY_MS) + 1);
}

function diffDaysFromStart(startKey: string, targetKey: string): number {
  const s = parseDateKeyUTC(startKey).getTime();
  const t = parseDateKeyUTC(targetKey).getTime();
  return Math.round((t - s) / DAY_MS);
}

function addDaysToKey(key: string, delta: number): string {
  const dt = parseDateKeyUTC(key);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return formatDateKeyUTC(dt);
}

function shortDayLabel(key: string): string {
  const [, m, d] = key.split('-').map(Number);
  return `${d} ${MONTHS_SHORT[Math.max(0, Math.min(11, (m || 1) - 1))]}`;
}

function dayGenLabel(key: string): string {
  const [, m, d] = key.split('-').map(Number);
  return `${d} ${MONTHS_GEN[Math.max(0, Math.min(11, (m || 1) - 1))]}`;
}

function monthKeyOf(dateKey: string): string {
  return dateKey.slice(0, 7);
}

function clampPct(value: number, min = 3.5, max = 96.5): number {
  return Math.max(min, Math.min(max, value));
}

function roadWidthForScale(scale: HorizontalRoadScale): number | null {
  switch (scale) {
    case 'wide':
      return 1920;
    case 'ultra':
      return 2680;
    case 'panorama':
      return 3840;
    default:
      return null;
  }
}

export function getHorizontalRoadWidthPx(scale: HorizontalRoadScale): number | null {
  return roadWidthForScale(scale);
}

export function getHorizontalRoadScaleLabel(scale: HorizontalRoadScale): string {
  switch (scale) {
    case 'wide':
      return '1.5× Шире';
    case 'ultra':
      return '2× Дорога';
    case 'panorama':
      return '3× Панорама';
    default:
      return '1× Экран';
  }
}

export function getNoteDateKey(
  note: Pick<BoardNoteView, 'dateKey' | 'occurredAt' | 'createdAt'>,
): string {
  if (note.dateKey && DATE_KEY_RE.test(note.dateKey)) return note.dateKey;
  const raw = note.occurredAt ?? note.createdAt;
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return getMoscowDateAndTime().dateKey;
  return getMoscowDateAndTime(dt).dateKey;
}

export function isMilestoneNote(
  note: Pick<BoardNoteView, 'isPinned' | 'isFavorite' | 'tags'>,
): boolean {
  if (note.isPinned || note.isFavorite) return true;
  if (!Array.isArray(note.tags)) return false;
  return note.tags.some((t) => MILESTONE_TAG_SET.has(normalizeTag(t)));
}

export function getMilestoneBadge(
  note: Pick<BoardNoteView, 'isPinned' | 'isFavorite' | 'tags'>,
): string | null {
  const tags = new Set(Array.isArray(note.tags) ? note.tags.map(normalizeTag) : []);
  if (tags.has('release') || tags.has('релиз')) return '🚀 Релиз';
  if (tags.has('infra')) return '🖥️ Инфра';
  if (tags.has('platform')) return '🧩 Платформа';
  if (tags.has('era')) return '✨ Эпоха';
  if (tags.has('milestone') || tags.has('mvp') || tags.has('веха')) return '🏆 Веха';
  if (note.isPinned) return '📌 Важно';
  if (note.isFavorite) return '⭐ Избр.';
  return null;
}

export function seasonRangeForDate(dateKey: string): {
  seasonId: HorizontalSeasonId;
  startKey: string;
  endKey: string;
  title: string;
  yearLabel: string;
} {
  const safe = DATE_KEY_RE.test(dateKey) ? dateKey : '2026-01-01';
  const [year, month] = safe.split('-').map(Number);

  if (month >= 3 && month <= 5) {
    return {
      seasonId: 'spring',
      startKey: `${year}-03-01`,
      endKey: `${year}-05-31`,
      title: `🌸 Весна ${year}`,
      yearLabel: String(year),
    };
  }
  if (month >= 6 && month <= 8) {
    return {
      seasonId: 'summer',
      startKey: `${year}-06-01`,
      endKey: `${year}-08-31`,
      title: `☀️ Лето ${year}`,
      yearLabel: String(year),
    };
  }
  if (month >= 9 && month <= 11) {
    return {
      seasonId: 'autumn',
      startKey: `${year}-09-01`,
      endKey: `${year}-11-30`,
      title: `🍂 Осень ${year}`,
      yearLabel: String(year),
    };
  }
  if (month === 12) {
    const endYear = year + 1;
    const febDays = daysInMonthUTC(endYear, 1);
    const shortEnd = String(endYear).slice(-2);
    return {
      seasonId: 'winter',
      startKey: `${year}-12-01`,
      endKey: `${endYear}-02-${String(febDays).padStart(2, '0')}`,
      title: `❄️ Зима ${year}/${shortEnd}`,
      yearLabel: `${year}/${shortEnd}`,
    };
  }
  const startYear = year - 1;
  const febDays = daysInMonthUTC(year, 1);
  const shortEnd = String(year).slice(-2);
  return {
    seasonId: 'winter',
    startKey: `${startYear}-12-01`,
    endKey: `${year}-02-${String(febDays).padStart(2, '0')}`,
    title: `❄️ Зима ${startYear}/${shortEnd}`,
    yearLabel: `${startYear}/${shortEnd}`,
  };
}

export function getPeriodRangeForHorizon(
  horizon: HorizontalRetroHorizon,
  anchorDateKey: string,
): HorizontalPeriodMeta {
  const safe = DATE_KEY_RE.test(anchorDateKey) ? anchorDateKey : '2026-01-01';
  const [year, month] = safe.split('-').map(Number);

  if (horizon === 'month') {
    const mIdx = Math.max(0, Math.min(11, month - 1));
    const lastDay = daysInMonthUTC(year, mIdx);
    const mm = String(mIdx + 1).padStart(2, '0');
    return {
      horizon: 'month',
      startKey: `${year}-${mm}-01`,
      endKey: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
      title: `${MONTHS_FULL[mIdx]} ${year}`,
      subtitle: `${lastDay} дней`,
      seasonId: month >= 3 && month <= 5 ? 'spring' : month >= 6 && month <= 8 ? 'summer' : month >= 9 && month <= 11 ? 'autumn' : 'winter',
    };
  }

  if (horizon === 'season') {
    const s = seasonRangeForDate(safe);
    return {
      horizon: 'season',
      startKey: s.startKey,
      endKey: s.endKey,
      title: s.title,
      subtitle: `${shortDayLabel(s.startKey)} – ${shortDayLabel(s.endKey)}`,
      seasonId: s.seasonId,
    };
  }

  return {
    horizon: 'year',
    startKey: `${year}-01-01`,
    endKey: `${year}-12-31`,
    title: `${year} год`,
    subtitle: 'Вся хронология по сезонам и месяцам',
  };
}

export function shiftAnchorDateByHorizon(
  horizon: HorizontalHorizon,
  anchorDateKey: string,
  delta: number,
): string {
  const safe = DATE_KEY_RE.test(anchorDateKey) ? anchorDateKey : '2026-01-01';
  const [year, month, day] = safe.split('-').map(Number);

  if (horizon === 'day') {
    return addDaysToKey(safe, delta);
  }
  if (horizon === 'year') {
    const nextYear = year + delta;
    const maxDay = daysInMonthUTC(nextYear, month - 1);
    return `${nextYear}-${String(month).padStart(2, '0')}-${String(Math.min(day, maxDay)).padStart(2, '0')}`;
  }
  const monthDelta = horizon === 'season' ? delta * 3 : delta;
  const totalMonths = year * 12 + (month - 1) + monthDelta;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIdx = ((totalMonths % 12) + 12) % 12;
  const maxDay = daysInMonthUTC(targetYear, targetMonthIdx);
  return `${targetYear}-${String(targetMonthIdx + 1).padStart(2, '0')}-${String(Math.min(day, maxDay)).padStart(2, '0')}`;
}

export function axisDateKeyAtRatio(
  horizon: HorizontalRetroHorizon,
  anchorDateKey: string,
  ratio: number,
): string {
  const period = getPeriodRangeForHorizon(horizon, anchorDateKey);
  const totalDays = diffDaysInclusive(period.startKey, period.endKey);
  const clamped = Math.max(0, Math.min(0.9999, ratio));
  const offset = Math.min(totalDays - 1, Math.floor(clamped * totalDays));
  return addDaysToKey(period.startKey, offset);
}

function compareNotesChronologically(a: BoardNoteView, b: BoardNoteView): number {
  const dkA = getNoteDateKey(a);
  const dkB = getNoteDateKey(b);
  if (dkA !== dkB) return dkA < dkB ? -1 : 1;
  const mA = Number.isFinite(a.timeMinutes) ? a.timeMinutes : 720;
  const mB = Number.isFinite(b.timeMinutes) ? b.timeMinutes : 720;
  if (mA !== mB) return mA - mB;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function compareClusterNotesPriority(a: BoardNoteView, b: BoardNoteView): number {
  const mA = isMilestoneNote(a) ? 1 : 0;
  const mB = isMilestoneNote(b) ? 1 : 0;
  if (mA !== mB) return mB - mA;
  const pA = a.isPinned ? 1 : 0;
  const pB = b.isPinned ? 1 : 0;
  if (pA !== pB) return pB - pA;
  return compareNotesChronologically(a, b);
}

function buildDensityBars(
  notes: readonly BoardNoteView[],
  period: HorizontalPeriodMeta,
): { bars: HorizontalDensityBar[]; peakThreshold: number; peakCount: number } {
  const totalDays = diffDaysInclusive(period.startKey, period.endKey);
  const stepDays = period.horizon === 'month' ? 1 : period.horizon === 'season' ? 3 : 7;
  const barCount = Math.ceil(totalDays / stepDays);
  const counts = new Array<number>(barCount).fill(0);

  for (const note of notes) {
    const offset = diffDaysFromStart(period.startKey, getNoteDateKey(note));
    const idx = Math.max(0, Math.min(barCount - 1, Math.floor(offset / stepDays)));
    counts[idx] += 1;
  }

  const maxCount = counts.reduce((m, c) => Math.max(m, c), 0);
  const nonZero = counts.filter((c) => c > 0);
  const avgNonZero = nonZero.length ? nonZero.reduce((s, c) => s + c, 0) / nonZero.length : 0;
  const peakThreshold =
    maxCount >= 2 ? Math.max(2, Math.min(maxCount, Math.max(3, Math.ceil(avgNonZero * 1.5)))) : Number.POSITIVE_INFINITY;

  let peakCount = 0;
  const bars: HorizontalDensityBar[] = counts.map((count, idx) => {
    const startOffset = idx * stepDays;
    const endOffset = Math.min(totalDays - 1, startOffset + stepDays - 1);
    const leftPct = (startOffset / totalDays) * 100;
    const widthPct = ((endOffset - startOffset + 1) / totalDays) * 100;
    const isPeak = count > 0 && count >= peakThreshold;
    if (isPeak) peakCount += 1;
    const startD = addDaysToKey(period.startKey, startOffset);
    const endD = addDaysToKey(period.startKey, endOffset);
    const label =
      stepDays === 1
        ? `${shortDayLabel(startD)}: ${count}`
        : `${shortDayLabel(startD)}–${shortDayLabel(endD)}: ${count}`;
    return {
      key: `${period.horizon}-bar-${idx}`,
      leftPct,
      widthPct,
      count,
      heightPct: maxCount > 0 ? Math.max(count > 0 ? 14 : 0, Math.round((count / maxCount) * 100)) : 0,
      isPeak,
      label,
    };
  });

  return { bars, peakThreshold, peakCount };
}

function buildTicks(period: HorizontalPeriodMeta): HorizontalAxisTick[] {
  const totalDays = diffDaysInclusive(period.startKey, period.endKey);
  const ticks: HorizontalAxisTick[] = [];

  if (period.horizon === 'month') {
    const [y, m] = period.startKey.split('-').map(Number);
    const lastDay = daysInMonthUTC(y, m - 1);
    const mm = String(m).padStart(2, '0');
    const days = [1, 5, 10, 15, 20, 25, lastDay];
    const seen = new Set<number>();
    for (const d of days) {
      if (d > lastDay || seen.has(d)) continue;
      seen.add(d);
      const dk = `${y}-${mm}-${String(d).padStart(2, '0')}`;
      ticks.push({
        key: `tick-${dk}`,
        label: String(d),
        sublabel: d === 1 || d === lastDay ? MONTHS_SHORT[m - 1] : undefined,
        leftPct: ((d - 0.5) / totalDays) * 100,
        major: d === 1 || d === 15 || d === lastDay,
        drillTarget: { horizon: 'day', dateKey: dk },
      });
    }
    return ticks;
  }

  if (period.horizon === 'season') {
    let cursor = period.startKey;
    while (cursor <= period.endKey) {
      const [y, m] = cursor.split('-').map(Number);
      const mm = String(m).padStart(2, '0');
      const mStart = `${y}-${mm}-01`;
      const mMid = `${y}-${mm}-15`;
      ticks.push({
        key: `tick-m-${y}-${mm}`,
        label: MONTHS_SHORT[m - 1],
        leftPct: (diffDaysFromStart(period.startKey, mStart) / totalDays) * 100,
        major: true,
        drillTarget: { horizon: 'month', dateKey: mStart },
      });
      ticks.push({
        key: `tick-mid-${y}-${mm}`,
        label: `15`,
        leftPct: (diffDaysFromStart(period.startKey, mMid) / totalDays) * 100,
        major: false,
        drillTarget: { horizon: 'day', dateKey: mMid },
      });
      cursor = shiftAnchorDateByHorizon('month', mStart, 1);
    }
    return ticks;
  }

  const year = Number(period.startKey.slice(0, 4));
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const mm = String(mIdx + 1).padStart(2, '0');
    const mStart = `${year}-${mm}-01`;
    const offset = diffDaysFromStart(period.startKey, mStart);
    ticks.push({
      key: `tick-y-${mm}`,
      label: MONTHS_SHORT[mIdx],
      leftPct: (offset / totalDays) * 100,
      major: mIdx % 3 === 0,
      drillTarget: { horizon: 'month', dateKey: mStart },
    });
  }
  return ticks;
}

function buildBands(
  period: HorizontalPeriodMeta,
  notes: readonly BoardNoteView[],
): HorizontalAxisBand[] {
  const totalDays = diffDaysInclusive(period.startKey, period.endKey);
  const raw: Array<{ key: string; label: string; icon: string; startKey: string; endKey: string; tone: HorizontalSeasonId | 'era' }> = [];

  if (period.horizon === 'year') {
    const y = period.startKey.slice(0, 4);
    raw.push(
      { key: `b-${y}-win1`, label: 'Зима', icon: '❄️', startKey: `${y}-01-01`, endKey: `${y}-02-${daysInMonthUTC(Number(y), 1)}`, tone: 'winter' },
      { key: `b-${y}-spr`, label: 'Весна', icon: '🌸', startKey: `${y}-03-01`, endKey: `${y}-05-31`, tone: 'spring' },
      { key: `b-${y}-sum`, label: 'Лето', icon: '☀️', startKey: `${y}-06-01`, endKey: `${y}-08-31`, tone: 'summer' },
      { key: `b-${y}-aut`, label: 'Осень', icon: '🍂', startKey: `${y}-09-01`, endKey: `${y}-11-30`, tone: 'autumn' },
      { key: `b-${y}-win2`, label: 'Декабрь', icon: '❄️', startKey: `${y}-12-01`, endKey: `${y}-12-31`, tone: 'winter' },
    );
  } else if (period.horizon === 'season') {
    let cursor = period.startKey;
    const tone: HorizontalSeasonId = period.seasonId ?? 'spring';
    const icon = SEASON_META[tone].icon;
    while (cursor <= period.endKey) {
      const [y, m] = cursor.split('-').map(Number);
      const mm = String(m).padStart(2, '0');
      const lastD = daysInMonthUTC(y, m - 1);
      raw.push({
        key: `b-s-${y}-${mm}`,
        label: MONTHS_FULL[m - 1],
        icon,
        startKey: `${y}-${mm}-01`,
        endKey: `${y}-${mm}-${String(lastD).padStart(2, '0')}`,
        tone,
      });
      cursor = shiftAnchorDateByHorizon('month', `${y}-${mm}-01`, 1);
    }
  } else {
    const [y, m] = period.startKey.split('-').map(Number);
    const mm = String(m).padStart(2, '0');
    const lastD = daysInMonthUTC(y, m - 1);
    const tone: HorizontalSeasonId = period.seasonId ?? 'spring';
    const ranges = [
      [1, 7, 'Нед 1'],
      [8, 14, 'Нед 2'],
      [15, 21, 'Нед 3'],
      [22, lastD, 'Нед 4+'],
    ] as const;
    for (const [d1, d2, label] of ranges) {
      raw.push({
        key: `b-m-${y}-${mm}-${d1}`,
        label,
        icon: '',
        startKey: `${y}-${mm}-${String(d1).padStart(2, '0')}`,
        endKey: `${y}-${mm}-${String(d2).padStart(2, '0')}`,
        tone,
      });
    }
  }

  const counted = raw.map((slice) => {
    const count = notes.filter((n) => {
      const dk = getNoteDateKey(n);
      return dk >= slice.startKey && dk <= slice.endKey;
    }).length;
    const startOff = Math.max(0, diffDaysFromStart(period.startKey, slice.startKey));
    const span = diffDaysInclusive(slice.startKey, slice.endKey);
    return {
      key: slice.key,
      label: slice.label,
      icon: slice.icon,
      leftPct: (startOff / totalDays) * 100,
      widthPct: (span / totalDays) * 100,
      tone: slice.tone,
      count,
      isPeak: false,
    };
  });

  const maxCount = counted.reduce((m, b) => Math.max(m, b.count), 0);
  if (maxCount >= 2) {
    for (const b of counted) {
      if (b.count === maxCount) b.isPeak = true;
    }
  }
  return counted;
}

function buildQuickJumps(
  period: HorizontalPeriodMeta,
  notes: readonly BoardNoteView[],
): HorizontalJumpPill[] {
  const totalDays = diffDaysInclusive(period.startKey, period.endKey);

  if (period.horizon === 'year') {
    const year = period.startKey.slice(0, 4);
    const pills: HorizontalJumpPill[] = [];
    let max = 0;
    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const mm = String(mIdx + 1).padStart(2, '0');
      const mPrefix = `${year}-${mm}`;
      const count = notes.filter((n) => monthKeyOf(getNoteDateKey(n)) === mPrefix).length;
      if (count > max) max = count;
      const mStart = `${mPrefix}-01`;
      pills.push({
        key: `jmp-${mPrefix}`,
        label: MONTHS_SHORT[mIdx],
        pct: ((diffDaysFromStart(period.startKey, mStart) + 15) / totalDays) * 100,
        count,
        isPeak: false,
        drillTarget: { horizon: 'month', dateKey: mStart },
      });
    }
    if (max >= 2) {
      for (const p of pills) {
        if (p.count === max) p.isPeak = true;
      }
    }
    return pills;
  }

  if (period.horizon === 'season') {
    const pills: HorizontalJumpPill[] = [];
    let cursor = period.startKey;
    let max = 0;
    while (cursor <= period.endKey) {
      const [y, m] = cursor.split('-').map(Number);
      const mm = String(m).padStart(2, '0');
      const mPrefix = `${y}-${mm}`;
      const count = notes.filter((n) => monthKeyOf(getNoteDateKey(n)) === mPrefix).length;
      if (count > max) max = count;
      const mStart = `${mPrefix}-01`;
      pills.push({
        key: `jmp-s-${mPrefix}`,
        label: MONTHS_SHORT[m - 1],
        pct: ((diffDaysFromStart(period.startKey, mStart) + 15) / totalDays) * 100,
        count,
        isPeak: false,
        drillTarget: { horizon: 'month', dateKey: mStart },
      });
      cursor = shiftAnchorDateByHorizon('month', mStart, 1);
    }
    if (max >= 2) {
      for (const p of pills) {
        if (p.count === max) p.isPeak = true;
      }
    }
    return pills;
  }

  const [y, m] = period.startKey.split('-').map(Number);
  const mm = String(m).padStart(2, '0');
  const lastD = daysInMonthUTC(y, m - 1);
  return [1, 8, 15, 22].map((d) => {
    const dEnd = d === 22 ? lastD : Math.min(lastD, d + 6);
    const kStart = `${y}-${mm}-${String(d).padStart(2, '0')}`;
    const kEnd = `${y}-${mm}-${String(dEnd).padStart(2, '0')}`;
    const count = notes.filter((n) => {
      const dk = getNoteDateKey(n);
      return dk >= kStart && dk <= kEnd;
    }).length;
    return {
      key: `jmp-m-${d}`,
      label: `${d}–${dEnd}`,
      pct: ((d + (dEnd - d) / 2 - 0.5) / totalDays) * 100,
      count,
      isPeak: false,
    };
  });
}

function buildPeriodChips(
  allNotes: readonly BoardNoteView[],
  period: HorizontalPeriodMeta,
): HorizontalPeriodChip[] {
  if (period.horizon === 'year') {
    const yearCounts = new Map<string, number>();
    for (const n of allNotes) {
      if (n.hiddenAt) continue;
      const y = getNoteDateKey(n).slice(0, 4);
      yearCounts.set(y, (yearCounts.get(y) ?? 0) + 1);
    }
    const activeYear = period.startKey.slice(0, 4);
    if (!yearCounts.has(activeYear)) yearCounts.set(activeYear, 0);
    if (yearCounts.size > 1) {
      const max = Math.max(...yearCounts.values());
      return [...yearCounts.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([y, count]) => ({
          key: `chip-y-${y}`,
          label: y,
          count,
          isActive: y === activeYear,
          isPeak: max >= 2 && count === max,
          anchorDateKey: `${y}-06-01`,
        }));
    }
    // Single-year board: show active months with counts so users can jump straight to a month
    const monthCounts = new Map<string, number>();
    for (const n of allNotes) {
      if (n.hiddenAt) continue;
      const dk = getNoteDateKey(n);
      if (dk.slice(0, 4) === activeYear) {
        const mk = monthKeyOf(dk);
        monthCounts.set(mk, (monthCounts.get(mk) ?? 0) + 1);
      }
    }
    const max = monthCounts.size ? Math.max(...monthCounts.values()) : 0;
    return [...monthCounts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mk, count]) => ({
        key: `chip-ym-${mk}`,
        label: MONTHS_SHORT[Number(mk.slice(5, 7)) - 1] ?? mk,
        count,
        isActive: false,
        isPeak: max >= 2 && count === max,
        anchorDateKey: `${mk}-01`,
      }));
  }

  if (period.horizon === 'season') {
    const baseYear = Number(period.endKey.slice(0, 4));
    const seasons = [
      { id: 'winter', anchor: `${baseYear}-01-15`, label: '❄️ Зима' },
      { id: 'spring', anchor: `${baseYear}-04-15`, label: '🌸 Весна' },
      { id: 'summer', anchor: `${baseYear}-07-15`, label: '☀️ Лето' },
      { id: 'autumn', anchor: `${baseYear}-10-15`, label: '🍂 Осень' },
    ];
    const items = seasons.map((s) => {
      const range = seasonRangeForDate(s.anchor);
      const count = allNotes.filter((n) => {
        if (n.hiddenAt) return false;
        const dk = getNoteDateKey(n);
        return dk >= range.startKey && dk <= range.endKey;
      }).length;
      return {
        key: `chip-s-${range.startKey}`,
        label: s.label,
        count,
        isActive: range.startKey === period.startKey,
        isPeak: false,
        anchorDateKey: s.anchor,
      };
    });
    const max = items.reduce((m, i) => Math.max(m, i.count), 0);
    if (max >= 2) {
      for (const i of items) {
        if (i.count === max) i.isPeak = true;
      }
    }
    return items;
  }

  const monthCounts = new Map<string, number>();
  for (const n of allNotes) {
    if (n.hiddenAt) continue;
    const mk = monthKeyOf(getNoteDateKey(n));
    monthCounts.set(mk, (monthCounts.get(mk) ?? 0) + 1);
  }
  const activeMk = monthKeyOf(period.startKey);
  const max = monthCounts.size ? Math.max(...monthCounts.values()) : 0;
  return [...monthCounts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mk, count]) => {
      const [y, m] = mk.split('-').map(Number);
      return {
        key: `chip-m-${mk}`,
        label: `${MONTHS_SHORT[(m || 1) - 1]} ${String(y).slice(-2)}`,
        count,
        isActive: mk === activeMk,
        isPeak: max >= 2 && count === max,
        anchorDateKey: `${mk}-01`,
      };
    });
}

function bucketSpanDays(horizon: HorizontalRetroHorizon, scale: HorizontalRoadScale): number {
  if (horizon === 'month') {
    return scale === 'fit' ? 2 : 1;
  }
  if (horizon === 'season') {
    if (scale === 'fit') return 5;
    if (scale === 'wide') return 3;
    return 2;
  }
  if (scale === 'fit') return 14;
  if (scale === 'wide') return 10;
  if (scale === 'ultra') return 7;
  return 5;
}

export function buildHorizontalRetroLayout(
  allNotes: readonly BoardNoteView[],
  horizon: HorizontalRetroHorizon,
  anchorDateKey: string,
  opts: HorizontalRetroOptions,
): HorizontalRetroLayout {
  const period = getPeriodRangeForHorizon(horizon, anchorDateKey);
  const inPeriod = allNotes
    .filter((note) => {
      if (note.hiddenAt) return false;
      const dk = getNoteDateKey(note);
      return dk >= period.startKey && dk <= period.endKey;
    })
    .sort(compareNotesChronologically);

  const milestoneCount = inPeriod.filter((n) => isMilestoneNote(n)).length;
  const visibleNotes = opts.milestonesOnly ? inPeriod.filter((n) => isMilestoneNote(n)) : inPeriod;

  const { bars: densityBars, peakThreshold, peakCount } = buildDensityBars(inPeriod, period);
  const ticks = buildTicks(period);
  const bands = buildBands(period, inPeriod);
  const quickJumps = buildQuickJumps(period, inPeriod);
  const periodChips = buildPeriodChips(allNotes, period);

  const totalDays = diffDaysInclusive(period.startKey, period.endKey);
  const span = bucketSpanDays(horizon, opts.scale);
  const buckets = new Map<number, BoardNoteView[]>();

  for (const note of visibleNotes) {
    const offset = Math.max(0, Math.min(totalDays - 1, diffDaysFromStart(period.startKey, getNoteDateKey(note))));
    const bucketIdx = Math.floor(offset / span);
    const list = buckets.get(bucketIdx) ?? [];
    list.push(note);
    buckets.set(bucketIdx, list);
  }

  const beaconStems = [14, 58, 102, 34, 80];
  const compactStems = [8, 28, 14, 42];
  const cardStems = [8, 24, 12, 30];

  const clusters: HorizontalRetroCluster[] = [...buckets.entries()]
    .sort(([a], [b]) => a - b)
    .map(([bucketIdx, rawNotes], index) => {
      const sorted = [...rawNotes].sort(compareClusterNotesPriority);
      const topNote = sorted[0];
      const topDateKey = getNoteDateKey(topNote);
      const isMilestone = sorted.some((n) => isMilestoneNote(n));
      const milestoneBadge = getMilestoneBadge(topNote);

      const startOff = bucketIdx * span;
      const endOff = Math.min(totalDays - 1, startOff + span - 1);
      const centerOff = startOff + (endOff - startOff + 1) / 2;
      const leftPct = clampPct((centerOff / totalDays) * 100);

      const startKey = addDaysToKey(period.startKey, startOff);
      const endKey = addDaysToKey(period.startKey, endOff);
      const timeLabel = sorted.length === 1 ? shortDayLabel(topDateKey) : span === 1 ? shortDayLabel(startKey) : `${shortDayLabel(startKey)}–${shortDayLabel(endKey).split(' ')[0]}`;
      const rangeLabel =
        startKey === endKey ? dayGenLabel(startKey) : `${shortDayLabel(startKey)} – ${shortDayLabel(endKey)}`;

      const isPeak = sorted.length >= peakThreshold && sorted.length >= 2;
      const baseStem =
        opts.displayStyle === 'beacons'
          ? beaconStems[index % beaconStems.length]
          : opts.displayStyle === 'compact'
            ? compactStems[index % compactStems.length]
            : cardStems[index % cardStems.length];
      const stemHeightPx = baseStem + (isMilestone && opts.displayStyle !== 'cards' ? 14 : 0);

      return {
        key: `${horizon}-${period.startKey}-b${bucketIdx}`,
        bucketKey: startKey,
        timeLabel,
        rangeLabel,
        leftPct,
        stemHeightPx,
        notes: sorted,
        isMilestone,
        milestoneBadge,
        isPeak,
      };
    });

  return {
    period,
    notes: visibleNotes,
    clusters,
    ticks,
    bands,
    densityBars,
    quickJumps,
    periodChips,
    peakCount,
    milestoneCount,
  };
}
