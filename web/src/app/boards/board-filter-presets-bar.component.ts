import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { BoardActor, BoardFilterPreset, BoardNoteView, NoteStyle } from '@lemon/boards-sdk';
import { NOTE_STYLE_META } from '../core/board-style.utils';
import { WorkspaceFilters, filterNotesByCriteria } from '../core/board-workspace.store';

const PRESET_ICONS = ['📁', '💡', '✅', '⭐', '📌', '💬', '🎬', '🧬', '📅'] as const;

@Component({
  selector: 'app-board-filter-presets-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-filter-presets-bar.component.html',
})
export class BoardFilterPresetsBarComponent {
  readonly presets = input<BoardFilterPreset[]>([]);
  readonly notes = input<BoardNoteView[]>([]);
  readonly actors = input<BoardActor[]>([]);
  readonly filters = input.required<WorkspaceFilters>();
  readonly activePresetId = input<string | null>(null);
  readonly hasActiveFilters = input(false);
  readonly canManage = input(false);

  readonly selectPreset = output<BoardFilterPreset | null>();
  readonly createPreset = output<BoardFilterPreset>();
  readonly removePreset = output<string>();
  readonly filterPatch = output<Partial<WorkspaceFilters>>();

  readonly creating = signal(false);
  readonly draftName = signal('');
  readonly draftIcon = signal<string>('📁');
  readonly icons = PRESET_ICONS;

  readonly totalCount = computed(() => this.notes().filter((n) => !n.hiddenAt).length);

  readonly activeActorName = computed(() => {
    const id = this.filters().actorId;
    if (!id) return null;
    return this.actors().find((a) => a.id === id)?.name ?? id;
  });

  readonly activeStyleMeta = computed(() => {
    const style = this.filters().style;
    return style ? NOTE_STYLE_META[style] ?? null : null;
  });

  readonly presetCounts = computed(() => {
    const all = this.notes();
    const map: Record<string, number> = {};
    for (const preset of this.presets()) {
      map[preset.id] = filterNotesByCriteria(all, preset.criteria).length;
    }
    return map;
  });

  openCreate(): void {
    const f = this.filters();
    const suggested =
      f.tag
        ? `#${f.tag}`
        : f.style
          ? this.styleName(f.style)
          : f.favoriteOnly
            ? 'Избранное'
            : f.pinnedOnly
              ? 'Закреплённые'
              : '';
    this.draftName.set(suggested);
    this.draftIcon.set(f.style === 'IDEA' ? '💡' : f.style === 'TODO' ? '✅' : f.favoriteOnly ? '⭐' : '📁');
    this.creating.set(true);
  }

  cancelCreate(): void {
    this.creating.set(false);
    this.draftName.set('');
  }

  submitCreate(): void {
    const name = this.draftName().trim();
    if (!name) return;
    const f = this.filters();
    const hasFilter = Boolean(f.tag || f.actorId || f.style || f.pinnedOnly || f.favoriteOnly || f.search.trim());
    const fallbackTag = name.replace(/^#+/, '').trim().toLowerCase().replace(/\s+/g, '-');
    const id = `preset-${Date.now().toString(36)}`;
    this.createPreset.emit({
      id,
      name,
      icon: this.draftIcon(),
      criteria: hasFilter
        ? {
            tag: f.tag,
            actorId: f.actorId,
            style: f.style,
            pinnedOnly: f.pinnedOnly,
            favoriteOnly: f.favoriteOnly,
            search: f.search.trim() || null,
          }
        : {
            tag: fallbackTag || null,
            actorId: null,
            style: null,
            pinnedOnly: false,
            favoriteOnly: false,
            search: null,
          },
    });
    this.creating.set(false);
    this.draftName.set('');
  }

  onNameInput(event: Event): void {
    this.draftName.set((event.target as HTMLInputElement).value);
  }

  private styleName(style: NoteStyle): string {
    switch (style) {
      case 'IDEA':
        return 'Идеи';
      case 'TODO':
        return 'Задачи';
      case 'CALENDAR':
        return 'События';
      case 'PHOTO':
      case 'AUDIO':
      case 'VIDEO':
        return 'Медиа';
      default:
        return 'Заметки';
    }
  }
}
