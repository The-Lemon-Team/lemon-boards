import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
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
import { BoardIntegrations, BoardSeasonsStatus } from '../core/boards-api.service';
import { ComposerPrefill, EMPTY_PREFILL, InspectedModalData } from '../core/board-workspace.types';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';
import { BoardResourcesPanelComponent } from './board-resources-panel.component';
import { BoardSettingsModalComponent } from './board-settings-modal.component';
import { NoteEditModalComponent } from './note-edit-modal.component';
import { ComposerPoint, QuickNoteComposerComponent, QuickNoteSubmitEvent } from './quick-note-composer.component';
import { StackFolderModalComponent } from './stack-folder-modal.component';
import { TimelineNoteModalComponent } from './timeline-note-modal.component';

export interface StackFolderModalData {
  title: string;
  subtitle: string;
  notes: BoardNoteView[];
  pinnedIds: string[];
  surfaceActive: boolean;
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
    ModalOverlayDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-workspace-modals.component.html',
})
export class BoardWorkspaceModalsComponent {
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
}
