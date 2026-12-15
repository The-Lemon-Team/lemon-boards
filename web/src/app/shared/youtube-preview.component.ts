import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { YouTubeVideoLink, youTubeEmbedUrl, youTubeThumbUrl } from '../core/youtube.utils';

@Component({
  selector: 'app-youtube-preview',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './youtube-preview.component.html',
})
export class YouTubePreviewComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly videos = input.required<YouTubeVideoLink[]>();
  readonly compact = input(false);
  readonly focusVideoId = input<string | null>(null);
  readonly focusCounter = input(0);

  readonly activeIndex = signal(0);
  readonly playingVideoId = signal<string | null>(null);

  readonly safeIndex = computed(() => {
    const list = this.videos();
    if (!list.length) return 0;
    return Math.max(0, Math.min(this.activeIndex(), list.length - 1));
  });

  readonly activeVideo = computed<YouTubeVideoLink | null>(
    () => this.videos()[this.safeIndex()] ?? null,
  );

  readonly isPlaying = computed(() => {
    const cur = this.activeVideo();
    return Boolean(cur && this.playingVideoId() === cur.videoId);
  });

  readonly embedUrl = computed<SafeResourceUrl | null>(() => {
    const cur = this.activeVideo();
    if (!cur || this.playingVideoId() !== cur.videoId) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      youTubeEmbedUrl(cur.videoId, cur.startSeconds),
    );
  });

  constructor() {
    effect(
      () => {
        const counter = this.focusCounter();
        const targetId = this.focusVideoId();
        if (!counter || !targetId) return;
        const idx = untracked(() => this.videos()).findIndex((v) => v.videoId === targetId);
        if (idx >= 0) {
          this.activeIndex.set(idx);
          this.playingVideoId.set(targetId);
        }
      },
      { allowSignalWrites: true },
    );
  }

  thumbUrl(video: YouTubeVideoLink): string {
    return youTubeThumbUrl(video.videoId, this.compact() ? 'mqdefault' : 'hqdefault');
  }

  select(index: number, autoPlay = false): void {
    const list = this.videos();
    if (!list.length) return;
    const clamped = Math.max(0, Math.min(index, list.length - 1));
    this.activeIndex.set(clamped);
    const chosen = list[clamped];
    if (autoPlay && chosen) {
      this.playingVideoId.set(chosen.videoId);
    } else if (chosen && this.playingVideoId() !== chosen.videoId) {
      this.playingVideoId.set(null);
    }
  }

  step(delta: number): void {
    const total = this.videos().length;
    if (total <= 1) return;
    this.select((this.safeIndex() + delta + total) % total, false);
  }

  playCurrent(): void {
    const cur = this.activeVideo();
    if (cur) this.playingVideoId.set(cur.videoId);
  }

  stopPlaying(): void {
    this.playingVideoId.set(null);
  }
}
