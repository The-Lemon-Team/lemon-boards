import { effect, WritableSignal } from '@angular/core';
import { BoardNoteView, BoardView, CreateNoteInput, CreateNoteMediaInput, NoteGeoLocation, NoteStyle, normalizeTags } from '@lemon/boards-sdk';
import { ChatSendEvent } from '@lemon/universe-ui';
import { BoardMacroKind } from '../boards/board-macro-dock.component';
import { ComposerPoint } from '../boards/quick-note-composer.component';
import { findSmartSlotForNewNote } from './board-columns.utils';
import { inferStyleFromMedia } from './clipboard-media.utils';
import { defaultEventAt } from './board-style.utils';
import { WorkspaceFilters } from './board-workspace.store';

export interface ComposerPrefill {
  style: NoteStyle;
  content: string;
  tags: string;
  todoText: string;
  eventAt: string | null;
  geo?: NoteGeoLocation | null;
}

export interface InspectModalPayload {
  noteIds: string[];
  title: string;
  subtitle: string;
  initialIndex: number;
}

export interface InspectedModalData {
  notes: BoardNoteView[];
  title: string;
  subtitle: string;
  initialIndex: number;
}

export const EMPTY_PREFILL: ComposerPrefill = {
  style: 'MESSAGE',
  content: '',
  tags: '',
  todoText: '',
  eventAt: null,
};

export const MACRO_PREFILL: Record<BoardMacroKind, ComposerPrefill> = {
  AUDIO: { style: 'AUDIO', content: 'Новый трек', tags: 'музыка', todoText: '', eventAt: null },
  PHOTO: { style: 'PHOTO', content: 'Новый кадр', tags: 'фото', todoText: '', eventAt: null },
  VIDEO: { style: 'VIDEO', content: 'Новый клип', tags: 'видео', todoText: '', eventAt: null },
  CALENDAR: { style: 'CALENDAR', content: 'Новое событие', tags: 'календарь', todoText: '', eventAt: defaultEventAt() },
  TODO: { style: 'TODO', content: 'Новый чек-лист', tags: 'задачи', todoText: '', eventAt: null },
  IDEA: { style: 'IDEA', content: 'Новая идея', tags: 'идея', todoText: '', eventAt: null },
};

export function prefillFromActiveFilters(
  base: ComposerPrefill,
  filters: WorkspaceFilters,
  keepStyle = false,
): ComposerPrefill {
  const tagList = [base.tags, filters.tag ?? ''].filter(Boolean).join(', ');
  return {
    ...base,
    style: keepStyle ? base.style : filters.style ?? base.style,
    tags: tagList,
  };
}

export function buildCenterComposerRequest(
  board: BoardView,
  visibleNotes: BoardNoteView[],
  filters: WorkspaceFilters,
  opts?: { dateKey?: string; time?: string; content?: string; tags?: string; style?: NoteStyle } | void,
): { prefill: ComposerPrefill; point: ComposerPoint; keepStyle: boolean } {
  const hasOpts = Boolean(opts && typeof opts === 'object');
  const raw =
    hasOpts && opts
      ? { ...EMPTY_PREFILL, style: opts.style ?? EMPTY_PREFILL.style, content: opts.content ?? '', tags: opts.tags ?? '' }
      : EMPTY_PREFILL;
  const keepStyle = Boolean(hasOpts && opts?.style);
  const prefill = prefillFromActiveFilters(raw, filters, keepStyle);
  const slot = findSmartSlotForNewNote(board.width, board.height, visibleNotes, prefill.style);
  return {
    prefill,
    keepStyle,
    point: {
      ...slot,
      clientX: Math.round(window.innerWidth / 2),
      clientY: Math.max(180, Math.round(window.innerHeight / 2) - 120),
      dateKey: hasOpts ? opts?.dateKey : undefined,
      time: hasOpts ? opts?.time : undefined,
    },
  };
}

export type BoardChatSendEvent = ChatSendEvent & {
  media?: CreateNoteMediaInput[];
  actorId?: string | null;
};

const INLINE_HASHTAG_RE = /(?:^|[\s(«"'[,;])#([\p{L}][\p{L}\p{N}_-]{0,31})/gu;
const HEX_COLOR_TAG_RE = /^(?:[0-9a-f]{6}|[0-9a-f]{8})$/i;

export function extractInlineHashtags(raw: string): string[] {
  if (!raw || !raw.includes('#')) return [];
  const matches: string[] = [];
  INLINE_HASHTAG_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INLINE_HASHTAG_RE.exec(raw)) !== null) {
    const candidate = m[1];
    if (!candidate || HEX_COLOR_TAG_RE.test(candidate)) continue;
    matches.push(candidate);
    if (matches.length >= 12) break;
  }
  return normalizeTags(matches);
}

export function extractTodoItemsFromText(raw: string): Array<{ title: string }> {
  return raw
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*+]\s+\[[ xX]\]|[-*+]|\d+[.)])\s+/, '').trim())
    .filter(Boolean)
    .slice(0, 30)
    .map((title) => ({ title }));
}

export function buildChatNoteInput(
  board: BoardView,
  visibleNotes: BoardNoteView[],
  filters: WorkspaceFilters,
  event: BoardChatSendEvent,
  replyToNoteId?: string,
): CreateNoteInput {
  const media = event.media ?? [];
  const style = inferStyleFromMedia(filters.style ?? 'MESSAGE', media);
  const slot = findSmartSlotForNewNote(board.width, board.height, visibleNotes, style);
  const todoItems = style === 'TODO' ? extractTodoItemsFromText(event.text) : [];
  const inlineTags = extractInlineHashtags(event.text);
  return {
    x: slot.x,
    y: slot.y,
    content: event.text,
    style,
    tags: normalizeTags([...event.tags, ...inlineTags, ...(filters.tag ? [filters.tag] : [])]),
    actorId: event.actorId ?? filters.actorId ?? undefined,
    isFavorite: filters.favoriteOnly || undefined,
    isPinned: filters.pinnedOnly || undefined,
    replyToNoteId,
    media: media.length ? media : undefined,
    todoItems: todoItems.length ? todoItems : undefined,
  };
}

export function dispatchWorkspaceShortcut(
  event: KeyboardEvent,
  modalOpen: boolean,
  handlers: {
    canUndo: boolean;
    canNewNote: boolean;
    undo: () => void;
    newNote: () => void;
  },
): void {
  const target = event.target as HTMLElement | null;
  if (modalOpen || (target && (target.closest('input, textarea, select') || target.isContentEditable))) return;
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'z') {
    if (handlers.canUndo) {
      event.preventDefault();
      handlers.undo();
    }
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === '/') {
    const searchEl = document.querySelector<HTMLInputElement>('.board-search-island__input');
    if (searchEl) {
      event.preventDefault();
      searchEl.focus();
      searchEl.select();
    }
    return;
  }
  if (event.key.toLowerCase() === 'n' && handlers.canNewNote) {
    event.preventDefault();
    handlers.newNote();
  }
}

export function observeElementHeight(
  resolveElement: () => HTMLElement | null | undefined,
  heightSignal: WritableSignal<number>,
): void {
  effect((onCleanup) => {
    const target = resolveElement();
    if (!target) return;
    let rafId = 0;
    const measure = () => {
      const next = Math.round(target.getBoundingClientRect().height);
      if (next > 0 && next !== heightSignal()) {
        heightSignal.set(next);
      }
    };
    const scheduleMeasure = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        measure();
      });
    };
    scheduleMeasure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(target);
    onCleanup(() => {
      if (rafId) cancelAnimationFrame(rafId);
      observer?.disconnect();
    });
  });
}
