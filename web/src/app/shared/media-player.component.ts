import { ChangeDetectionStrategy, Component, ElementRef, computed, input, signal, viewChild } from '@angular/core';
import { BoardNoteMedia } from '@lemon/boards-sdk';
import { formatSeconds } from '../core/board-style.utils';

@Component({
  selector: 'app-media-player',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './media-player.component.html',
})
export class MediaPlayerComponent {
  readonly media = input.required<BoardNoteMedia[]>();

  private readonly audioRef = viewChild<ElementRef<HTMLAudioElement>>('audioEl');
  private readonly videoRef = viewChild<ElementRef<HTMLVideoElement>>('videoEl');

  readonly activeIndex = signal(0);
  readonly safeIndex = computed(() =>
    Math.min(this.activeIndex(), Math.max(0, this.media().length - 1)),
  );
  readonly active = computed<BoardNoteMedia | null>(() => this.media()[this.safeIndex()] ?? null);
  readonly hasPlaylist = computed(() => this.media().length > 1);
  readonly playing = signal(false);
  readonly muted = signal(false);
  readonly volume = signal(0.85);
  readonly rate = signal(1);
  readonly currentTime = signal(0);
  readonly duration = signal(0);
  readonly effectiveDuration = computed(() => this.duration() || this.active()?.durationSeconds || 0);
  readonly rates = [0.75, 1, 1.25, 1.5, 2];

  private element(): HTMLMediaElement | null {
    return this.audioRef()?.nativeElement ?? this.videoRef()?.nativeElement ?? null;
  }

  isAudio(item: BoardNoteMedia): boolean {
    return item.kind === 'AUDIO';
  }

  togglePlay(): void {
    const element = this.element();
    if (!element) return;
    if (element.paused) {
      void element.play().catch(() => this.playing.set(false));
    } else {
      element.pause();
    }
  }

  onPlay(): void {
    this.playing.set(true);
  }

  onPause(): void {
    this.playing.set(false);
  }

  onMeta(): void {
    const element = this.element();
    if (!element) return;
    element.volume = this.volume();
    element.playbackRate = this.rate();
    if (Number.isFinite(element.duration) && element.duration > 0) this.duration.set(element.duration);
  }

  onTime(): void {
    const element = this.element();
    if (!element) return;
    this.currentTime.set(element.currentTime);
    if (Number.isFinite(element.duration) && element.duration > 0) this.duration.set(element.duration);
  }

  onEnded(): void {
    this.playing.set(false);
    if (this.hasPlaylist() && this.safeIndex() < this.media().length - 1) this.next();
  }

  seek(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    const element = this.element();
    if (element) element.currentTime = value;
    this.currentTime.set(value);
  }

  setVolume(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    const element = this.element();
    this.volume.set(value);
    if (element) {
      element.volume = value;
      element.muted = value === 0;
    }
    this.muted.set(value === 0);
  }

  toggleMute(): void {
    const element = this.element();
    const next = !this.muted();
    this.muted.set(next);
    if (element) element.muted = next;
  }

  cycleRate(): void {
    const index = this.rates.indexOf(this.rate());
    const next = this.rates[(index + 1) % this.rates.length];
    this.rate.set(next);
    const element = this.element();
    if (element) element.playbackRate = next;
  }

  select(index: number): void {
    if (index === this.safeIndex()) {
      this.togglePlay();
      return;
    }
    this.activeIndex.set(index);
    this.currentTime.set(0);
    this.duration.set(this.media()[index]?.durationSeconds ?? 0);
    this.playing.set(false);
  }

  next(): void {
    if (!this.hasPlaylist()) return;
    this.select((this.safeIndex() + 1) % this.media().length);
  }

  previous(): void {
    if (!this.hasPlaylist()) return;
    this.select((this.safeIndex() - 1 + this.media().length) % this.media().length);
  }

  formatTime(value: number | null | undefined): string {
    return formatSeconds(value);
  }

  progressPercent(): number {
    const total = this.effectiveDuration();
    return total > 0 ? Math.min(100, (this.currentTime() / total) * 100) : 0;
  }
}
