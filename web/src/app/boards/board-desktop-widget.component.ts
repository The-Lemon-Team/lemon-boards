import { ChangeDetectionStrategy, Component, NgZone, OnDestroy, computed, inject, input, output, signal } from '@angular/core';
import {
  BoardAttachmentItem,
  BoardCrossRefView,
  BoardDesktopWidget,
  BoardFilterPreset,
  BoardFilterPresetCriteria,
  BoardNoteMedia,
  BoardNoteView,
  NoteStyle,
  SimpleBoardTab,
  UpdateBoardAttachmentInput,
  clamp,
} from '@lemon/boards-sdk';
import { BoardDragDropService } from '../core/board-drag-drop.service';
import { perfCount, perfMeasure } from '../core/board-perf-monitor.service';
import { filterNotesByCriteria } from '../core/board-workspace.store';
import { HorizontalDayTimeSnapshot, createDefaultDayTimeSnapshot } from '../core/horizontal-daytime.service';
import { BoardAttachmentUploadEvent, BoardFilesWidgetComponent } from './board-files-widget.component';
import { QuestDesktopPanelComponent } from '../quests/quest-desktop-panel.component';
import { BoardNoteCardComponent } from './board-note-card.component';
import { TimelineInspectRequest } from './board-horizontal-timeline.component';

interface GalleryMediaEntry {
  media: BoardNoteMedia;
  note: BoardNoteView;
}

export interface StackNoteDropOutEvent {
  note: BoardNoteView;
  widgetId: string;
  clientX: number;
  clientY: number;
}

export interface StackFolderOpenRequest {
  widgetId: string;
  title: string;
  subtitle: string;
  presetId?: string | null;
  source?: 'desktop' | 'simple-board';
  simpleBoardId?: string;
}

export interface StackCreateNoteRequest {
  widgetId: string;
  widgetKind: BoardDesktopWidget['kind'];
  widgetTitle: string;
  tags: string[];
  style?: NoteStyle | null;
  actorId?: string | null;
  collectionId?: string | null;
  source?: 'desktop' | 'simple-board';
  simpleBoardId?: string;
}

