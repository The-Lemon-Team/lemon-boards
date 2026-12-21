import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  BoardSatellite,
  clampSatelliteAnchor,
  generateSatelliteSeed,
} from '@lemon/boards-sdk';
import { BoardSatellitePopoverComponent } from './board-satellite-popover.component';
import { BoardSatelliteWeatherBodyComponent } from './board-satellite-weather-body.component';
import { SatelliteOrbitController } from './satellite-orbit.controller';
import { ResolvedWeatherView, SatelliteWeatherService } from './satellite-weather.service';

const SATELLITE_DRAG_THRESHOLD_PX = 5;

@Component({
  selector: 'app-board-satellites-layer',
  standalone: true,
  imports: [BoardSatelliteWeatherBodyComponent, BoardSatellitePopoverComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-satellites-layer.component.html',
  host: {
    '(document:click)': 'openPopoverId.set(null)',
    '(document:keydown.escape)': 'openPopoverId.set(null)',
  },
})
export class BoardSatellitesLayerComponent implements AfterViewInit, OnDestroy {
  private readonly ngZone = inject(NgZone);
  private readonly weatherService = inject(SatelliteWeatherService);
  private readonly layerRef = viewChild<ElementRef<HTMLElement>>('satLayer');
  private readonly orbit = new SatelliteOrbitController(this.ngZone);
  private dragCleanup: (() => void) | null = null;
  private viewReady = false;

  readonly satellites = input<BoardSatellite[]>([]);
  readonly boardWidth = input(1920);
  readonly boardHeight = input(1080);
  readonly isDark = input(false);
  readonly canManage = input(false);

  readonly satellitesChange = output<BoardSatellite[]>();
  readonly draggingChange = output<boolean>();

  readonly openPopoverId = signal<string | null>(null);
  readonly hoveredId = signal<string | null>(null);
  readonly draggingId = signal<string | null>(null);

  readonly visibleSatellites = computed(() => this.satellites().filter((s) => s.enabled));

  readonly weatherBySatId = computed<Record<string, ResolvedWeatherView>>(() => {
    const dark = this.isDark();
    // Subscribe to weather signals so view updates reactively when fetch completes.
    this.weatherService.snapshots();
    this.weatherService.loadingLocations();
    const out: Record<string, ResolvedWeatherView> = {};
    for (const sat of this.visibleSatellites()) {
      if (sat.kind === 'WEATHER') {
        out[sat.id] = this.weatherService.resolveForSatellite(sat, dark);
      }
    }
    return out;
  });

  constructor() {
    effect(() => {
      const locations = this.visibleSatellites()
        .filter((sat) => sat.kind === 'WEATHER' && sat.weather?.mode !== 'manual')
        .map((sat) => sat.weather?.location || 'Москва');
      if (!locations.length) return;
      untracked(() => {
        queueMicrotask(() => {
          for (const loc of locations) {
            void this.weatherService.ensureWeather(loc);
          }
        });
      });
    });

    effect(() => {
      const sats = this.visibleSatellites();
      const openId = this.openPopoverId();
      const hoverId = this.hoveredId();
      const dragId = this.draggingId();
      if (!this.viewReady) return;
      const paused = new Set<string>();
      if (openId) paused.add(openId);
      if (hoverId) paused.add(hoverId);
      if (dragId) paused.add(dragId);
      queueMicrotask(() => {
        this.orbit.sync(sats, this.layerRef()?.nativeElement ?? null, paused);
      });
    });
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    const paused = new Set<string>();
    if (this.openPopoverId()) paused.add(this.openPopoverId()!);
    this.orbit.sync(this.visibleSatellites(), this.layerRef()?.nativeElement ?? null, paused);
  }

  ngOnDestroy(): void {
    this.dragCleanup?.();
    this.dragCleanup = null;
    this.orbit.destroy();
  }

  popoverPlacementClass(sat: BoardSatellite): string {
    const nearRight = sat.anchorX > this.boardWidth() - 360;
    const nearBottom = sat.anchorY > this.boardHeight() - 360;
    return [
      nearRight ? 'sat-anchor__pop--left' : 'sat-anchor__pop--right',
      nearBottom ? 'sat-anchor__pop--top' : 'sat-anchor__pop--bottom',
    ].join(' ');
  }

  onMouseEnter(satId: string): void {
    this.hoveredId.set(satId);
    this.orbit.setPaused(satId, true);
  }

  onMouseLeave(satId: string): void {
    if (this.hoveredId() === satId) {
      this.hoveredId.set(null);
    }
    if (this.openPopoverId() !== satId && this.draggingId() !== satId) {
      this.orbit.setPaused(satId, false);
    }
  }

  onSatellitePointerDown(event: PointerEvent, sat: BoardSatellite): void {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-no-drag]')) return;

    event.preventDefault();
    event.stopPropagation();
    this.dragCleanup?.();

    const anchorEl = (event.currentTarget as HTMLElement).closest('.sat-anchor') as HTMLElement | null;
    if (!anchorEl) return;

    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    const scaleEl = anchorEl.closest('.board-scale') as HTMLElement | null;
    const dragScale = scaleEl ? scaleEl.getBoundingClientRect().width / Math.max(1, this.boardWidth()) || 1 : 1;
    const canDrag = this.canManage();

    let dragging = false;
    let latestDx = 0;
    let latestDy = 0;
    let rafId = 0;

    try {
      anchorEl.setPointerCapture(pointerId);
    } catch {
      // Ignore synthetic events without capture support.
    }

    const applyPreview = () => {
      rafId = 0;
      anchorEl.style.transform = `translate3d(${latestDx}px, ${latestDy}px, 0)`;
    };

    const cleanup = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      anchorEl.style.transform = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      try {
        if (anchorEl.hasPointerCapture(pointerId)) {
          anchorEl.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore already released capture.
      }
      if (this.dragCleanup === cleanup) {
        this.dragCleanup = null;
      }
    };

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId || !canDrag) return;
      latestDx = (moveEvent.clientX - startX) / dragScale;
      latestDy = (moveEvent.clientY - startY) / dragScale;
      if (!dragging && Math.hypot(latestDx, latestDy) * dragScale < SATELLITE_DRAG_THRESHOLD_PX) {
        return;
      }
      if (!dragging) {
        dragging = true;
        this.orbit.setPaused(sat.id, true);
        this.ngZone.run(() => {
          this.openPopoverId.set(null);
          this.draggingId.set(sat.id);
          this.draggingChange.emit(true);
        });
      }
      if (!rafId) {
        rafId = requestAnimationFrame(applyPreview);
      }
    };

    const finish = (upEvent: PointerEvent, cancelled: boolean) => {
      if (upEvent.pointerId !== pointerId) return;
      const wasDragging = dragging;
      cleanup();

      if (!wasDragging) {
        if (!cancelled) {
          this.ngZone.run(() => {
            this.openPopoverId.update((cur) => (cur === sat.id ? null : sat.id));
          });
        }
        return;
      }

      this.ngZone.run(() => {
        this.draggingId.set(null);
        this.draggingChange.emit(false);
        if (cancelled) return;

        const dx = (upEvent.clientX - startX) / dragScale;
        const dy = (upEvent.clientY - startY) / dragScale;
        const clamped = clampSatelliteAnchor({
          anchorX: sat.anchorX + dx,
          anchorY: sat.anchorY + dy,
          boardWidth: this.boardWidth(),
          boardHeight: this.boardHeight(),
          orbitRadius: sat.orbitRadius,
        });
        const newSeed = generateSatelliteSeed();
        const next = this.satellites().map((item) =>
          item.id === sat.id
            ? { ...item, anchorX: clamped.anchorX, anchorY: clamped.anchorY, pathSeed: newSeed }
            : item,
        );
        this.orbit.resetPath(sat.id);
        this.satellitesChange.emit(next);
      });
    };

    const onUp = (e: PointerEvent) => finish(e, false);
    const onCancel = (e: PointerEvent) => finish(e, true);

    this.dragCleanup = cleanup;
    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    });
  }

  onUpdateSatellite(patch: Partial<BoardSatellite> & { id: string }): void {
    const next = this.satellites().map((item) => (item.id === patch.id ? { ...item, ...patch } : item));
    this.satellitesChange.emit(next);
  }

  onRemoveSatellite(satId: string): void {
    if (this.openPopoverId() === satId) {
      this.openPopoverId.set(null);
    }
    const next = this.satellites().filter((item) => item.id !== satId);
    this.satellitesChange.emit(next);
  }

  onRefreshWeather(location: string): void {
    void this.weatherService.ensureWeather(location, true);
  }

  onRebuildPath(satId: string): void {
    this.orbit.resetPath(satId);
  }
}
