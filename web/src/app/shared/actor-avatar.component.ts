import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { buildHeroAvatarSvgMarkup } from '@lemon/heroes-sdk';

const HERO_AVATAR_SVG_CACHE = new Map<string, string>();

const ACCENT_RING: Record<string, string> = {
  violet: 'ring-violet-300/70',
  rose: 'ring-rose-300/70',
  mint: 'ring-emerald-300/70',
  emerald: 'ring-emerald-300/70',
  cyan: 'ring-cyan-300/70',
  sky: 'ring-sky-300/70',
  amber: 'ring-amber-300/70',
  indigo: 'ring-indigo-300/70',
  peach: 'ring-orange-300/70',
  lemon: 'ring-yellow-300/70',
};

@Component({
  selector: 'app-actor-avatar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="relative inline-flex flex-none items-center justify-center overflow-hidden rounded-2xl bg-white/70 ring-2"
      [class]="ringClass()"
      [style.width.px]="size()"
      [style.height.px]="size()"
      [attr.title]="title() || null"
    >
      @if (activeImageUrl(); as src) {
        <img [src]="src" [alt]="title()" class="h-full w-full object-cover" loading="lazy" (error)="onImageError(src)" />
      } @else {
        <span class="flex h-full w-full items-center justify-center" [innerHTML]="svg()"></span>
      }
    </span>
  `,
})
export class ActorAvatarComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly failedSrcs = signal<ReadonlySet<string>>(new Set());

  readonly avatar = input<string | null>(null);
  readonly imageUrl = input<string | null>(null);
  readonly title = input<string>('');
  readonly accent = input<string>('violet');
  readonly size = input<number>(36);

  readonly ringClass = computed(() => ACCENT_RING[this.accent()] ?? ACCENT_RING['violet']);

  readonly activeImageUrl = computed(() => {
    const src = this.imageUrl()?.trim() || null;
    if (!src || this.failedSrcs().has(src)) return null;
    return src;
  });

  onImageError(src: string): void {
    this.failedSrcs.update((prev) => {
      if (prev.has(src)) return prev;
      const next = new Set(prev);
      next.add(src);
      return next;
    });
  }

  readonly svg = computed<SafeHtml>(() => {
    const key = (this.avatar() || 'alexey').replace(/^actor-/, '');
    let markup = HERO_AVATAR_SVG_CACHE.get(key);
    if (!markup) {
      markup = buildHeroAvatarSvgMarkup(key);
      HERO_AVATAR_SVG_CACHE.set(key, markup);
    }
    return this.sanitizer.bypassSecurityTrustHtml(markup);
  });
}
