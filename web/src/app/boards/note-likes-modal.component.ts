import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import {
  BOARD_REACTION_PRESETS,
  BoardActor,
  BoardNoteLikeEventView,
  BoardNoteLikesSummaryView,
  BoardNoteView,
  DEFAULT_REACTION_EMOJI,
  normalizeReactionEmoji,
} from '@lemon/boards-sdk';
import { CloudThemedSelectComponent } from '@lemon/universe-ui';
import { LIKE_CADENCE_META, formatLikeTimeHm, likeSpanDays } from '../core/board-likes.utils';
import { toActorSelectOptions } from '../core/board-style.utils';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';

@Component({
  selector: 'app-note-likes-modal',
  standalone: true,
  imports: [ModalOverlayDirective, ActorAvatarComponent, CloudThemedSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './note-likes-modal.component.html',
})
export class NoteLikesModalComponent {
  readonly note = input.required<BoardNoteView>();
  readonly summary = input<BoardNoteLikesSummaryView | null>(null);
  readonly loading = input(false);
  readonly busy = input(false);
  readonly canPost = input(true);
  readonly actors = input<BoardActor[]>([]);
  readonly activeActorId = input<string>('actor-alexey');

  readonly addLike = output<{ actorId: string; reactionEmoji: string; noteText: string | null }>();
  readonly removeLike = output<string>();
  readonly actorChange = output<string>();
  readonly closed = output<void>();

  readonly draftEmoji = signal<string>(DEFAULT_REACTION_EMOJI);
  readonly draftComment = signal('');
  readonly filterActorId = signal<string | null>(null);
  readonly filterReactionEmoji = signal<string | null>(null);
  readonly cadenceMeta = LIKE_CADENCE_META;
  readonly reactionPresets = BOARD_REACTION_PRESETS;
  readonly actorOptions = computed(() => toActorSelectOptions(this.actors()));
  private lastNoteId = '';

  readonly notePreview = computed(() => {
    const n = this.note();
    return (n.title || n.content || 'Заметка').trim().slice(0, 96);
  });

  readonly activeCadence = computed(() => {
    const cadence = this.summary()?.cadence ?? this.note().likeCadence ?? 'none';
    return LIKE_CADENCE_META[cadence] ?? LIKE_CADENCE_META.none;
  });

  readonly totalLikes = computed(() => this.summary()?.likesCount ?? this.note().likesCount);
  readonly likedDays = computed(() => this.summary()?.likedDaysCount ?? this.note().likedDaysCount);
  readonly spanDays = computed(() => this.summary()?.spanDays ?? likeSpanDays(this.note()));
  readonly byActor = computed(() => this.summary()?.byActor ?? []);
  readonly byDay = computed(() => this.summary()?.byDay ?? []);
  readonly byReaction = computed(() => {
    const fromSummary = this.summary()?.byReaction;
    if (fromSummary?.length) return fromSummary;
    return (this.note().reactionsSummary ?? []).map((r) => ({ emoji: r.emoji, count: r.count }));
  });

  readonly filteredItems = computed<BoardNoteLikeEventView[]>(() => {
    let items = this.summary()?.items ?? [];
    const actorFilter = this.filterActorId();
    const emojiFilter = this.filterReactionEmoji();
    if (actorFilter) items = items.filter((i) => i.actorId === actorFilter);
    if (emojiFilter) items = items.filter((i) => normalizeReactionEmoji(i.reactionEmoji) === emojiFilter);
    return items;
  });

  constructor() {
    effect(() => {
      const id = this.note().id;
      if (id !== this.lastNoteId) {
        this.lastNoteId = id;
        this.filterActorId.set(null);
        this.filterReactionEmoji.set(null);
        this.draftEmoji.set(DEFAULT_REACTION_EMOJI);
        this.draftComment.set('');
      }
    }, { allowSignalWrites: true });

    effect(() => {
      const summary = this.summary();
      if (!summary) return;
      const emojiFilter = this.filterReactionEmoji();
      if (emojiFilter && !(summary.byReaction ?? []).some((r) => r.emoji === emojiFilter && r.count > 0)) {
        this.filterReactionEmoji.set(null);
      }
      const actorFilter = this.filterActorId();
      if (actorFilter && !summary.byActor.some((a) => a.actorId === actorFilter && a.totalLikes > 0)) {
        this.filterActorId.set(null);
      }
    }, { allowSignalWrites: true });
  }

  submitLike(): void {
    if (!this.canPost() || this.busy()) return;
    const text = this.draftComment().trim() || null;
    this.addLike.emit({
      actorId: this.activeActorId(),
      reactionEmoji: normalizeReactionEmoji(this.draftEmoji()),
      noteText: text,
    });
    this.draftComment.set('');
  }

  setCustomDraftEmoji(raw: string): void {
    const cleaned = raw.trim().slice(0, 16);
    if (cleaned) this.draftEmoji.set(normalizeReactionEmoji(cleaned));
  }

  toggleActorFilter(actorId: string): void {
    this.filterActorId.update((curr) => (curr === actorId ? null : actorId));
  }

  toggleReactionFilter(emoji: string): void {
    this.filterReactionEmoji.update((curr) => (curr === emoji ? null : emoji));
  }

  formatTime(iso: string): string {
    return formatLikeTimeHm(iso);
  }
}
