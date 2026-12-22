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
  HorizontalAxisTick,
  HorizontalDisplayStyle,
  HorizontalDrillTarget,
  HorizontalHorizon,
  HorizontalJumpPill,
  HorizontalRoadScale,
  SimpleBoardTab,
  axisDateKeyAtRatio,
  buildHorizontalRetroLayout,
  computeCelestialOrb,
  getHorizontalRoadScaleLabel,
  getHorizontalRoadWidthPx,
  getNoteDateKey,
  shiftAnchorDateByHorizon,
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
  shiftDateKey,
  sortDiaryNotes,
  todayMoscowKey,
} from '../core/timeline-diary.utils';
import { BoardCelestialOrbComponent } from './board-celestial-orb.component';
import { BoardHorizontalDaytimeBarComponent } from './board-horizontal-daytime-bar.component';
import {
  HorizontalAddRequest,
  RenderHorizontalCluster,
  TimelineInspectRequest,
  buildDayClusters,
  persistHorizon,
  readStoredHorizon,
} from './board-horizontal-timeline.utils';
import { BoardHorizontalToolbarComponent } from './board-horizontal-toolbar.component';
import { BoardNoteCardComponent } from './board-note-card.component';

export type { HorizontalAddRequest, RenderHorizontalCluster, TimelineInspectRequest };

/**
 * Horizontal Timeline supporting both the classic 24h Day road (with celestial orb)
 * and retrospective Month / Season / Year panoramas with milestones, beacons,
 * seasonal bands, activity-peak sparklines and drill-down navigation.
 */
