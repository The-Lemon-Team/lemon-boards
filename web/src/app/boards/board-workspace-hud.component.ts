import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  BoardActor,
  BoardFilterPreset,
  BoardNoteView,
  BoardStyleConfig,
  BoardView,
  SimpleBoardTab,
  UpdateBoardAttachmentInput,
} from '@lemon/boards-sdk';
import { BoardViewMode } from '../core/board-view-mode';
import { BoardSeasonsStatus } from '../core/boards-api.service';
import { WorkspaceFilters } from '../core/board-workspace.store';
import { BoardChatSendEvent, observeElementHeight } from '../core/board-workspace.types';
import { HorizontalDayTimeAction, HorizontalDayTimeSnapshot } from '../core/horizontal-daytime.service';
import { BoardChatDockComponent } from './board-chat-dock.component';
import { BoardChromeRestoreComponent } from './board-chrome-restore.component';
import { BoardAttachmentUploadEvent, BoardFilesWidgetComponent } from './board-files-widget.component';
import { BoardFilterPresetsBarComponent } from './board-filter-presets-bar.component';
import { BoardHeaderSubstrateComponent } from './board-header-substrate.component';
import { BoardHorizontalDaytimeBarComponent } from './board-horizontal-daytime-bar.component';
import { BoardLeftBoardsPanelComponent } from './board-left-boards-panel.component';
import { BoardMacroDockComponent, BoardMacroKind } from './board-macro-dock.component';
import { BoardMessageHistoryComponent } from './board-message-history.component';
import { BoardSearchIslandComponent } from './board-search-island.component';
import { BoardSubboardsBarComponent } from './board-subboards-bar.component';
import { BoardToolbarComponent } from './board-toolbar.component';
import { BoardHeaderPanel, BoardStatsView, BoardTopbarComponent } from './board-topbar.component';
import { PinnedTrayComponent } from './pinned-tray.component';

export interface WorkspaceHudMetrics {
  topClear: number;
  headerClear: number;
  bottomClear: number;
}

