import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { BoardNoteView, SimpleBoardTab } from '@lemon/boards-sdk';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';

export interface CollectionPullPromptRequest {
  note: BoardNoteView;
  sourceCollectionId: string | null;
  sourceCollectionTitle: string | null;
  defaultTargetCollectionId: string | null;
  isForeignDesk: boolean;
  allowDeskOnly: boolean;
  slot?: { x: number; y: number } | null;
}

export interface CollectionPullPromptResult {
  action: 'link' | 'move' | 'desk-only';
  targetCollectionId: string | null;
  sourceCollectionId: string | null;
  note: BoardNoteView;
  slot?: { x: number; y: number } | null;
}

@Component({
  selector: 'app-collection-pull-prompt-modal',
  standalone: true,
  imports: [ModalOverlayDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './collection-pull-prompt-modal.component.html',
})
export class CollectionPullPromptModalComponent {
  readonly request = input.required<CollectionPullPromptRequest>();
  readonly collections = input<SimpleBoardTab[]>([]);
  readonly busy = input(false);

  readonly confirmed = output<CollectionPullPromptResult>();
  readonly closed = output<void>();

  private readonly pickedCollectionId = signal<string | null>(null);

  readonly selectedCollectionId = computed<string>(() => {
    const list = this.collections();
    const picked = this.pickedCollectionId();
    if (picked && list.some((c) => c.id === picked)) return picked;
    const req = this.request();
    if (req.defaultTargetCollectionId && list.some((c) => c.id === req.defaultTargetCollectionId)) {
      return req.defaultTargetCollectionId;
    }
    const other = list.find((c) => c.id !== req.sourceCollectionId);
    return other?.id ?? list[0]?.id ?? '';
  });

  readonly selectedCollection = computed(
    () => this.collections().find((c) => c.id === this.selectedCollectionId()) ?? null,
  );

  readonly noteLabel = computed(() => {
    const n = this.request().note;
    return n.title?.trim() || n.content.slice(0, 60) || n.actorName;
  });

  readonly canMoveFromSource = computed(() => {
    const src = this.request().sourceCollectionId;
    const dst = this.selectedCollectionId();
    return Boolean(src && dst && src !== dst);
  });

  onSelectCollection(event: Event): void {
    this.pickedCollectionId.set((event.target as HTMLSelectElement).value);
  }

  confirm(action: 'link' | 'move' | 'desk-only'): void {
    if (this.busy()) return;
    const req = this.request();
    this.confirmed.emit({
      action,
      targetCollectionId: action === 'desk-only' ? null : (this.selectedCollectionId() || null),
      sourceCollectionId: req.sourceCollectionId,
      note: req.note,
      slot: req.slot ?? null,
    });
  }

  close(): void {
    if (this.busy()) return;
    this.closed.emit();
  }
}
