import { Injectable, OnDestroy, signal } from '@angular/core';
import { GlobePinItem } from './globe-notes.utils';

export type ChronicleSpeed = 0.5 | 1 | 2;

/** Manages World Chronicle timeline scrubber & auto-play playback for the Lab Globe view. */
@Injectable()
export class GlobeChronicleStore implements OnDestroy {
  readonly open = signal(false);
  readonly playing = signal(false);
  readonly progressive = signal(true);
  readonly speed = signal<ChronicleSpeed>(1);
  readonly index = signal(0);

  private autoInitialized = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private onSeekCallback: ((pin: GlobePinItem) => void) | null = null;
  private pinsResolver: (() => readonly GlobePinItem[]) | null = null;

  bind(getPins: () => readonly GlobePinItem[], onSeek: (pin: GlobePinItem) => void): void {
    this.pinsResolver = getPins;
    this.onSeekCallback = onSeek;
  }

  autoInitIfReady(datedPins: readonly GlobePinItem[]): boolean {
    if (this.autoInitialized || datedPins.length < 3) return false;
    this.autoInitialized = true;
    this.open.set(true);
    this.index.set(0);
    return true;
  }

  toggleOpen(): boolean {
    const next = !this.open();
    this.open.set(next);
    if (!next) {
      this.stop();
      return false;
    }
    const pins = this.pinsResolver?.() ?? [];
    if (pins.length > 0) {
      this.seek(Math.min(this.index(), pins.length - 1));
    }
    return true;
  }

  togglePlay(): boolean {
    if (this.playing()) {
      this.stop();
      return false;
    }
    const pins = this.pinsResolver?.() ?? [];
    if (pins.length < 2) return false;
    this.playing.set(true);
    this.restartTimer();
    return true;
  }

  cycleSpeed(): void {
    const order: readonly ChronicleSpeed[] = [1, 2, 0.5];
    this.speed.set(order[(order.indexOf(this.speed()) + 1) % order.length]);
    if (this.playing()) this.restartTimer();
  }

  toggleProgressive(): void {
    this.progressive.update((v) => !v);
  }

  seek(idx: number): void {
    const pins = this.pinsResolver?.() ?? [];
    if (!pins.length) return;
    const clamped = Math.max(0, Math.min(pins.length - 1, idx));
    this.index.set(clamped);
    this.onSeekCallback?.(pins[clamped]);
  }

  step(delta: number): void {
    const pins = this.pinsResolver?.() ?? [];
    if (!pins.length) return;
    this.seek((this.index() + delta + pins.length) % pins.length);
  }

  syncIndexById(pinId: string): void {
    const pins = this.pinsResolver?.() ?? [];
    const idx = pins.findIndex((p) => p.id === pinId);
    if (idx >= 0) this.index.set(idx);
  }

  stop(): void {
    this.playing.set(false);
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  ngOnDestroy(): void {
    this.stop();
  }

  private restartTimer(): void {
    if (this.timer) clearInterval(this.timer);
    const ms = this.speed() === 2 ? 1700 : this.speed() === 0.5 ? 5000 : 3100;
    this.timer = setInterval(() => {
      const pins = this.pinsResolver?.() ?? [];
      if (!pins.length) return;
      const next = this.index() + 1;
      if (next >= pins.length) {
        this.stop();
      } else {
        this.seek(next);
      }
    }, ms);
  }
}
