import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  BOARD_COMMENT_EMOTION_PRESETS,
  BOARD_REACTION_PRESETS,
  BoardActor,
  BoardCommentReactionsSummaryView,
  BoardNoteCommentView,
  BoardNoteView,
  DEFAULT_REACTION_EMOJI,
  UpdateNoteCommentInput,
  normalizeEmotionEmoji,
  normalizeReactionEmoji,
} from '@lemon/boards-sdk';
import { CloudThemedSelectComponent } from '@lemon/universe-ui';
import { toActorSelectOptions } from '../core/board-style.utils';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';

interface CommentThreadItem {
  comment: BoardNoteCommentView;
  root: BoardNoteCommentView;
  isRoot: boolean;
}

interface CommentThread {
  root: BoardNoteCommentView;
  items: CommentThreadItem[];
}

@Component({
  selector: 'app-note-comments-modal',
  standalone: true,
  imports: [FormsModule, ModalOverlayDirective, CloudThemedSelectComponent, ActorAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './note-comments-modal.component.html',
})
export class NoteCommentsModalComponent {
  readonly note = input.required<BoardNoteView>();
  readonly comments = input<BoardNoteCommentView[]>([]);
  readonly emotionsSummary = input<Array<{ emoji: string; count: number }>>([]);
  readonly emotionFilter = input<string | null>(null);
  readonly replyTo = input<BoardNoteCommentView | null>(null);
  readonly loading = input(false);
  readonly busy = input(false);
  readonly canPost = input(false);
  readonly actors = input<BoardActor[]>([]);
  readonly activeActorId = input<string>('actor-alexey');
  readonly reactionHistoryCommentId = input<string | null>(null);
  readonly reactionHistory = input<BoardCommentReactionsSummaryView | null>(null);
  readonly reactionHistoryLoading = input(false);

  readonly addComment = output<{ content: string; emotionEmoji: string | null; parentCommentId: string | null }>();
  readonly updateComment = output<{ commentId: string; patch: UpdateNoteCommentInput }>();
  readonly deleteComment = output<string>();
  readonly addReaction = output<{ commentId: string; emoji: string; actorId: string }>();
  readonly removeReaction = output<{ commentId: string; reactionId: string }>();
  readonly openReactionHistory = output<string>();
  readonly actorChange = output<string>();
  readonly emotionFilterChange = output<string | null>();
  readonly replyToChange = output<BoardNoteCommentView | null>();
  readonly closed = output<void>();

  readonly emotionPresets = BOARD_COMMENT_EMOTION_PRESETS;
  readonly reactionPresets = BOARD_REACTION_PRESETS;

  readonly draftText = signal('');
  readonly draftEmotion = signal<string | null>(null);
  readonly customEmotion = signal('');

  readonly editingId = signal<string | null>(null);
  readonly editDraftText = signal('');
  readonly editDraftEmotion = signal<string | null>(null);
  readonly reactPickerForId = signal<string | null>(null);
  readonly reactDraftEmoji = signal<string>(DEFAULT_REACTION_EMOJI);
  readonly reactDraftActorId = signal<string | null>(null);
  readonly historyFilterEmoji = signal<string | null>(null);
  readonly historyFilterActorId = signal<string | null>(null);

  readonly actorOptions = computed(() => toActorSelectOptions(this.actors()));

  readonly notePreview = computed(() => {
    const raw = (this.note().title || this.note().content || '').replace(/\s+/g, ' ').trim();
    return raw.length > 90 ? `${raw.slice(0, 89)}…` : raw || 'Заметка без текста';
  });

  readonly threads = computed<CommentThread[]>(() => {
    const filter = this.emotionFilter();
    const all = this.comments();
    const byId = new Map(all.map((c) => [c.id, c]));
    const repliesMap = new Map<string, BoardNoteCommentView[]>();
    const roots: BoardNoteCommentView[] = [];

    for (const c of all) {
      if (c.parentCommentId && byId.has(c.parentCommentId)) {
        const list = repliesMap.get(c.parentCommentId) ?? [];
        list.push(c);
        repliesMap.set(c.parentCommentId, list);
      } else {
        roots.push(c);
      }
    }

    const result: CommentThread[] = [];
    for (const root of roots) {
      const replies = repliesMap.get(root.id) ?? [];
      if (!filter) {
        result.push({
          root,
          items: [
            { comment: root, root, isRoot: true },
            ...replies.map((comment) => ({ comment, root, isRoot: false })),
          ],
        });
      } else {
        const rootMatches = root.emotionEmoji === filter;
        const matchingReplies = replies.filter((r) => r.emotionEmoji === filter);
        if (rootMatches || matchingReplies.length > 0) {
          const shownReplies = rootMatches ? replies : matchingReplies;
          result.push({
            root,
            items: [
              ...(rootMatches ? [{ comment: root, root, isRoot: true }] : []),
              ...shownReplies.map((comment) => ({ comment, root, isRoot: false })),
            ],
          });
        }
      }
    }
    return result;
  });

  formatTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  pickDraftEmotion(emoji: string): void {
    this.draftEmotion.update((cur) => (cur === emoji ? null : emoji));
  }

  applyCustomEmotion(): void {
    const normalized = normalizeEmotionEmoji(this.customEmotion());
    if (normalized) {
      this.draftEmotion.set(normalized);
      this.customEmotion.set('');
    }
  }

  submitDraft(): void {
    const text = this.draftText().trim();
    if (!text || this.busy()) return;
    this.addComment.emit({
      content: text,
      emotionEmoji: this.draftEmotion(),
      parentCommentId: this.replyTo()?.id ?? null,
    });
    this.draftText.set('');
    this.draftEmotion.set(null);
  }

  onDraftKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      this.submitDraft();
    }
  }

  startEdit(comment: BoardNoteCommentView): void {
    this.editingId.set(comment.id);
    this.editDraftText.set(comment.content);
    this.editDraftEmotion.set(comment.emotionEmoji);
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.editDraftText.set('');
    this.editDraftEmotion.set(null);
  }

  saveEdit(commentId: string): void {
    const text = this.editDraftText().trim();
    if (!text || this.busy()) return;
    this.updateComment.emit({
      commentId,
      patch: { content: text, emotionEmoji: this.editDraftEmotion() },
    });
    this.cancelEdit();
  }

  toggleReactPicker(commentId: string, initialEmoji?: string): void {
    if (this.reactPickerForId() === commentId && (!initialEmoji || this.reactDraftEmoji() === initialEmoji)) {
      this.reactPickerForId.set(null);
      return;
    }
    this.reactDraftEmoji.set(normalizeReactionEmoji(initialEmoji));
    if (!this.reactDraftActorId()) {
      this.reactDraftActorId.set(this.activeActorId());
    }
    this.reactPickerForId.set(commentId);
  }

  effectiveReactActorId(): string {
    return this.reactDraftActorId() || this.activeActorId();
  }

  setCustomReactEmoji(raw: string): void {
    const cleaned = raw.trim().slice(0, 16);
    if (cleaned) {
      this.reactDraftEmoji.set(normalizeReactionEmoji(cleaned));
    }
  }

  submitCommentReaction(commentId: string): void {
    if (!this.canPost() || this.busy()) return;
    this.addReaction.emit({
      commentId,
      emoji: normalizeReactionEmoji(this.reactDraftEmoji()),
      actorId: this.effectiveReactActorId(),
    });
  }

  onToggleReactionHistory(commentId: string): void {
    this.historyFilterEmoji.set(null);
    this.historyFilterActorId.set(null);
    this.openReactionHistory.emit(commentId);
  }

  filteredReactionHistoryItems() {
    let items = this.reactionHistory()?.items ?? [];
    const eFilter = this.historyFilterEmoji();
    const aFilter = this.historyFilterActorId();
    if (eFilter) items = items.filter((i) => i.reactionEmoji === eFilter);
    if (aFilter) items = items.filter((i) => i.actorId === aFilter);
    return items;
  }
}
