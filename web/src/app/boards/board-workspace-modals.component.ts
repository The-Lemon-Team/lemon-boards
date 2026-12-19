import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  BoardActor,
  BoardCrossRefView,
  BoardMemberInput,
  BoardNoteView,
  BoardView,
  SimpleBoardTab,
  UpdateBoardInput,
  UpdateNoteInput,
} from '@lemon/boards-sdk';
import { CloudThemedSelectComponent } from '@lemon/universe-ui';
import { BoardCommentsUiService } from '../core/board-comments-ui.service';
import { BoardDragDropService } from '../core/board-drag-drop.service';
import { BoardLikesUiService } from '../core/board-likes-ui.service';
import { toActorSelectOptions } from '../core/board-style.utils';
import { BoardIntegrations, BoardSeasonsStatus } from '../core/boards-api.service';
import { ComposerPrefill, EMPTY_PREFILL, InspectedModalData } from '../core/board-workspace.types';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';
import { ActorAvatarComponent } from '../shared/actor-avatar.component';
import { BoardLikesTopModalComponent } from './board-likes-top-modal.component';
import { BoardResourcesPanelComponent } from './board-resources-panel.component';
import { BoardSettingsModalComponent } from './board-settings-modal.component';
import { NoteCommentsModalComponent } from './note-comments-modal.component';
import { NoteEditModalComponent } from './note-edit-modal.component';
import { NoteLikesModalComponent } from './note-likes-modal.component';
import { NoteTransferDecision, NoteTransferModalComponent } from './note-transfer-modal.component';
import { ComposerPoint, QuickNoteComposerComponent, QuickNoteSubmitEvent } from './quick-note-composer.component';
import { StackFolderModalComponent } from './stack-folder-modal.component';
import { TimelineNoteModalComponent } from './timeline-note-modal.component';

export interface StackFolderModalData {
  title: string;
  subtitle: string;
  notes: BoardNoteView[];
  pinnedIds: string[];
  surfaceActive: boolean;
  readOnlyStack?: boolean;
  canRemoveFromStack?: boolean;
  canCreateInStack?: boolean;
  placeLabel?: string;
  removeLabel?: string;
}

@Component({
  selector: 'app-board-workspace-modals',
  standalone: true,
  imports: [
    QuickNoteComposerComponent,
    TimelineNoteModalComponent,
    StackFolderModalComponent,
    NoteEditModalComponent,
    BoardResourcesPanelComponent,
    BoardSettingsModalComponent,
    NoteCommentsModalComponent,
    NoteLikesModalComponent,
    BoardLikesTopModalComponent,
    NoteTransferModalComponent,
    ModalOverlayDirective,
    CloudThemedSelectComponent,
    ActorAvatarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-workspace-modals.component.html',
})
export class BoardWorkspaceModalsComponent {
  readonly likesUi = inject(BoardLikesUiService);
  readonly commentsUi = inject(BoardCommentsUiService);
  readonly dnd = inject(BoardDragDropService, { optional: true });

  readonly board = input.required<BoardView>();
  readonly actors = input<BoardActor[]>([]);
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly defaultSimpleBoardId = input<string | null>(null);
  readonly selectedActorId = input<string | null>(null);
  readonly seasons = input<BoardSeasonsStatus | null>(null);
  readonly integrations = input<BoardIntegrations | null>(null);
  readonly busy = input(false);
  readonly canPost = input(false);
  readonly canPin = input(false);
  readonly canManage = input(false);
  readonly composerPoint = input<ComposerPoint | null>(null);
  readonly composerPrefill = input<ComposerPrefill>(EMPTY_PREFILL);
  readonly replyingNote = input<BoardNoteView | null>(null);
  readonly inspectedModal = input<InspectedModalData | null>(null);
  readonly folderModal = input<StackFolderModalData | null>(null);
  readonly editingNote = input<BoardNoteView | null>(null);
  readonly resourcesOpen = input(false);
  readonly settingsOpen = input(false);

  readonly actorIdChange = output<string | null>();
  readonly createNote = output<QuickNoteSubmitEvent>();
  readonly closeComposer = output<void>();
  readonly edit = output<BoardNoteView>();
  readonly removeNote = output<string>();
  readonly pin = output<BoardNoteView>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
  readonly favorite = output<BoardNoteView>();
  readonly reply = output<BoardNoteView>();
  readonly crossRefClick = output<BoardCrossRefView>();
  readonly tagClick = output<string>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();
  readonly closeInspect = output<void>();
  readonly toggleFolderNotePlace = output<BoardNoteView>();
  readonly createInFolderStack = output<void>();
  readonly removeFromFolderStack = output<BoardNoteView>();
  readonly inspectFolderNote = output<BoardNoteView>();
  readonly closeFolderModal = output<void>();
  readonly saveNote = output<UpdateNoteInput>();
  readonly closeEdit = output<void>();
  readonly closeResources = output<void>();
  readonly openSettingsFromResources = output<void>();
  readonly syncSeasons = output<void>();
  readonly saveSettings = output<UpdateBoardInput>();
  readonly addMember = output<BoardMemberInput>();
  readonly removeMember = output<string>();
  readonly closeSettings = output<void>();
  readonly focusNote = output<BoardNoteView>();
  readonly confirmTransfer = output<NoteTransferDecision>();

  readonly actorSelectOptions = computed(() => toActorSelectOptions(this.actors()));
  readonly filteredMenuActors = computed(() => {
    const q = this.likesUi.actorMenuSearch().trim().toLowerCase();
    const list = this.actors();
    return q
      ? list.filter((a) => a.name.toLowerCase().includes(q) || a.title.toLowerCase().includes(q))
      : list;
  });

  isSimpleBoardPinned(note: BoardNoteView, simpleBoardId: string): boolean {
    const tab = this.simpleBoards().find((t) => t.id === simpleBoardId);
    return Boolean(tab?.pinnedNoteIds.includes(note.id));
  }

  onToggleSimpleBoardFromMenu(note: BoardNoteView, simpleBoardId: string): void {
    this.toggleSimpleBoardPin.emit({ note, simpleBoardId });
  }
}