function parseStackFilterExpression(raw: string): { tags: string[]; excludeTags: string[] } {
  const tags: string[] = [];
  const excludeTags: string[] = [];
  const seenPos = new Set<string>();
  const seenNeg = new Set<string>();
  for (const part of raw.split(/[\s,;]+/)) {
    const token = part.trim();
    if (!token) continue;
    if (token.startsWith('-') || token.startsWith('!')) {
      const clean = token.slice(1).replace(/^#+/, '').trim();
      if (clean && !seenNeg.has(clean.toLowerCase())) {
        seenNeg.add(clean.toLowerCase());
        excludeTags.push(clean);
      }
    } else {
      const clean = token.replace(/^#+/, '').trim();
      if (clean && !seenPos.has(clean.toLowerCase())) {
        seenPos.add(clean.toLowerCase());
        tags.push(clean);
      }
    }
  }
  return { tags: tags.slice(0, 8), excludeTags: excludeTags.slice(0, 8) };
}

function formatStackFilterExpression(criteria?: BoardFilterPresetCriteria | null): string {
  if (!criteria) return '';
  const pos = Array.from(new Set([...(criteria.tags ?? []), ...(criteria.tag ? [criteria.tag] : [])]));
  const neg = criteria.excludeTags ?? [];
  return [...pos.map((t) => `#${t}`), ...neg.map((t) => `-#${t}`)].join(' ');
}

const NO_STACK_DRAG_SELECTOR = 'button, a, input, textarea, select, video, audio, [data-no-drag]';

@Component({
  selector: 'app-board-desktop-widget',
  standalone: true,
  imports: [BoardNoteCardComponent, BoardFilesWidgetComponent, QuestDesktopPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-desktop-widget.component.html',
})
export class BoardDesktopWidgetComponent implements OnDestroy {
  private readonly ngZone = inject(NgZone);
  readonly dnd = inject(BoardDragDropService, { optional: true });
  private activeCleanup: (() => void) | null = null;

  readonly widget = input.required<BoardDesktopWidget>();
  readonly notes = input.required<BoardNoteView[]>();
  readonly boardSlug = input<string | null>(null);
  readonly boardAttachments = input<BoardAttachmentItem[]>([]);
  readonly busy = input(false);
  readonly presets = input<BoardFilterPreset[]>([]);
  readonly pinnedNoteIds = input<string[]>([]);
  readonly manualStackedNoteIds = input<string[]>([]);
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly liveNewNoteIds = input<string[]>([]);
  readonly hideNotes = input(false);
  readonly dayTime = input<HorizontalDayTimeSnapshot | null>(null);
  readonly weatherLocation = input<string | null>(null);
  readonly canManage = input(false);
  readonly canPost = input(true);
  readonly canPin = input(true);
  readonly canUndoDelete = input(false);
  readonly dropHighlight = input(false);

  readonly removeWidget = output<string>();
  readonly undoDelete = output<void>();
  readonly updateWidget = output<Partial<BoardDesktopWidget> & { id: string }>();
  readonly toggleNoteOnDesktop = output<BoardNoteView>();
  readonly unfoldAllNotes = output<BoardNoteView[]>();
  readonly placeNoteAtClientPoint = output<StackNoteDropOutEvent>();
  readonly openFolderModal = output<StackFolderOpenRequest>();
  readonly createNoteInStack = output<StackCreateNoteRequest>();
  readonly openModal = output<TimelineInspectRequest>();
  readonly acknowledgeNotes = output<string[]>();
  readonly edit = output<BoardNoteView>();
  readonly removeNote = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
  readonly favorite = output<BoardNoteView>();
  readonly reply = output<BoardNoteView>();
  readonly tagClick = output<string>();
  readonly crossRefClick = output<BoardCrossRefView>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();
  readonly uploadBoardFiles = output<BoardAttachmentUploadEvent>();
  readonly updateBoardAttachment = output<{ id: string; patch: UpdateBoardAttachmentInput }>();
  readonly removeBoardAttachment = output<string>();

  readonly activeIndex = signal(0);
  readonly galleryPage = signal(0);
  readonly thumbFailedIds = signal<Record<string, boolean>>({});
  readonly resizeWidth = signal<number | null>(null);
  readonly resizeHeight = signal<number | null>(null);
  readonly editingTitle = signal(false);
  readonly draftTitle = signal('');

  readonly effectiveWidth = computed(() => this.resizeWidth() ?? this.widget().width);
  readonly effectiveHeight = computed(() => this.resizeHeight() ?? this.widget().height ?? null);

  readonly activePreset = computed(() => {
    const presetId = this.widget().presetId;
    if (!presetId) return null;
    return this.presets().find((p) => p.id === presetId) ?? null;
  });

  readonly isStackKind = computed(() => {
    const k = this.widget().kind;
    return (
      k === 'ALL_NOTES_STACK' ||
      k === 'COLLECTION_STACK' ||
      k === 'FILTER_STACK' ||
      k === 'MANUAL_STACK' ||
      k === 'TOP_LIKED_STACK'
    );
  });

  readonly collectionTab = computed<SimpleBoardTab | null>(() => {
    const w = this.widget();
    if (w.kind !== 'COLLECTION_STACK') return null;
    const tabs = this.simpleBoards();
    if (!tabs.length) return null;
    return (w.collectionId ? tabs.find((t) => t.id === w.collectionId) : null) ?? tabs[0] ?? null;
  });

  readonly activeFilterCriteria = computed<BoardFilterPresetCriteria | null>(() => {
    const w = this.widget();
    if (w.kind !== 'FILTER_STACK') return null;
    return this.activePreset()?.criteria ?? w.criteria ?? null;
  });

  readonly hasActiveFilter = computed(() => {
    const c = this.activeFilterCriteria();
    if (!c) return false;
    return Boolean(
      c.tag ||
        (c.tags && c.tags.length) ||
        (c.excludeTags && c.excludeTags.length) ||
        c.actorId ||
        c.style ||
        c.pinnedOnly ||
        c.favoriteOnly ||
        c.search,
    );
  });

  /** Active filter stacks are read-only live feeds: cards cannot be dragged out onto the canvas. */
  readonly isReadOnlyStack = computed(() => this.widget().kind === 'FILTER_STACK');

  /** General, manual, and collection stacks accept dropping cards from the canvas. */
  readonly acceptsNoteDrop = computed(() => {
    const k = this.widget().kind;
    return k === 'ALL_NOTES_STACK' || k === 'MANUAL_STACK' || k === 'COLLECTION_STACK';
  });

  /** True when cards are pulled one-by-one from this stack onto the desk/canvas. */
  readonly isPullOutDeck = computed(() => this.isStackKind() && this.hideNotes() && !this.isReadOnlyStack());

  readonly canPullOut = computed(() => (this.canManage() || this.canPin()) && !this.isReadOnlyStack());

  readonly pinnedSet = computed(() => new Set(this.pinnedNoteIds()));

  readonly filterExpressionText = computed(() => formatStackFilterExpression(this.widget().criteria));

  /** Full list of notes belonging to this widget (including cards currently placed on the canvas). */
  readonly allStackNotes = computed(() =>
    perfMeasure('widget.allStackNotes', () => {
      const w = this.widget();
      const needsNotes =
        w.kind === 'ALL_NOTES_STACK' ||
        w.kind === 'COLLECTION_STACK' ||
        w.kind === 'MANUAL_STACK' ||
        w.kind === 'TOP_LIKED_STACK' ||
        w.kind === 'FILTER_STACK' ||
        w.kind === 'MEDIA_GALLERY' ||
        w.kind === 'WEATHER_SATELLITE';
      if (!needsNotes) {
        return [];
      }
      const base = this.notes().filter((n) => !n.hiddenAt);
      if (w.kind === 'COLLECTION_STACK') {
        const tab = this.collectionTab();
        const ids = tab?.pinnedNoteIds ?? [];
        if (!ids.length) return [];
        const byId = new Map(base.map((n) => [n.id, n]));
        return ids.map((id) => byId.get(id)).filter((n): n is BoardNoteView => Boolean(n));
      }
      if (w.kind === 'MANUAL_STACK') {
        const ids = w.noteIds ?? [];
        if (!ids.length) return [];
        const byId = new Map(base.map((n) => [n.id, n]));
        return ids.map((id) => byId.get(id)).filter((n): n is BoardNoteView => Boolean(n));
      }
      if (w.kind === 'TOP_LIKED_STACK') {
        let liked = base.filter((n) => n.likesCount > 0);
        const criteria = w.criteria;
        if (criteria?.likeCadence && criteria.likeCadence !== 'none') {
          liked = liked.filter((n) => n.likeCadence === criteria.likeCadence);
        }
        if (criteria?.likedByActorId) {
          const target = criteria.likedByActorId;
          liked = liked.filter((n) => n.likeActorsPreview.some((p) => p.actorId === target));
        }
        if (criteria?.reactionEmoji) {
          const targetEmoji = criteria.reactionEmoji;
          liked = liked.filter((n) => n.reactionsSummary.some((r) => r.emoji === targetEmoji));
        }
        return [...liked].sort(
          (a, b) =>
            b.likesCount - a.likesCount ||
            b.likedDaysCount - a.likedDaysCount ||
            (b.lastLikedAt || '').localeCompare(a.lastLikedAt || ''),
        );
      }
      const ordered = [...base].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      if (w.kind === 'ALL_NOTES_STACK') {
        if (w.hideStacked) {
          const stacked = new Set(this.manualStackedNoteIds());
          if (stacked.size > 0) {
            return ordered.filter((n) => !stacked.has(n.id));
          }
        }
        return ordered;
      }
      if (w.kind === 'FILTER_STACK') {
        const criteria = this.activeFilterCriteria();
        return criteria ? filterNotesByCriteria(ordered, criteria) : ordered;
      }
      return ordered;
    }),
  );

  /** Cards currently remaining in the physical deck (cards already placed on the desk are excluded). */
  readonly stackNotes = computed(() => {
    const all = this.allStackNotes();
    if (!this.isPullOutDeck()) return all;
    const pinned = this.pinnedSet();
    if (!pinned.size) return all;
    return all.filter((n) => !pinned.has(n.id));
  });

  readonly onDeskCount = computed(() => {
    if (!this.isPullOutDeck()) return 0;
    const pinned = this.pinnedSet();
    if (!pinned.size) return 0;
    let count = 0;
    for (const n of this.allStackNotes()) {
      if (pinned.has(n.id)) count += 1;
    }
    return count;
  });

  readonly freshCount = computed(() => {
    if (!this.isStackKind()) return 0;
    const newIds = this.liveNewNoteIds();
    if (!newIds.length) return 0;
    const set = new Set(newIds);
    return this.allStackNotes().filter((n) => set.has(n.id)).length;
  });

  readonly clampedIndex = computed(() => {
    const total = this.stackNotes().length;
    if (!total) return 0;
    return Math.max(0, Math.min(this.activeIndex(), total - 1));
  });

  readonly activeNote = computed<BoardNoteView | null>(() => {
    const list = this.stackNotes();
    return list[this.clampedIndex()] ?? null;
  });

  readonly galleryEntries = computed<GalleryMediaEntry[]>(() => {
    const out: GalleryMediaEntry[] = [];
    for (const note of this.allStackNotes()) {
      for (const media of note.media) {
        out.push({ media, note });
      }
    }
    return out;
  });

  readonly galleryTotalPages = computed(() => Math.max(1, Math.ceil(this.galleryEntries().length / 6)));

  readonly visibleGalleryEntries = computed(() => {
    const page = Math.min(this.galleryPage(), this.galleryTotalPages() - 1);
    const start = page * 6;
    return this.galleryEntries().slice(start, start + 6);
  });

  readonly dayTimeSnapshot = computed(() => this.dayTime() ?? createDefaultDayTimeSnapshot());

  readonly latestAtmosphere = computed(() => {
    for (const note of this.allStackNotes()) {
      if (note.weather || note.worldMoment) {
        return {
          weather: note.weather ?? null,
          worldMoment: note.worldMoment ?? null,
          actorName: note.actorName,
        };
      }
    }
    return null;
  });

  ngOnDestroy(): void {
    this.activeCleanup?.();
    this.activeCleanup = null;
  }

  mediaThumbSrc(item: BoardNoteMedia): string {
    return item.thumbnailUrl && !this.thumbFailedIds()[item.id] ? item.thumbnailUrl : item.url;
  }

  onMediaThumbError(item: BoardNoteMedia): void {
    if (item.thumbnailUrl && !this.thumbFailedIds()[item.id]) {
      this.thumbFailedIds.update((map) => ({ ...map, [item.id]: true }));
    }
  }

  stepStack(delta: number): void {
    const list = this.stackNotes();
    if (list.length <= 1) return;
    this.activeIndex.set((this.clampedIndex() + delta + list.length) % list.length);
    if (this.freshCount() > 0) {
      this.acknowledgeNotes.emit(list.map((n) => n.id));
    }
  }

  stepGallery(delta: number): void {
    const total = this.galleryTotalPages();
    if (total <= 1) return;
    this.galleryPage.update((p) => (p + delta + total) % total);
  }

  inspectStack(): void {
    const list = this.stackNotes();
    if (this.freshCount() > 0) {
      this.acknowledgeNotes.emit(list.map((n) => n.id));
    }
    this.openFolderModal.emit({
      widgetId: this.widget().id,
      title: this.widget().title,
      subtitle: this.activePreset()?.name || 'Папка рабочего стола — вынос и управление карточками',
      presetId: this.widget().presetId ?? null,
    });
  }

  inspectMediaNote(note: BoardNoteView): void {
    this.openModal.emit({
      notes: [note],
      initialIndex: 0,
      title: note.title || note.actorName,
      subtitle: note.dateKey || '',
    });
  }

  onPresetSelect(event: Event): void {
    const presetId = (event.target as HTMLSelectElement).value || null;
    const preset = this.presets().find((p) => p.id === presetId);
    this.activeIndex.set(0);
    this.updateWidget.emit({
      id: this.widget().id,
      presetId,
      title: preset ? `${preset.icon} ${preset.name}` : 'Стек по фильтру',
    });
  }

  onCollectionSelect(event: Event): void {
    const collectionId = (event.target as HTMLSelectElement).value || null;
    const tab = this.simpleBoards().find((t) => t.id === collectionId) ?? null;
    this.activeIndex.set(0);
    this.updateWidget.emit({
      id: this.widget().id,
      collectionId,
      title: tab ? `${tab.icon} ${tab.title}` : 'Стопка коллекции',
    });
  }

  onTagFilterInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value.trim();
    const { tags, excludeTags } = parseStackFilterExpression(raw);
    this.activeIndex.set(0);
    const hasCriteria = tags.length > 0 || excludeTags.length > 0;
    const nextTitle = tags.length
      ? tags.map((t) => `#${t}`).join(' ')
      : excludeTags.length
        ? `Без ${excludeTags.map((t) => `#${t}`).join(' ')}`
        : 'Стек по фильтру';
    this.updateWidget.emit({
      id: this.widget().id,
      presetId: null,
      criteria: hasCriteria
        ? {
            tag: tags[0] ?? null,
            tags,
            excludeTags,
          }
        : null,
      title: nextTitle,
    });
  }

  emitCreateNoteInStack(): void {
    const w = this.widget();
    const c = this.activeFilterCriteria();
    const tags = c
      ? Array.from(new Set([...(c.tags ?? []), ...(c.tag ? [c.tag] : [])]))
      : [];
    this.createNoteInStack.emit({
      widgetId: w.id,
      widgetKind: w.kind,
      widgetTitle: w.title,
      tags,
      style: c?.style ?? null,
      actorId: c?.actorId ?? null,
      collectionId: w.kind === 'COLLECTION_STACK' ? (this.collectionTab()?.id ?? w.collectionId ?? null) : null,
    });
  }

  toggleHideStacked(): void {
    const w = this.widget();
    this.activeIndex.set(0);
    this.updateWidget.emit({ id: w.id, hideStacked: !w.hideStacked });
  }

  startRenameTitle(): void {
    if (!this.canManage()) return;
    this.draftTitle.set(this.widget().title);
    this.editingTitle.set(true);
  }

  commitRenameTitle(): void {
    const clean = this.draftTitle().trim().slice(0, 64);
    this.editingTitle.set(false);
    if (clean && clean !== this.widget().title) {
      this.updateWidget.emit({ id: this.widget().id, title: clean });
    }
  }

  onResizePointerDown(event: PointerEvent): void {
    if (event.button !== 0 || !this.canManage()) return;
    event.preventDefault();
    event.stopPropagation();
    this.activeCleanup?.();

    const startX = event.clientX;
    const startY = event.clientY;
    const baseWidth = this.effectiveWidth();
    const cardEl = (event.currentTarget as HTMLElement).closest('.dwidget') as HTMLElement | null;
    const resizeScale = cardEl ? (cardEl.getBoundingClientRect().width / Math.max(1, baseWidth) || 1) : 1;
    const baseHeight = this.effectiveHeight() ?? (cardEl ? Math.round(cardEl.getBoundingClientRect().height / resizeScale) : 300);
    const pointerId = event.pointerId;
    let nextW = baseWidth;
    let nextH = baseHeight;
    let rafId = 0;

    this.ngZone.runOutsideAngular(() => {
      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        nextW = Math.round(clamp(baseWidth + (moveEvent.clientX - startX) / resizeScale, 240, 640));
        nextH = Math.round(clamp(baseHeight + (moveEvent.clientY - startY) / resizeScale, 180, 680));
        if (!rafId) {
          rafId = requestAnimationFrame(() => {
            rafId = 0;
            if (cardEl) {
              cardEl.style.width = `${nextW}px`;
              cardEl.style.height = `${nextH}px`;
            } else {
              perfCount('widget.resizeRafZone');
              this.ngZone.run(() => {
                this.resizeWidth.set(nextW);
                this.resizeHeight.set(nextH);
              });
            }
          });
        }
      };

      const cleanup = () => {
        if (rafId) cancelAnimationFrame(rafId);
        if (cardEl) {
          cardEl.style.width = '';
          cardEl.style.height = '';
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        this.activeCleanup = null;
      };

      const onUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        cleanup();
        const finalW = this.resizeWidth() ?? nextW;
        const finalH = this.resizeHeight() ?? nextH;
        this.ngZone.run(() => {
          this.resizeWidth.set(null);
          this.resizeHeight.set(null);
          if (finalW !== this.widget().width || finalH !== (this.widget().height ?? null)) {
            this.updateWidget.emit({ id: this.widget().id, width: finalW, height: finalH });
          }
        });
      };

      const onCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return;
        cleanup();
        this.ngZone.run(() => {
          this.resizeWidth.set(null);
          this.resizeHeight.set(null);
        });
      };

      this.activeCleanup = cleanup;
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    });
  }

  onStackCardPointerDown(event: PointerEvent, note: BoardNoteView): void {
    if (event.button !== 0 || !this.canPullOut()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest(NO_STACK_DRAG_SELECTOR)) return;

    event.stopPropagation();
    event.preventDefault();
    this.activeCleanup?.();

    if (this.dnd) {
      this.activeCleanup = this.dnd.runGhostPointerDrag({
        startEvent: event,
        note,
        sourceType: 'stack',
        sourceWidgetId: this.widget().id,
        ghostHint: 'Перетащите на стол, доску или в корзину',
        ngZone: this.ngZone,
        onDropFallback: (clientX, clientY) => {
          this.activeCleanup = null;
          this.placeNoteAtClientPoint.emit({
            note,
            widgetId: this.widget().id,
            clientX,
            clientY,
          });
        },
      });
      return;
    }

    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    let dragging = false;
    let ghost: HTMLElement | null = null;
    const cleanup = () => {
      ghost?.remove();
      ghost = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      this.activeCleanup = null;
    };
    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      if (!dragging && Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < 6) return;
      dragging = true;
    };
    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      const wasDragging = dragging;
      cleanup();
      if (!wasDragging) return;
      this.ngZone.run(() => {
        this.placeNoteAtClientPoint.emit({
          note,
          widgetId: this.widget().id,
          clientX: upEvent.clientX,
          clientY: upEvent.clientY,
        });
      });
    };
    const onCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== pointerId) return;
      cleanup();
    };
    this.activeCleanup = cleanup;
    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    });
  }
}
