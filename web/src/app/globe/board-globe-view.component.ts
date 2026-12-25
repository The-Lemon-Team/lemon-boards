import { ChangeDetectionStrategy, Component, computed, input, output, viewChild } from '@angular/core';
import { BoardNoteView, BoardView, NoteGeoLocation } from '@lemon/boards-sdk';
import {
  GlobusAssignGeoEvent,
  GlobusCreateAtGeoEvent,
  GlobusPin,
  GlobusUnplacedItem,
} from '@lemon/globus-contracts';
import { GlobusViewComponent } from '@lemon/globus-angular';
import { noteToGlobusPin, noteToUnplacedItem, toNoteGeoLocation } from './board-globe.adapter';

export interface GlobeCreateNoteRequest {
  geo: NoteGeoLocation;
  clientX: number;
  clientY: number;
}

export interface GlobeAssignGeoRequest {
  note: BoardNoteView;
  geo: NoteGeoLocation | null;
}

@Component({
  selector: 'app-board-globe-view',
  standalone: true,
  imports: [GlobusViewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-globe-view.component.html',
  styleUrl: './board-globe-view.component.css',
})
export class BoardGlobeViewComponent {
  private readonly globusRef = viewChild(GlobusViewComponent);

  readonly board = input.required<BoardView>();
  readonly notes = input.required<BoardNoteView[]>();
  readonly isDarkBoard = input(false);
  readonly canPost = input(false);

  readonly createNoteAtGeo = output<GlobeCreateNoteRequest>();
  readonly assignNoteGeo = output<GlobeAssignGeoRequest>();
  readonly inspectNote = output<BoardNoteView>();
  readonly editNote = output<BoardNoteView>();

  readonly placedPins = computed<readonly GlobusPin<BoardNoteView>[]>(() => {
    const out: GlobusPin<BoardNoteView>[] = [];
    for (const note of this.notes()) {
      const pin = noteToGlobusPin(note);
      if (pin) out.push(pin);
    }
    return out;
  });

  readonly unplacedItems = computed<readonly GlobusUnplacedItem<BoardNoteView>[]>(() =>
    this.notes().filter((n) => !n.geo).map(noteToUnplacedItem),
  );

  flyToNote(note: BoardNoteView): void {
    if (!note.geo) return;
    this.globusRef()?.flyToGeo(note.geo.lat, note.geo.lon, note.id);
  }

  onCreateAtGeo(ev: GlobusCreateAtGeoEvent): void {
    const geo = toNoteGeoLocation(ev.geo);
    if (!geo) return;
    this.createNoteAtGeo.emit({ geo, clientX: ev.clientX, clientY: ev.clientY });
  }

  onAssignGeo(ev: GlobusAssignGeoEvent): void {
    const note = (ev.data as BoardNoteView | undefined) ?? this.notes().find((n) => n.id === ev.itemId);
    if (!note) return;
    this.assignNoteGeo.emit({ note, geo: toNoteGeoLocation(ev.geo) });
  }

  onInspectPin(pin: GlobusPin): void {
    const note = (pin.data as BoardNoteView | undefined) ?? this.notes().find((n) => n.id === pin.id);
    if (note) this.inspectNote.emit(note);
  }

  onEditPin(pin: GlobusPin): void {
    const note = (pin.data as BoardNoteView | undefined) ?? this.notes().find((n) => n.id === pin.id);
    if (note) this.editNote.emit(note);
  }
}
