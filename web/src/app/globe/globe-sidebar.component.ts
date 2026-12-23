import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { BoardNoteView } from '@lemon/boards-sdk';
import { GlobePinItem, noteTitleFallback } from './globe-notes.utils';
import { formatGeoCoords } from './globe-presets';

@Component({
  selector: 'app-globe-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './globe-sidebar.component.html',
})
export class GlobeSidebarComponent {
  readonly pins = input.required<readonly GlobePinItem[]>();
  readonly unplacedNotes = input.required<readonly BoardNoteView[]>();
  readonly activePinId = input<string | null>(null);
  readonly assigningNoteId = input<string | null>(null);
  readonly canPost = input(false);
  readonly isDark = input(false);

  readonly selectPin = output<GlobePinItem>();
  readonly startAssign = output<BoardNoteView>();
  readonly cancelAssign = output<void>();
  readonly startCreateOnGlobe = output<void>();
  readonly closeSidebar = output<void>();

  readonly tab = signal<'placed' | 'unplaced'>('placed');
  readonly query = signal('');
  readonly failedIconIds = signal<ReadonlySet<string>>(new Set());

  onPinIconError(pinId: string): void {
    const next = new Set(this.failedIconIds());
    next.add(pinId);
    this.failedIconIds.set(next);
  }

  readonly filteredPins = computed(() => {
    const q = this.query().trim().toLowerCase();
    const list = this.pins();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.placeLabel.toLowerCase().includes(q) ||
        p.actorName.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)),
    );
  });

  readonly filteredUnplaced = computed(() => {
    const q = this.query().trim().toLowerCase();
    const list = this.unplacedNotes();
    if (!q) return list.slice(0, 60);
    return list
      .filter(
        (n) =>
          noteTitleFallback(n).toLowerCase().includes(q) ||
          (n.content || '').toLowerCase().includes(q) ||
          n.actorName.toLowerCase().includes(q),
      )
      .slice(0, 60);
  });

  noteTitle = noteTitleFallback;

  coordsLabel(pin: GlobePinItem): string {
    return formatGeoCoords({ lat: pin.lat, lon: pin.lon });
  }
}
