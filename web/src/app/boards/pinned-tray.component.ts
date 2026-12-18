import { ChangeDetectionStrategy, Component, NgZone, OnDestroy, computed, effect, inject, input, output, signal } from '@angular/core';
import { BoardNoteView } from '@lemon/boards-sdk';
import { BoardDragDropService } from '../core/board-drag-drop.service';
import { NOTE_STYLE_META, accentTokens, relativeTime } from '../core/board-style.utils';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';

/**
 * Pinned messages as a visual stack (like the TimeLines cluster stack):
 * one active card, offset layers behind it and a ‹ n/N › pager.
 */
@Component({
  selector: 'app-pinned-tray',
  standalone: true,
  imports: [ActorAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pinned-tray.component.html',
})
export class PinnedTrayComponent implements OnDestroy {
  private readonly ngZone = inject(NgZone);
  private readonly dnd = inject(BoardDragDropService, { optional: true });
  private activeCleanup: (() => void) | null = null;

  readonly notes = input.required<BoardNoteView[]>();
  readonly canPin = input(true);
  /** 'favorites' highlights starred notes on Simple boards; 'pinned' shows physically pinned ones. */
  readonly mode = input<'favorites' | 'pinned'>('favorites');

  readonly focus = output<BoardNoteView>();
  readonly unpin = output<BoardNoteView>();
  readonly close = output<void>();

  readonly activeIndex = signal(0);

  readonly activeNote = computed(() => {
    const notes = this.notes();
    if (!notes.length) return null;
    return notes[Math.min(this.activeIndex(), notes.length - 1)] ?? notes[0];
  });

  constructor() {
    effect(
      () => {
        const total = this.notes().length;
        if (!total) this.activeIndex.set(0);
        else if (this.activeIndex() > total - 1) this.activeIndex.set(total - 1);
      },
      { allowSignalWrites: true },
    );
  }

  ngOnDestroy(): void {
    this.activeCleanup?.();
    this.activeCleanup = null;
  }

  onCardPointerDown(event: PointerEvent, note: BoardNoteView): void {
    if (event.button !== 0 || !this.dnd) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, [data-no-drag]')) return;
    this.activeCleanup?.();
    this.activeCleanup = this.dnd.runGhostPointerDrag({
      startEvent: event,
      note,
      sourceType: 'tray',
      ghostHint: 'Перетащите на доску или в корзину',
      ngZone: this.ngZone,
      onClick: () => {
        this.activeCleanup = null;
        this.focus.emit(note);
      },
      onDropFallback: () => {
        this.activeCleanup = null;
      },
    });
  }

  prev(): void {
    const total = this.notes().length;
    if (total < 2) return;
    this.activeIndex.update((index) => (index - 1 + total) % total);
  }

  next(): void {
    const total = this.notes().length;
    if (total < 2) return;
    this.activeIndex.update((index) => (index + 1) % total);
  }

  focusActive(): void {
    const note = this.activeNote();
    if (note) this.focus.emit(note);
  }

  styleIcon(note: BoardNoteView): string {
    return NOTE_STYLE_META[note.style].icon;
  }

  styleLabel(note: BoardNoteView): string {
    return NOTE_STYLE_META[note.style].label;
  }

  accent(note: BoardNoteView): string {
    return accentTokens(note.accentColor).dot;
  }

  when(note: BoardNoteView): string {
    return relativeTime(note.pinnedAt || note.updatedAt);
  }

  meta(note: BoardNoteView): string {
    const time = this.when(note);
    return note.workstationUser ? `${time} · ${note.workstationUser}` : time;
  }

  snippet(content: string): string {
    const plain = (content || '')
      .replace(/[*_`#>]/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    return plain.length > 110 ? `${plain.slice(0, 110)}…` : plain || 'Без текста';
  }
}