@Component({
  selector: 'app-board-workspace-hud',
  standalone: true,
  imports: [
    BoardTopbarComponent,
    BoardFilterPresetsBarComponent,
    BoardHorizontalDaytimeBarComponent,
    BoardMacroDockComponent,
    BoardSearchIslandComponent,
    BoardChromeRestoreComponent,
    BoardFilesWidgetComponent,
    BoardHeaderSubstrateComponent,
    BoardChatDockComponent,
    BoardLeftBoardsPanelComponent,
    BoardMessageHistoryComponent,
    BoardSubboardsBarComponent,
    BoardToolbarComponent,
    PinnedTrayComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-workspace-hud.component.html',
})
export class BoardWorkspaceHudComponent {
  private readonly topIsland = viewChild<ElementRef<HTMLElement>>('topIsland');
  private readonly topbarShell = viewChild<ElementRef<HTMLElement>>('topbarShell');
  private readonly chatDock = viewChild('chatDock', { read: ElementRef });
  private readonly topIslandHeight = signal(172);
  private readonly topbarShellHeight = signal(92);
  private readonly chatDockHeight = signal(184);

  readonly board = input.required<BoardView>();
  readonly allBoards = input<BoardView[]>([]);
  readonly simpleBoards = input<SimpleBoardTab[]>([]);
  readonly activeSimpleBoardId = input<string>('simple-main');
  readonly activeCollectionFilterId = input<string | null>(null);
  readonly activeBoardStyle = input<BoardStyleConfig | null>(null);
  readonly seasons = input<BoardSeasonsStatus | null>(null);
  readonly stats = input.required<BoardStatsView>();
  readonly viewMode = input.required<BoardViewMode>();
  readonly dayTime = input.required<HorizontalDayTimeSnapshot>();
  readonly filters = input.required<WorkspaceFilters>();
  readonly tags = input<Array<{ tag: string; count: number }>>([]);
  readonly actors = input<BoardActor[]>([]);
  readonly selectedActorId = input<string | null>(null);
  readonly notes = input<BoardNoteView[]>([]);
  readonly visibleNotesCount = input(0);
  readonly trayNotes = input<BoardNoteView[]>([]);
  readonly resourceCount = input(0);
  readonly activeFilterCount = input(0);
  readonly hasActiveFilters = input(false);
  readonly activePresetId = input<string | null>(null);
  readonly isDark = input(false);
  readonly headerPanel = input<BoardHeaderPanel | null>(null);
  readonly headerCompact = input(false);
  readonly chromeHidden = input(false);
  readonly leftOpen = input(false);
  readonly rightOpen = input(false);
  readonly chatOpen = input(false);
  readonly canPost = input(false);
  readonly canPin = input(false);
  readonly canManage = input(false);
  readonly busy = input(false);
  readonly replyingNote = input<BoardNoteView | null>(null);

  readonly metricsChange = output<WorkspaceHudMetrics>();
  readonly openSettings = output<void>();
  readonly toggleLeft = output<void>();
  readonly toggleRight = output<void>();
  readonly toggleChat = output<void>();
  readonly addNote = output<void>();
  readonly panelToggle = output<BoardHeaderPanel>();
  readonly closePanel = output<void>();
  readonly viewModeChange = output<BoardViewMode>();
  readonly toggleCompact = output<void>();
  readonly hideChrome = output<void>();
  readonly restoreChrome = output<void>();
  readonly toggleBoardFavorite = output<void>();
  readonly toggleTheme = output<void>();
  readonly searchChange = output<string>();
  readonly dayTimeAction = output<HorizontalDayTimeAction>();
  readonly actorChange = output<string | null>();
  readonly filterPatch = output<Partial<WorkspaceFilters>>();
  readonly tagToggle = output<string>();
  readonly resetFilters = output<void>();
  readonly selectPreset = output<BoardFilterPreset | null>();
  readonly createPreset = output<BoardFilterPreset>();
  readonly removePreset = output<string>();
  readonly focusNote = output<BoardNoteView>();
  readonly trayUnpin = output<BoardNoteView>();
  readonly pinNote = output<BoardNoteView>();
  readonly pickMacro = output<BoardMacroKind>();
  readonly cancelReply = output<void>();
  readonly chatSend = output<BoardChatSendEvent>();
  readonly openLikesTop = output<void>();
  readonly switchBoard = output<string>();
  readonly selectAllCollections = output<void>();
  readonly selectSimpleBoard = output<string>();
  readonly createSimpleBoard = output<{ title: string; icon: string }>();
  readonly renameSimpleBoard = output<{ id: string; title: string; icon: string }>();
  readonly deleteSimpleBoard = output<string>();
  readonly uploadBoardFiles = output<BoardAttachmentUploadEvent>();
  readonly updateBoardAttachment = output<{ id: string; patch: UpdateBoardAttachmentInput }>();
  readonly removeBoardAttachment = output<string>();

  private readonly metrics = computed<WorkspaceHudMetrics>(() => {
    const hidden = this.chromeHidden();
    const mode = this.viewMode();
    return {
      topClear: hidden ? 16 : Math.max(76, this.topIslandHeight() + 8),
      headerClear: this.topbarShellHeight() + 18,
      bottomClear: hidden || mode === 'diary' ? 24 : Math.max(64, this.chatDockHeight() + 36),
    };
  });

  constructor() {
    observeElementHeight(() => this.topIsland()?.nativeElement, this.topIslandHeight);
    observeElementHeight(() => this.topbarShell()?.nativeElement, this.topbarShellHeight);
    observeElementHeight(
      () => (this.chatDock()?.nativeElement as HTMLElement | undefined)?.querySelector<HTMLElement>('.board-chat-dock'),
      this.chatDockHeight,
    );
    effect(() => this.metricsChange.emit(this.metrics()));
  }
}
