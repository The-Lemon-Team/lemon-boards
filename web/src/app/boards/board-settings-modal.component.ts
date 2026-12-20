import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import {
  BoardFolderView,
  BoardMemberInput,
  BoardMemberRole,
  BoardPrivacy,
  BoardThemePreset,
  BoardView,
  UpdateBoardInput,
} from '@lemon/boards-sdk';
import { AppThemeService } from '../core/app-theme.service';
import { BoardIntegrations, BoardSeasonsStatus, BoardsApiService } from '../core/boards-api.service';
import { ModalOverlayDirective } from '../core/modal-overlay.directive';
import { PRESET_META, presetPeek } from '../core/board-style.utils';
import { BoardPosterPickerComponent } from './board-poster-picker.component';

@Component({
  selector: 'app-board-settings-modal',
  standalone: true,
  imports: [ModalOverlayDirective, BoardPosterPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-settings-modal.component.html',
})
export class BoardSettingsModalComponent implements OnInit {
  private readonly api = inject(BoardsApiService);
  private readonly appTheme = inject(AppThemeService);

  readonly board = input.required<BoardView>();
  readonly seasons = input<BoardSeasonsStatus | null>(null);
  readonly integrations = input<BoardIntegrations | null>(null);
  readonly busy = input(false);

  readonly save = output<UpdateBoardInput>();
  readonly addMember = output<BoardMemberInput>();
  readonly removeMember = output<string>();
  readonly syncSeasons = output<void>();
  readonly closed = output<void>();

  readonly presets = computed(() => {
    const isDark = this.appTheme.isDark();
    return PRESET_META.map((item) => ({
      ...item,
      peek: presetPeek(item.id, isDark),
    }));
  });
  readonly roles: BoardMemberRole[] = ['MEMBER', 'EDITOR', 'VIEWER', 'AGENT'];

  readonly title = signal('');
  readonly description = signal('');
  readonly folderIds = signal<string[]>([]);
  readonly folders = signal<BoardFolderView[]>([]);
  readonly preset = signal<BoardThemePreset>('pastel-day');
  readonly posterUrl = signal<string | null>(null);
  readonly privacy = signal<BoardPrivacy>('PRIVATE');
  readonly allowAgents = signal(true);
  readonly width = signal(1920);
  readonly height = signal(1080);
  readonly feedSlug = signal('');
  readonly seasonsEnabled = signal(true);
  readonly memberProfileId = signal('');
  readonly memberName = signal('');
  readonly memberRole = signal<BoardMemberRole>('MEMBER');

  ngOnInit(): void {
    const board = this.board();
    this.title.set(board.title);
    this.description.set(board.description ?? '');
    const initIds = Array.isArray(board.folderIds) && board.folderIds.length > 0
      ? board.folderIds
      : board.folderId
        ? [board.folderId]
        : [];
    this.folderIds.set(initIds);
    this.preset.set(board.style.preset);
    this.posterUrl.set(board.style.posterUrl ?? null);
    this.privacy.set(board.privacy);
    this.allowAgents.set(board.allowAgents);
    this.width.set(board.width);
    this.height.set(board.height);
    this.feedSlug.set(board.seasonsFeedSlug);
    this.seasonsEnabled.set(board.seasonsEnabled);
    void this.api.listFolders().then((list) => this.folders.set(list)).catch(() => undefined);
  }

  toggleFolder(folderId: string): void {
    this.folderIds.update((list) =>
      list.includes(folderId) ? list.filter((id) => id !== folderId) : [...list, folderId],
    );
  }

  setTitle(event: Event): void {
    this.title.set((event.target as HTMLInputElement).value);
  }

  setDescription(event: Event): void {
    this.description.set((event.target as HTMLTextAreaElement).value);
  }

  setFeed(event: Event): void {
    this.feedSlug.set((event.target as HTMLInputElement).value);
  }

  setSeasonsEnabled(event: Event): void {
    this.seasonsEnabled.set((event.target as HTMLInputElement).checked);
  }

  setWidth(event: Event): void {
    this.width.set(Number((event.target as HTMLInputElement).value) || this.board().width);
  }

  setHeight(event: Event): void {
    this.height.set(Number((event.target as HTMLInputElement).value) || this.board().height);
  }

  setMemberProfile(event: Event): void {
    this.memberProfileId.set((event.target as HTMLInputElement).value);
  }

  setMemberName(event: Event): void {
    this.memberName.set((event.target as HTMLInputElement).value);
  }

  setMemberRole(event: Event): void {
    this.memberRole.set((event.target as HTMLSelectElement).value as BoardMemberRole);
  }

  submit(): void {
    const chosenFolders = this.folderIds();
    const patch: UpdateBoardInput = {
      title: this.title().trim() || this.board().title,
      description: this.description().trim(),
      folderId: chosenFolders[0] ?? null,
      folderIds: chosenFolders,
      style: { preset: this.preset(), posterUrl: this.posterUrl() },
      privacy: this.privacy(),
      allowAgents: this.allowAgents(),
      width: this.width(),
      height: this.height(),
      seasonsFeedSlug: this.feedSlug().trim() || this.board().seasonsFeedSlug,
      seasonsEnabled: this.seasonsEnabled(),
    };
    this.save.emit(patch);
  }

  submitMember(): void {
    const profileId = this.memberProfileId().trim();
    if (!profileId) return;
    this.addMember.emit({
      profileId,
      profileName: this.memberName().trim() || undefined,
      profileType: this.memberRole() === 'AGENT' ? 'AGENT' : 'HUMAN',
      role: this.memberRole(),
      canPost: this.memberRole() !== 'VIEWER',
      canPin: this.memberRole() !== 'VIEWER',
    });
    this.memberProfileId.set('');
    this.memberName.set('');
  }
}
