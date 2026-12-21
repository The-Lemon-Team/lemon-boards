import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BoardNoteView } from '@lemon/boards-sdk';
import { ActorAvatarComponent } from '../../shared/actor-avatar.component';
import { GlobePinItem } from './globe-notes.utils';
import { formatGeoCoords } from './globe-presets';

@Component({
  selector: 'app-globe-note-detail',
  standalone: true,
  imports: [ActorAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './globe-note-detail.component.html',
})
export class GlobeNoteDetailComponent {
  readonly pin = input.required<GlobePinItem>();
  readonly totalPins = input(0);
  readonly canPost = input(false);
  readonly isDark = input(false);

  readonly prev = output<void>();
  readonly next = output<void>();
  readonly closed = output<void>();
  readonly inspectNote = output<BoardNoteView>();
  readonly editNote = output<BoardNoteView>();
  readonly relocateNote = output<BoardNoteView>();
  readonly clearGeo = output<BoardNoteView>();

  readonly coordsText = computed(() => {
    const p = this.pin();
    return formatGeoCoords({ lat: p.lat, lon: p.lon });
  });

  readonly previewImage = computed(() => {
    const note = this.pin().note;
    if (!note) return null;
    const img = note.media.find((m) => m.kind === 'IMAGE');
    return img ? (img.thumbnailUrl || img.url) : null;
  });
}
