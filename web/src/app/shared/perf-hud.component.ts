import { ChangeDetectionStrategy, Component, NgZone, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { BoardPerfMonitorService } from '../core/board-perf-monitor.service';

interface PerfHudSummary {
  cdCycles: number;
  longTasks: number;
  dndFrames: number;
  dndHits: number;
  modals: number;
}

@Component({
  selector: 'app-perf-hud',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './perf-hud.component.html',
})
export class PerfHudComponent implements OnInit, OnDestroy {
  readonly perf = inject(BoardPerfMonitorService);
  private readonly ngZone = inject(NgZone);
  private timer: ReturnType<typeof setInterval> | null = null;

  readonly saving = signal(false);
  readonly statusText = signal('');
  readonly summary = signal<PerfHudSummary>({
    cdCycles: 0,
    longTasks: 0,
    dndFrames: 0,
    dndHits: 0,
    modals: 0,
  });

  ngOnInit(): void {
    this.refreshSummary();
    this.ngZone.runOutsideAngular(() => {
      this.timer = setInterval(() => {
        const next = this.readSummary();
        const cur = this.summary();
        if (
          next.cdCycles !== cur.cdCycles ||
          next.longTasks !== cur.longTasks ||
          next.dndFrames !== cur.dndFrames ||
          next.dndHits !== cur.dndHits ||
          next.modals !== cur.modals
        ) {
          this.ngZone.run(() => this.summary.set(next));
        }
      }, 2000);
    });
  }

  ngOnDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async saveReport(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      const res = await this.perf.saveToServer('walkthrough');
      if (res.saved && res.filename) {
        this.statusText.set(`✓ ${res.filename}`);
      } else {
        this.statusText.set(`⚠ ${res.reason || 'не удалось сохранить'}`);
      }
    } finally {
      this.saving.set(false);
    }
  }

  async resetCounters(): Promise<void> {
    await this.perf.resetAll();
    this.statusText.set('сброшено');
    this.refreshSummary();
  }

  private refreshSummary(): void {
    this.summary.set(this.readSummary());
  }

  private readSummary(): PerfHudSummary {
    const snap = this.perf.snapshot();
    const byName = new Map(snap.buckets.map((b) => [b.bucket, b.calls]));
    return {
      cdCycles: snap.cdCycles,
      longTasks: snap.longTasks.count,
      dndFrames: (byName.get('drag.rafPreview') ?? 0) + (byName.get('dnd.ghostFrame') ?? 0),
      dndHits: (byName.get('dnd.rectHitTest') ?? 0) + (byName.get('dnd.elementsFromPoint') ?? 0),
      modals: byName.get('modal.open') ?? 0,
    };
  }
}
