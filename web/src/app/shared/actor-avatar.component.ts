import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ActorAvatarComponent as UniverseActorAvatarComponent } from '@lemon/universe-ui';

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
  imports: [UniverseActorAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="relative inline-flex flex-none items-center justify-center overflow-hidden rounded-2xl bg-white/70 ring-2"
      [class]="ringClass()"
      [style.width.px]="size()"
      [style.height.px]="size()"
      [attr.title]="title() || null"
    >
      <lemon-actor-avatar
        class="block h-full w-full"
        [avatar]="resolvedAvatar()"
        [imageUrl]="resolvedImageUrl()"
        [displayName]="title()"
        containerClass="h-full w-full"
      />
    </span>
  `,
})
export class ActorAvatarComponent {
  readonly avatar = input<string | null>(null);
  readonly imageUrl = input<string | null>(null);
  readonly title = input<string>('');
  readonly accent = input<string>('violet');
  readonly size = input<number>(36);

  readonly ringClass = computed(() => ACCENT_RING[this.accent()] ?? ACCENT_RING['violet']);
  readonly resolvedImageUrl = computed(() => {
    const explicit = (this.imageUrl() || '').trim();
    if (explicit) return explicit;
    const av = (this.avatar() || '').trim();
    if (av.startsWith('/') || av.startsWith('http://') || av.startsWith('https://') || av.startsWith('data:')) {
      return av;
    }
    return null;
  });
  readonly resolvedAvatar = computed(() => {
    const av = (this.avatar() || '').trim();
    if (!av || av.startsWith('/') || av.startsWith('http://') || av.startsWith('https://') || av.startsWith('data:')) {
      return 'alexey';
    }
    return av;
  });
}