@Component({
  selector: 'app-board-horizontal-timeline',
  standalone: true,
  imports: [
    HorizontalScrollUxDirective,
    BoardNoteCardComponent,
    BoardCelestialOrbComponent,
    BoardHorizontalDaytimeBarComponent,
    BoardHorizontalToolbarComponent,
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
  private initializedSlug: string | null = null;
  private displayStyleManuallySet = false;

  readonly board = input.required<BoardView>();
  readonly notes = input.required<BoardNoteView[]>();
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly dayTime = input<HorizontalDayTimeSnapshot | null>(null);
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

  readonly horizon = signal<HorizontalHorizon>('day');
  readonly selectedDay = signal<string>(this.todayKey);
  readonly showAllDays = signal(false);
  readonly displayStyle = signal<HorizontalDisplayStyle>('cards');
  readonly milestonesOnly = signal(false);
  readonly scale = signal<HorizontalRoadScale>('wide');
  readonly isFullscreen = signal(false);
  readonly clusterIndices = signal<Record<string, number>>({});

  readonly isRetro = computed(() => this.horizon() !== 'day');
  readonly activeDayTime = computed(() => this.dayTime() ?? createDefaultDayTimeSnapshot());
  readonly availableDays = computed(() => {
    const counts = new Map<string, number>();
    for (const note of this.notes()) counts.set(diaryDayKey(note), (counts.get(diaryDayKey(note)) ?? 0) + 1);
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, count]) => ({ key, count, label: diaryDayLabel(key) }));
  });
  readonly dayNotes = computed(() =>
    sortDiaryNotes(this.showAllDays() ? this.notes() : this.notes().filter((n) => diaryDayKey(n) === this.selectedDay())),
  );
  readonly startHour = computed(() => (this.dayNotes().some((n) => diaryMinutesOfDay(n) < 8 * 60) ? 0 : 8));
  readonly endHour = 24;
  readonly totalMinutesSpan = computed(() => Math.max(60, (this.endHour - this.startHour()) * 60));
  readonly hours = computed(() => {
    const start = this.startHour();
    const span = this.endHour - start;
    return Array.from({ length: span + 1 }, (_, i) => ({
      hour: start + i,
      label: `${String(start + i).padStart(2, '0')}:00`,
      leftPct: (i / span) * 100,
    }));
  });
  readonly quickHours = computed(() => [8, 12, 15, 18, 21, 23].filter((h) => h >= this.startHour()));

  readonly retroLayout = computed(() => {
    const h = this.horizon();
    if (h === 'day') return null;
    return buildHorizontalRetroLayout(this.notes(), h, this.selectedDay(), {
      scale: this.scale(),
      displayStyle: this.displayStyle(),
      milestonesOnly: this.milestonesOnly(),
    });
  });

  readonly clusters = computed<RenderHorizontalCluster[]>(() => {
    const retro = this.retroLayout();
    if (retro) return retro.clusters;
    return buildDayClusters(
      this.dayNotes(),
      this.showAllDays() ? 'all' : this.selectedDay(),
      this.startHour(),
      this.totalMinutesSpan(),
      this.displayStyle() === 'compact',
    );
  });

  readonly roadWidthPx = computed(() => getHorizontalRoadWidthPx(this.scale()));
  readonly scaleLabel = computed(() => getHorizontalRoadScaleLabel(this.scale()));
  readonly visibleNotesCount = computed(() => this.retroLayout()?.notes.length ?? this.dayNotes().length);
  readonly nowMarkerPct = computed<number | null>(() => {
    if (this.isRetro() || this.showAllDays() || this.selectedDay() !== this.todayKey) return null;
    const pct = ((this.activeDayTime().liveMinutes - this.startHour() * 60) / this.totalMinutesSpan()) * 100;
    return pct >= 0 && pct <= 100 ? pct : null;
  });
  readonly celestial = computed(() => computeCelestialOrb(this.activeDayTime().visualMinutes, this.startHour(), this.endHour));
  readonly activeTitle = computed(() => {
    const retro = this.retroLayout();
    if (retro) return retro.period.title;
    return this.showAllDays() ? `Все дни · ${this.notes().length} записей` : `${diaryDayLabel(this.selectedDay())} · ${this.selectedDay()}`;
  });
  readonly skyToneClass = computed(() => {
    const retro = this.retroLayout();
    if (!retro) return '';
    return retro.period.seasonId ? `hline-sky--${retro.period.seasonId}` : 'hline-sky--year';
  });

  constructor() {
    effect(
      () => {
        const slug = this.board().slug;
        const notes = this.notes();
        if (this.initializedSlug === slug) return;
        this.initializedSlug = slug;
        const stored = readStoredHorizon(slug);
        if (stored) {
          this.horizon.set(stored);
          if (stored === 'year' && !this.displayStyleManuallySet) this.displayStyle.set('beacons');
        }
        if (notes.length && !notes.some((n) => getNoteDateKey(n) === this.todayKey)) {
          const latest = notes.map(getNoteDateKey).sort().pop();
          if (latest) this.selectedDay.set(latest);
        }
      },
      { allowSignalWrites: true },
    );
  }

  activeClusterNote(cluster: RenderHorizontalCluster): BoardNoteView {
    return cluster.notes[this.activeClusterIndex(cluster)] ?? cluster.notes[0];
  }

  activeClusterIndex(cluster: RenderHorizontalCluster): number {
    return Math.max(0, Math.min(this.clusterIndices()[cluster.key] ?? 0, cluster.notes.length - 1));
  }

  stepCluster(cluster: RenderHorizontalCluster, delta: number): void {
    if (cluster.notes.length <= 1) return;
    const next = (this.activeClusterIndex(cluster) + delta + cluster.notes.length) % cluster.notes.length;
    this.clusterIndices.update((map) => ({ ...map, [cluster.key]: next }));
  }

  inspectCluster(cluster: RenderHorizontalCluster, event?: Event): void {
    if (event && (event.target as HTMLElement | null)?.closest('button, a, input, video, audio, [data-no-drag]')) return;
    this.openModal.emit({
      notes: cluster.notes,
      initialIndex: this.activeClusterIndex(cluster),
      title: cluster.notes.length > 1 ? `Стопка ${cluster.timeLabel} (${cluster.notes.length})` : `Запись · ${cluster.timeLabel}`,
      subtitle: this.isRetro() ? cluster.rangeLabel : this.showAllDays() ? 'Все дни' : `${diaryDayLabel(this.selectedDay())} · ${this.selectedDay()}`,
    });
  }

  setHorizon(next: HorizontalHorizon): void {
    this.horizon.set(next);
    persistHorizon(this.board().slug, next);
    if (next !== 'day') this.showAllDays.set(false);
    if (next === 'year' && !this.displayStyleManuallySet && this.notes().length > 12) this.displayStyle.set('beacons');
    else if (next === 'day' && !this.displayStyleManuallySet && this.displayStyle() === 'beacons') this.displayStyle.set('cards');
    this.scroller()?.nativeElement.scrollTo({ left: 0, behavior: 'smooth' });
  }

  pickDay(dayKey: string): void {
    this.showAllDays.set(false);
    this.selectedDay.set(dayKey);
  }

  shiftPeriod(delta: number): void {
    this.showAllDays.set(false);
    this.selectedDay.set(shiftAnchorDateByHorizon(this.horizon(), this.selectedDay(), delta));
  }

  jumpToCurrent(): void {
    this.showAllDays.set(false);
    this.selectedDay.set(this.todayKey);
  }

  applyDrillTarget(target: HorizontalDrillTarget, event?: Event): void {
    event?.stopPropagation();
    this.selectedDay.set(target.dateKey);
    this.setHorizon(target.horizon);
  }

  onTickClick(tick: HorizontalAxisTick, event: Event): void {
    if (tick.drillTarget) this.applyDrillTarget(tick.drillTarget, event);
  }

  onRetroJump(pill: HorizontalJumpPill): void {
    this.scrollToPct(pill.pct);
  }

  jumpToHour(hour: number): void {
    this.scrollToPct(((hour - this.startHour()) / (this.endHour - this.startHour())) * 100);
  }

  private scrollToPct(pct: number): void {
    const scroller = this.scroller()?.nativeElement;
    const track = this.track()?.nativeElement;
    if (!scroller || !track) return;
    scroller.scrollTo({ left: Math.max(0, (Math.max(0, Math.min(100, pct)) / 100) * track.scrollWidth - scroller.clientWidth / 2), behavior: 'smooth' });
  }

  cycleDisplayStyle(): void {
    this.displayStyleManuallySet = true;
    const order: HorizontalDisplayStyle[] = ['cards', 'compact', 'beacons'];
    this.displayStyle.set(order[(order.indexOf(this.displayStyle()) + 1) % order.length]);
  }

  cycleScale(): void {
    const order: HorizontalRoadScale[] = this.isRetro() ? ['fit', 'wide', 'ultra', 'panorama'] : ['fit', 'wide', 'ultra'];
    this.scale.set(order[(order.indexOf(this.scale()) + 1) % order.length]);
  }

  beaconTitle(note: BoardNoteView): string {
    if (note.title?.trim()) return note.title.trim();
    const cleaned = (note.content || '').replace(/\s+/g, ' ').trim();
    return cleaned.length > 52 ? `${cleaned.slice(0, 52)}…` : cleaned || note.actorName;
  }

  onEscape(): void {
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    if (this.isFullscreen()) this.isFullscreen.set(false);
  }

  onAxisClick(event: MouseEvent): void {
    if (!this.canPost()) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const ratio = Math.max(0, Math.min(0.995, (event.clientX - rect.left) / Math.max(1, rect.width)));
    const h = this.horizon();
    if (h !== 'day') {
      this.addNote.emit({ dateKey: axisDateKeyAtRatio(h, this.selectedDay(), ratio), time: '12:00', clientX: event.clientX, clientY: Math.max(96, event.clientY - 260) });
      return;
    }
    const snapped = Math.max(0, Math.min(1435, Math.round((this.startHour() * 60 + ratio * this.totalMinutesSpan()) / 15) * 15));
    this.addNote.emit({
      dateKey: this.selectedDay(),
      time: `${String(Math.floor(snapped / 60)).padStart(2, '0')}:${String(snapped % 60).padStart(2, '0')}`,
      clientX: event.clientX,
      clientY: Math.max(96, event.clientY - 260),
    });
  }
}
