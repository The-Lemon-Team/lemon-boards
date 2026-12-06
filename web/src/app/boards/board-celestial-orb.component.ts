import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { CelestialOrbState } from '@lemon/boards-sdk';

let nextOrbInstanceId = 0;

/**
 * Interactive Moon <-> Sun celestial orb for the horizontal timeline sky.
 * Supports clicking to toggle the day-time controls or dragging horizontally to scrub day time.
 */
@Component({
  selector: 'app-board-celestial-orb',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-celestial-orb.component.html',
})
export class BoardCelestialOrbComponent {
  private readonly uid = ++nextOrbInstanceId;
  private dragStartX = 0;
  private moved = false;

  readonly orb = input.required<CelestialOrbState>();
  readonly showRays = input(true);
  readonly startHour = input(8);
  readonly endHour = input(24);
  readonly timeLabel = input('12:00');
  readonly controlsOpen = input(false);
  readonly interactive = input(false);

  readonly orbClick = output<void>();
  readonly scrubMinutes = output<number>();

  readonly dragging = signal(false);

  readonly maskId = `hline-orb-mask-${this.uid}`;
  readonly gradId = `hline-orb-grad-${this.uid}`;
  readonly craterOpacity = computed(() => Math.round(Math.max(0, this.orb().moonFactor - 0.15) * 0.55 * 100) / 100);
  readonly tooltip = computed(() => {
    const base = `${this.orb().phaseEmoji} ${this.timeLabel()} · ${this.orb().phaseLabel}`;
    return this.interactive() ? `${base} — нажмите для настроек или потяните по небу` : base;
  });

  onPointerDown(event: PointerEvent): void {
    if (!this.interactive() || event.button !== 0) return;
    event.stopPropagation();
    const target = event.currentTarget as HTMLElement | null;
    const sky = target?.closest('.hline-sky') as HTMLElement | null;
    if (!target || !sky) return;

    target.setPointerCapture(event.pointerId);
    this.dragStartX = event.clientX;
    this.moved = false;
    this.dragging.set(true);
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.dragging()) return;
    event.stopPropagation();
    if (!this.moved && Math.abs(event.clientX - this.dragStartX) >= 5) {
      this.moved = true;
    }
    if (!this.moved) return;

    const sky = (event.currentTarget as HTMLElement | null)?.closest('.hline-sky') as HTMLElement | null;
    if (!sky) return;
    const rect = sky.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
    const startMins = this.startHour() * 60;
    const span = Math.max(60, (this.endHour() - this.startHour()) * 60);
    const minutes = Math.round(startMins + ratio * span);
    this.scrubMinutes.emit(minutes);
  }

  onPointerUp(event: PointerEvent): void {
    if (!this.dragging()) return;
    event.stopPropagation();
    const target = event.currentTarget as HTMLElement | null;
    if (target?.hasPointerCapture(event.pointerId)) {
      target.releasePointerCapture(event.pointerId);
    }
    const wasClick = !this.moved;
    this.dragging.set(false);
    this.moved = false;
    if (wasClick) {
      this.orbClick.emit();
    }
  }

  onPointerCancel(): void {
    this.dragging.set(false);
    this.moved = false;
  }
}
