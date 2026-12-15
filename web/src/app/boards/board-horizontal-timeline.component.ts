import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  BoardCrossRefView,
  BoardNoteView,
  BoardView,
  CelestialOrbState,
  SimpleBoardTab,
  computeCelestialOrb,
} from '@lemon/boards-sdk';
import {
  HorizontalDayTimeAction,
  HorizontalDayTimeSnapshot,
  createDefaultDayTimeSnapshot,
} from '../core/horizontal-daytime.service';
import { HorizontalScrollUxDirective } from '../core/horizontal-scroll-ux.directive';
import {
  diaryDayKey,
  diaryDayLabel,
  diaryMinutesOfDay,
  diaryTimeLabel,
  shiftDateKey,
  sortDiaryNotes,
  todayMoscowKey,
} from '../core/timeline-diary.utils';
import { BoardCelestialOrbComponent } from './board-celestial-orb.component';
import { BoardHorizontalDaytimeBarComponent } from './board-horizontal-daytime-bar.component';
import { BoardNoteCardComponent } from './board-note-card.component';

export interface HorizontalCluster {
  key: string;
  bucketMinutes: number;
  timeLabel: string;
  leftPct: number;
  stemHeightPx: number;
  notes: BoardNoteView[];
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

type RoadScale = 'fit' | 'wide' | 'ultra';

/**
 * Earth path (Horizontal Timeline): bottom day axis (08:00-24:00, auto-expanding
 * back to 00:00 if needed), 30-min clustered bubbles with candlestick stems,
 * parabolic celestial orb and click-on-road quick note creation.
 */
@Component({
  selector: 'app-board-horizontal-timeline',
  standalone: true,
  imports: [
    HorizontalScrollUxDirective,
    BoardNoteCardComponent,
    BoardCelestialOrbComponent,
    BoardHorizontalDaytimeBarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-horizontal-timeline.component.html',
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class BoardHorizontalTimelineComponent {
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('roadScroller');
  private readonly track = viewChild<ElementRef<HTMLElement>>('roadTrack');
  private initializedDay = false;

  readonly board = input.required<BoardView>();
  readonly notes = input.required<BoardNoteView[]>();
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly dayTime = input<HorizontalDayTimeSnapshot | null>(null);
  /** Enables the full manual day-time testing bar (slider/presets/cycle) when needed. */
  readonly showDayTimeTestingBar = input(false);
  readonly canPost = input(true);
  readonly canPin = input(true);
  readonly canEdit = input(true);
  readonly canDelete = input(true);

  readonly dayTimeAction = output<HorizontalDayTimeAction>();
  readonly addNote = output<HorizontalAddRequest>();
  readonly edit = output<BoardNoteView>();
  readonly remove = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
  readonly favorite = output<BoardNoteView>();
  readonly reply = output<BoardNoteView>();
  readonly tagClick = output<string>();
  readonly crossRefClick = output<BoardCrossRefView>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();
  readonly openModal = output<TimelineInspectRequest>();

  readonly todayKey = todayMoscowKey();
  readonly yesterdayKey = shiftDateKey(this.todayKey, -1);

  readonly selectedDay = signal<string>(this.todayKey);
  readonly showAllDays = signal(false);
  readonly compact = signal(false);
  readonly scale = signal<RoadScale>('wide');
  readonly isFullscreen = signal(false);
  readonly clusterIndices = signal<Record<string, number>>({});

  readonly activeDayTime = computed<HorizontalDayTimeSnapshot>(
    () => this.dayTime() ?? createDefaultDayTimeSnapshot(),
  );

  readonly availableDays = computed(() => {
    const counts = new Map<string, number>();
    for (const note of this.notes()) {
      const key = diaryDayKey(note);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, count]) => ({ key, count, label: diaryDayLabel(key) }));
  });

  readonly dayNotes = computed(() => {
    const notes = this.showAllDays()
      ? this.notes()
      : this.notes().filter((note) => diaryDayKey(note) === this.selectedDay());
    return sortDiaryNotes(notes);
  });

  readonly startHour = computed(() => {
    const earliest = this.dayNotes().reduce(
      (min, note) => Math.min(min, diaryMinutesOfDay(note)),
      8 * 60,
    );
    return earliest < 8 * 60 ? 0 : 8;
  });

  readonly endHour = 24;

  readonly totalMinutesSpan = computed(() => Math.max(60, (this.endHour - this.startHour()) * 60));

  readonly hours = computed(() => {
    const start = this.startHour();
    const list: Array<{ hour: number; label: string; leftPct: number }> = [];
    const span = this.endHour - start;
    for (let h = start; h <= this.endHour; h++) {
      list.push({
        hour: h,
        label: `${String(h).padStart(2, '0')}:00`,
        leftPct: ((h - start) / span) * 100,
      });
    }
    return list;
  });

  readonly quickHours = computed(() => [8, 12, 15, 18, 21, 23].filter((h) => h >= this.startHour()));

  readonly clusters = computed<HorizontalCluster[]>(() => {
    const buckets = new Map<number, BoardNoteView[]>();
    for (const note of this.dayNotes()) {
      const mins = diaryMinutesOfDay(note);
      const bucket = Math.floor(mins / 30) * 30;
      const list = buckets.get(bucket) ?? [];
      list.push(note);
      buckets.set(bucket, list);
    }

    const startMins = this.startHour() * 60;
    const span = this.totalMinutesSpan();
    const entries = [...buckets.entries()].sort(([a], [b]) => a - b);

    return entries.map(([bucketMinutes, list], index) => {
      const rawPct = ((bucketMinutes - startMins + 15) / span) * 100;
      const leftPct = Math.max(4, Math.min(96, rawPct));
      const hh = String(Math.floor(bucketMinutes / 60)).padStart(2, '0');
      const mm = String(bucketMinutes % 60).padStart(2, '0');
      const stemPattern = [8, 22, 12, 26];
      return {
        key: `${this.showAllDays() ? 'all' : this.selectedDay()}-${bucketMinutes}`,
        bucketMinutes,
        timeLabel: list.length === 1 ? diaryTimeLabel(list[0]) || `${hh}:${mm}` : `${hh}:${mm}`,
        leftPct,
        stemHeightPx: this.compact() ? 6 + (index % 2) * 14 : stemPattern[index % stemPattern.length],
        notes: list,
      };
    });
  });

  readonly roadWidthPx = computed<number | null>(() => {
    switch (this.scale()) {
      case 'wide':
        return 1920;
      case 'ultra':
        return 2680;
      default:
        return null;
    }
  });

  readonly nowMarkerPct = computed<number | null>(() => {
    if (this.showAllDays() || this.selectedDay() !== this.todayKey) return null;
    const mins = this.activeDayTime().liveMinutes;
    const startMins = this.startHour() * 60;
    const pct = ((mins - startMins) / this.totalMinutesSpan()) * 100;
    return pct >= 0 && pct <= 100 ? pct : null;
  });

  readonly celestial = computed<CelestialOrbState>(() =>
    computeCelestialOrb(this.activeDayTime().visualMinutes, this.startHour(), this.endHour),
  );

  readonly activeDayTitle = computed(() =>
    this.showAllDays()
      ? `Все дни · ${this.notes().length} записей по часам суток`
      : `${diaryDayLabel(this.selectedDay())} · ${this.selectedDay()}`,
  );

  constructor() {
    effect(
      () => {
        const days = this.availableDays();
        if (this.initializedDay || !days.length) return;
        this.initializedDay = true;
        const hasToday = days.some((d) => d.key === this.todayKey);
        if (!hasToday) {
          this.selectedDay.set(days[days.length - 1].key);
        }
      },
      { allowSignalWrites: true },
    );
  }

  activeClusterNote(cluster: HorizontalCluster): BoardNoteView {
    const idx = this.activeClusterIndex(cluster);
    return cluster.notes[idx] ?? cluster.notes[0];
  }

  activeClusterIndex(cluster: HorizontalCluster): number {
    const saved = this.clusterIndices()[cluster.key] ?? 0;
    return Math.max(0, Math.min(saved, cluster.notes.length - 1));
  }

  stepCluster(cluster: HorizontalCluster, delta: number): void {
    const total = cluster.notes.length;
    if (total <= 1) return;
    const current = this.activeClusterIndex(cluster);
    const next = (current + delta + total) % total;
    this.clusterIndices.update((map) => ({ ...map, [cluster.key]: next }));
  }

  inspectCluster(cluster: HorizontalCluster, event?: Event): void {
    if (event) {
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, a, input, video, audio, [data-no-drag]')) return;
    }
    const dayText = this.showAllDays()
      ? 'Все дни'
      : `${diaryDayLabel(this.selectedDay())} · ${this.selectedDay()}`;
    this.openModal.emit({
      notes: cluster.notes,
      initialIndex: this.activeClusterIndex(cluster),
      title: cluster.notes.length > 1 ? `Стопка ${cluster.timeLabel} (${cluster.notes.length})` : `Запись · ${cluster.timeLabel}`,
      subtitle: dayText,
    });
  }

  pickDay(dayKey: string): void {
    this.showAllDays.set(false);
    this.selectedDay.set(dayKey);
  }

  shiftDay(delta: number): void {
    this.showAllDays.set(false);
    this.selectedDay.set(shiftDateKey(this.selectedDay(), delta));
  }

  onDateInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    if (val) this.pickDay(val);
  }

  onEscape(): void {
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    if (this.isFullscreen()) this.isFullscreen.set(false);
  }

  cycleScale(): void {
    const order: RoadScale[] = ['fit', 'wide', 'ultra'];
    const next = order[(order.indexOf(this.scale()) + 1) % order.length];
    this.scale.set(next);
  }

  scaleLabel(): string {
    switch (this.scale()) {
      case 'wide':
        return '1.5× Шире';
      case 'ultra':
        return '2× Дорога';
      default:
        return '1× Экран';
    }
  }

  jumpToHour(hour: number): void {
    const scroller = this.scroller()?.nativeElement;
    const track = this.track()?.nativeElement;
    if (!scroller || !track) return;
    const span = this.endHour - this.startHour();
    const frac = Math.max(0, Math.min(1, (hour - this.startHour()) / span));
    const targetLeft = frac * track.scrollWidth - scroller.clientWidth / 2;
    scroller.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }

  onAxisClick(event: MouseEvent): void {
    if (!this.canPost()) return;
    const axis = event.currentTarget as HTMLElement;
    const rect = axis.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(0.995, (event.clientX - rect.left) / Math.max(1, rect.width)));
    const startMins = this.startHour() * 60;
    const rawMins = startMins + ratio * this.totalMinutesSpan();
    const snapped = Math.max(0, Math.min(1435, Math.round(rawMins / 15) * 15));
    const hh = String(Math.floor(snapped / 60)).padStart(2, '0');
    const mm = String(snapped % 60).padStart(2, '0');
    this.addNote.emit({
      dateKey: this.selectedDay(),
      time: `${hh}:${mm}`,
      clientX: event.clientX,
      clientY: Math.max(96, event.clientY - 260),
    });
  }
}
