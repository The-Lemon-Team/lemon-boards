import { ChangeDetectionStrategy, Component, input, output, viewChild } from '@angular/core';
import {
  BoardActor,
  BoardCrossRefView,
  BoardDesktopConfig,
  BoardDesktopWidget,
  BoardNoteView,
  BoardStyleConfig,
  BoardView,
  CelestialOrbState,
  CreateNoteInput,
  NoteStyle,
  SimpleBoardPlacement,
  SimpleBoardTab,
  UpdateBoardAttachmentInput,
} from '@lemon/boards-sdk';
import { BoardViewMode } from '../core/board-view-mode';
import { HorizontalDayTimeAction, HorizontalDayTimeSnapshot } from '../core/horizontal-daytime.service';
import { BoardSceneryComponent } from '../shared/board-scenery.component';
import { BoardCanvasComponent } from './board-canvas.component';
import { BoardCelestialOrbComponent } from './board-celestial-orb.component';
import { BoardDesktopViewComponent } from './board-desktop-view.component';
import { StackCreateNoteRequest, StackFolderOpenRequest } from './board-desktop-widget.component';
import { BoardAttachmentUploadEvent } from './board-files-widget.component';
import { BoardQuestsViewComponent } from '../quests/board-quests-view.component';
import {
  BoardGlobeViewComponent,
  GlobeAssignGeoRequest,
  GlobeCreateNoteRequest,
} from '../lab/globe/board-globe-view.component';
import { BoardFeedViewComponent } from './board-feed-view.component';
import { BoardHorizontalTimelineComponent, HorizontalAddRequest, TimelineInspectRequest } from './board-horizontal-timeline.component';
import { CollectionPullPromptRequest } from './collection-pull-prompt-modal.component';
import { ComposerPoint } from './quick-note-composer.component';
import { TimelineBoardViewComponent } from './timeline-board-view.component';

