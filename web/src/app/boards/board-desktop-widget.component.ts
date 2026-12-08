import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import {
  BoardCrossRefView,
  BoardDesktopWidget,
  BoardFilterPreset,
  BoardNoteMedia,
  BoardNoteView,
} from '@lemon/boards-sdk';
import { filterNotesByCriteria } from '../core/board-workspace.store';
import { HorizontalDayTimeSnapshot, createDefaultDayTimeSnapshot } from '../core/horizontal-daytime.service';
import { BoardNoteCardComponent } from './board-note-card.component';
import { TimelineInspectRequest } from './board-horizontal-timeline.component';

interface GalleryMediaEntry {
  media: BoardNoteMedia;
  note: BoardNoteView;
}

@Component({
  selector: 'app-board-desktop-widget',
  standalone: true,
  imports: [BoardNoteCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-desktop-widget.component.html',
})
export class BoardDesktopWidgetComponent {
  readonly widget = input.required<BoardDesktopWidget>();
  readonly notes = input.required<BoardNoteView[]>();
  readonly presets = input<BoardFilterPreset[]>([]);
  readonly pinnedNoteIds = input<string[]>([]);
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
  readonly openModal = output<TimelineInspectRequest>();
  readonly edit = output<BoardNoteView>();
  readonly removeNote = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly favorite = output<BoardNoteView>();
  readonly reply = output<BoardNoteView>();
  readonly tagClick = output<string>();
  readonly crossRefClick = output<BoardCrossRefView>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();

  readonly activeIndex = signal(0);
  readonly galleryPage = signal(0);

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

  readonly clampedIndex = computed(() => {
    const total = this.stackNotes().length;
    if (!total) return 0;
    return Math.max(0, Math.min(this.activeIndex(), total - 1));
  });

  readonly activeNote = computed<BoardNoteView | null>(() => {
    const list = this.stackNotes();
    return list[this.clampedIndex()] ?? null;
  });

  readonly isActiveNoteOnDesktop = computed(() => {
    const note = this.activeNote();
    if (!note) return false;
    return !this.hideNotes() || this.pinnedNoteIds().includes(note.id);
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

  stepStack(delta: number): void {
    const total = this.stackNotes().length;
    if (total <= 1) return;
    this.activeIndex.set((this.clampedIndex() + delta + total) % total);
  }

  stepGallery(delta: number): void {
    const total = this.galleryTotalPages();
    if (total <= 1) return;
    this.galleryPage.update((p) => (p + delta + total) % total);
  }

  inspectStack(): void {
    const list = this.stackNotes();
    if (!list.length) return;
    this.openModal.emit({
      notes: list,
      initialIndex: this.clampedIndex(),
      title: `${this.widget().title} (${list.length})`,
      subtitle: this.activePreset()?.name || 'Интерактивная стопка рабочего стола',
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
}
