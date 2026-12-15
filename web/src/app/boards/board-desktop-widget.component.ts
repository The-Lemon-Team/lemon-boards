import { ChangeDetectionStrategy, Component, NgZone, OnDestroy, computed, inject, input, output, signal } from '@angular/core';
import {
  BoardCrossRefView,
  BoardDesktopWidget,
  BoardFilterPreset,
  BoardNoteMedia,
  BoardNoteView,
  SimpleBoardTab,
  clamp,
} from '@lemon/boards-sdk';
import { filterNotesByCriteria } from '../core/board-workspace.store';
import { HorizontalDayTimeSnapshot, createDefaultDayTimeSnapshot } from '../core/horizontal-daytime.service';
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

const NO_STACK_DRAG_SELECTOR = 'button, a, input, textarea, select, video, audio, [data-no-drag]';

@Component({
  selector: 'app-board-desktop-widget',
  standalone: true,
  imports: [BoardNoteCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-desktop-widget.component.html',
})
export class BoardDesktopWidgetComponent implements OnDestroy {
  private readonly ngZone = inject(NgZone);
  private activeCleanup: (() => void) | null = null;

  readonly widget = input.required<BoardDesktopWidget>();
  readonly notes = input.required<BoardNoteView[]>();
  readonly presets = input<BoardFilterPreset[]>([]);
  readonly pinnedNoteIds = input<string[]>([]);
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly liveNewNoteIds = input<string[]>([]);
  readonly hideNotes = input(false);
  readonly dayTime = input<HorizontalDayTimeSnapshot | null>(null);
  readonly weatherLocation = input<string | null>(null);
  readonly canManage = input(false);
  readonly canPost = input(true);
  readonly canPin = input(true);
  readonly dropHighlight = input(false);

  readonly removeWidget = output<string>();
  readonly updateWidget = output<Partial<BoardDesktopWidget> & { id: string }>();
  readonly toggleNoteOnDesktop = output<BoardNoteView>();
  readonly placeNoteAtClientPoint = output<StackNoteDropOutEvent>();
  readonly openFolderModal = output<StackFolderOpenRequest>();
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

  readonly activeIndex = signal(0);
  readonly galleryPage = signal(0);
  readonly thumbFailedIds = signal<Record<string, boolean>>({});
  readonly resizeWidth = signal<number | null>(null);
  readonly resizeHeight = signal<number | null>(null);

  readonly effectiveWidth = computed(() => this.resizeWidth() ?? this.widget().width);
  readonly effectiveHeight = computed(() => this.resizeHeight() ?? this.widget().height ?? null);

  readonly activePreset = computed(() => {
    const presetId = this.widget().presetId;
    if (!presetId) return null;
    return this.presets().find((p) => p.id === presetId) ?? null;
  });

  readonly stackNotes = computed(() => {
    const w = this.widget();
    const base = this.notes().filter((n) => !n.hiddenAt);
    const ordered = [...base].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    if (w.kind === 'ALL_NOTES_STACK') {
      return ordered;
    }
    if (w.kind === 'FILTER_STACK') {
      const preset = this.activePreset();
      const criteria = preset?.criteria ?? w.criteria;
      return criteria ? filterNotesByCriteria(ordered, criteria) : ordered;
    }
    return ordered;
  });

  readonly freshCount = computed(() => {
    const w = this.widget();
    if (w.kind !== 'ALL_NOTES_STACK' && w.kind !== 'FILTER_STACK') return 0;
    const newIds = this.liveNewNoteIds();
    if (!newIds.length) return 0;
    const set = new Set(newIds);
    return this.stackNotes().filter((n) => set.has(n.id)).length;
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
    for (const note of this.stackNotes()) {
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
    for (const note of this.stackNotes()) {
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

  onTagFilterInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value.trim().replace(/^#+/, '');
    this.activeIndex.set(0);
    this.updateWidget.emit({
      id: this.widget().id,
      presetId: null,
      criteria: raw ? { tag: raw } : null,
      title: raw ? `#${raw}` : 'Стек по фильтру',
    });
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
    const baseHeight = this.effectiveHeight() ?? (cardEl ? Math.round(cardEl.getBoundingClientRect().height) : 300);
    const pointerId = event.pointerId;
    let nextW = baseWidth;
    let nextH = baseHeight;
    let rafId = 0;

    this.ngZone.runOutsideAngular(() => {
      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        nextW = Math.round(clamp(baseWidth + (moveEvent.clientX - startX), 240, 640));
        nextH = Math.round(clamp(baseHeight + (moveEvent.clientY - startY), 180, 680));
        if (!rafId) {
          rafId = requestAnimationFrame(() => {
            rafId = 0;
            this.ngZone.run(() => {
              this.resizeWidth.set(nextW);
              this.resizeHeight.set(nextH);
            });
          });
        }
      };

      const cleanup = () => {
        if (rafId) cancelAnimationFrame(rafId);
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
    if (event.button !== 0 || !this.canManage()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest(NO_STACK_DRAG_SELECTOR)) return;

    event.stopPropagation();
    event.preventDefault();
    this.activeCleanup?.();

    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    let dragging = false;
    let ghost: HTMLElement | null = null;

    const createGhost = (cx: number, cy: number) => {
      const el = document.createElement('div');
      el.className = 'dwidget-drag-ghost';
      const title = note.title || note.actorName || 'Заметка';
      const snippet = (note.content || '').slice(0, 72);
      el.innerHTML = `<div class="font-bold text-[11px] truncate"></div><div class="text-[10px] opacity-75 truncate"></div>`;
      (el.children[0] as HTMLElement).textContent = `📤 ${title}`;
      (el.children[1] as HTMLElement).textContent = snippet || 'Перетащите на рабочий стол';
      el.style.left = `${cx}px`;
      el.style.top = `${cy}px`;
      document.body.appendChild(el);
      return el;
    };

    this.ngZone.runOutsideAngular(() => {
      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        if (!dragging && Math.hypot(dx, dy) < 6) return;
        if (!dragging) {
          dragging = true;
          ghost = createGhost(moveEvent.clientX, moveEvent.clientY);
        } else if (ghost) {
          ghost.style.left = `${moveEvent.clientX}px`;
          ghost.style.top = `${moveEvent.clientY}px`;
        }
      };

      const cleanup = () => {
        ghost?.remove();
        ghost = null;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        this.activeCleanup = null;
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
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    });
  }
}
