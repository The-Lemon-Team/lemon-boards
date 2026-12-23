import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { BoardNoteView } from '@lemon/boards-sdk';
import { GlobePinItem } from './globe-notes.utils';

@Component({
  selector: 'app-globe-note-detail',
  standalone: true,
  imports: [],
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
  readonly removeGeo = output<BoardNoteView>();

  readonly imageFailed = signal(false);

  readonly previewImage = computed(() => {
    if (this.imageFailed()) return null;
    const note = this.pin().note;
    if (!note) return null;
    const img = note.media.find((m) => m.kind === 'IMAGE');
    return img ? (img.thumbnailUrl || img.url) : null;
  });

  constructor() {
    effect(
      () => {
        this.pin();
        this.imageFailed.set(false);
      },
      { allowSignalWrites: true },
    );
  }
}
