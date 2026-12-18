import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { NoteTransferMode } from '@lemon/boards-sdk';
import { PendingNoteTransfer } from '../core/board-drag-drop.service';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';

export interface NoteTransferDecision {
  mode: NoteTransferMode;
  linkParent: boolean;
}

/**
 * Prompt dialog shown after dropping a message onto a board/sub-board in the left rail:
 * lets the user choose between moving completely or copying with an optional parent link.
 */
@Component({
  selector: 'app-note-transfer-modal',
  standalone: true,
  imports: [ModalOverlayDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './note-transfer-modal.component.html',
})
export class NoteTransferModalComponent {
  readonly transfer = input.required<PendingNoteTransfer>();
  readonly busy = input(false);

  readonly confirm = output<NoteTransferDecision>();
  readonly cancelled = output<void>();

  readonly linkParent = signal(true);

  choose(mode: NoteTransferMode): void {
    if (this.busy()) return;
    this.confirm.emit({
      mode,
      linkParent: mode === 'copy' ? this.linkParent() : false,
    });
  }
}