@Component({
  selector: 'app-board-workspace-stage',
  standalone: true,
  imports: [
    BoardCanvasComponent,
    BoardFeedViewComponent,
    BoardHorizontalTimelineComponent,
    TimelineBoardViewComponent,
    BoardDesktopViewComponent,
    BoardQuestsViewComponent,
    BoardGlobeViewComponent,
    BoardCelestialOrbComponent,
    BoardSceneryComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-workspace-stage.component.html',
})
export class BoardWorkspaceStageComponent {
  private readonly canvas = viewChild<{ resetView(): void; centerOnNote(note: BoardNoteView): void }>('canvasRef');
  private readonly timelineView = viewChild<{ focusTopQuickAdd(): void }>('timelineRef');
  private readonly globeView = viewChild<{ flyToNote(note: BoardNoteView): void }>('globeRef');

  readonly board = input.required<BoardView>();
  readonly viewMode = input.required<BoardViewMode>();
  readonly boardStyle = input<BoardStyleConfig | null>(null);
  readonly nightFactor = input(0);
  readonly backdropOrb = input.required<CelestialOrbState>();
  readonly dayTime = input.required<HorizontalDayTimeSnapshot>();
  readonly showRays = input(true);
  readonly visibleNotes = input.required<BoardNoteView[]>();
  readonly feedNotes = input.required<BoardNoteView[]>();
  readonly allNotes = input.required<BoardNoteView[]>();
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly activeSimpleBoardId = input<string>('main');
  readonly activeCollectionFilterId = input<string | null>(null);
  readonly isOwnBoard = input(true);
  readonly actors = input<BoardActor[]>([]);
  readonly selectedActorId = input<string | null>(null);
  readonly replyingNote = input<BoardNoteView | null>(null);
  readonly focusedNoteId = input<string | null>(null);
  readonly recentNoteId = input<string | null>(null);
  readonly busy = input(false);
  readonly canManage = input(false);
  readonly canPost = input(false);
  readonly canPin = input(false);
  readonly hasMore = input(false);
  readonly loadingMore = input(false);
  readonly totalCount = input(0);
  readonly composerOpen = input(false);
  readonly liveNewNoteIds = input<string[]>([]);
  readonly livePollingEnabled = input(true);
  readonly canUndoDelete = input(false);
  readonly questInitialDateKey = input<string | null>(null);

  readonly switchToBoard = output<void>();
  readonly edit = output<BoardNoteView>();
  readonly remove = output<BoardNoteView>();
  readonly pin = output<BoardNoteView>();
  readonly toggleSimpleBoardPin = output<{ note: BoardNoteView; simpleBoardId: string }>();
  readonly favorite = output<BoardNoteView>();
  readonly reply = output<BoardNoteView>();
  readonly clearReply = output<void>();
  readonly crossRefClick = output<BoardCrossRefView>();
  readonly tagClick = output<string>();
  readonly todoToggle = output<{ note: BoardNoteView; todoId: string }>();
  readonly openModal = output<TimelineInspectRequest>();
  readonly openNoteInspect = output<BoardNoteView>();
  readonly loadMore = output<void>();
  readonly requestAll = output<void>();
  readonly addInDay = output<string>();
  readonly refreshTimeline = output<void>();
  readonly refreshTimelineFull = output<void>();
  readonly hideNote = output<BoardNoteView>();
  readonly restoreNote = output<BoardNoteView>();
  readonly quickCreate = output<CreateNoteInput>();
  readonly actorChange = output<string | null>();
  readonly openComposer = output<{ dateKey?: string; time?: string; content?: string; tags?: string; style?: NoteStyle } | void>();
  readonly closeComposer = output<void>();
  readonly dayTimeAction = output<HorizontalDayTimeAction>();
  readonly addHorizontalNote = output<HorizontalAddRequest>();
  readonly desktopConfigChange = output<Partial<BoardDesktopConfig>>();
  readonly desktopNoteMoved = output<{ note: BoardNoteView; x: number; y: number }>();
  readonly boardSizeChange = output<{ width: number; height: number }>();
  readonly createNoteInStack = output<StackCreateNoteRequest>();
  readonly openFolderModal = output<StackFolderOpenRequest>();
  readonly acknowledgeNotes = output<string[]>();
  readonly toggleLivePolling = output<void>();
  readonly canvasClick = output<ComposerPoint>();
  readonly undoDelete = output<void>();
  readonly simpleBoardNoteMoved = output<{ simpleBoardId: string; note: BoardNoteView; x: number; y: number }>();
  readonly simpleBoardPinAtPoint = output<{ simpleBoardId: string; note: BoardNoteView; x: number; y: number }>();
  readonly linkNoteToCollection = output<{
    note: BoardNoteView;
    collectionId: string;
    removeFromCollectionId?: string | null;
    pos?: { x: number; y: number };
  }>();
  readonly requestCollectionPullPrompt = output<CollectionPullPromptRequest>();
  readonly simpleBoardWidgetsChange = output<{ simpleBoardId: string; widgets: BoardDesktopWidget[] }>();
  readonly simpleBoardNotesReset = output<{
    simpleBoardId: string;
    pinnedNoteIds: string[];
    placements?: Record<string, SimpleBoardPlacement>;
  }>();
  readonly notesArranged = output<Array<{ note: BoardNoteView; x: number; y: number }>>();
  readonly noteActivated = output<string>();
  readonly uploadBoardFiles = output<BoardAttachmentUploadEvent>();
  readonly updateBoardAttachment = output<{ id: string; patch: UpdateBoardAttachmentInput }>();
  readonly removeBoardAttachment = output<string>();
  readonly globeCreateNote = output<GlobeCreateNoteRequest>();
  readonly globeAssignGeo = output<GlobeAssignGeoRequest>();

  resetBoardView(): void {
    this.canvas()?.resetView();
  }

  centerCanvasOnNote(note: BoardNoteView): void {
    this.canvas()?.centerOnNote(note);
  }

  focusDiaryQuickAdd(): void {
    this.timelineView()?.focusTopQuickAdd();
  }

  flyGlobeToNote(note: BoardNoteView): void {
    this.globeView()?.flyToNote(note);
  }
}
