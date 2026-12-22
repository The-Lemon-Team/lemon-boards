import { BoardNoteView, HorizontalHorizon } from '@lemon/boards-sdk';
import { diaryMinutesOfDay, diaryTimeLabel } from '../core/timeline-diary.utils';

export interface RenderHorizontalCluster {
  key: string;
  timeLabel: string;
  rangeLabel: string;
  leftPct: number;
  stemHeightPx: number;
  notes: BoardNoteView[];
  isMilestone: boolean;
  milestoneBadge: string | null;
  isPeak: boolean;
}

export interface HorizontalAddRequest {
  dateKey: string;
  time: string;
  clientX: number;
  clientY: number;
}

export interface TimelineInspectRequest {
  notes: BoardNoteView[];
  initialIndex: number;
  title: string;
  subtitle: string;
}

const HORIZON_STORAGE_PREFIX = 'lemon-boards:hline-horizon:';

export function readStoredHorizon(slug: string): HorizontalHorizon | null {
  try {
    const val = localStorage.getItem(`${HORIZON_STORAGE_PREFIX}${slug}`);
    if (val === 'day' || val === 'month' || val === 'season' || val === 'year') return val;
  } catch {
    // ignore storage errors
  }
  return null;
}

export function persistHorizon(slug: string, horizon: HorizontalHorizon): void {
  try {
    localStorage.setItem(`${HORIZON_STORAGE_PREFIX}${slug}`, horizon);
  } catch {
    // ignore storage errors
  }
}

export function buildDayClusters(
  dayNotes: readonly BoardNoteView[],
  keyPrefix: string,
  startHour: number,
  totalMinutesSpan: number,
  isCompact: boolean,
): RenderHorizontalCluster[] {
  const buckets = new Map<number, BoardNoteView[]>();
  for (const note of dayNotes) {
    const bucket = Math.floor(diaryMinutesOfDay(note) / 30) * 30;
    const list = buckets.get(bucket) ?? [];
    list.push(note);
    buckets.set(bucket, list);
  }
  const startMins = startHour * 60;
  const stemPattern = [8, 22, 12, 26];
  return [...buckets.entries()]
    .sort(([a], [b]) => a - b)
    .map(([bucketMinutes, list], index) => {
      const leftPct = Math.max(4, Math.min(96, ((bucketMinutes - startMins + 15) / totalMinutesSpan) * 100));
      const hh = String(Math.floor(bucketMinutes / 60)).padStart(2, '0');
      const mm = String(bucketMinutes % 60).padStart(2, '0');
      const timeLabel = list.length === 1 ? diaryTimeLabel(list[0]) || `${hh}:${mm}` : `${hh}:${mm}`;
      return {
        key: `${keyPrefix}-${bucketMinutes}`,
        timeLabel,
        rangeLabel: timeLabel,
        leftPct,
        stemHeightPx: isCompact ? 6 + (index % 2) * 14 : stemPattern[index % stemPattern.length],
        notes: list,
        isMilestone: false,
        milestoneBadge: null,
        isPeak: false,
      };
    });
}
