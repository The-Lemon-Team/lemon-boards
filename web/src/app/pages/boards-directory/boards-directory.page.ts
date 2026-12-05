import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { BoardActor, BoardView } from '@lemon/boards-sdk';
import { BoardsApiService } from '../../core/boards-api.service';
import { boardPreviewGradient, initials, relativeTime } from '../../core/board-style.utils';
import { ToastService } from '../../core/toast.service';
import { BoardCreateModalComponent } from '../../boards/board-create-modal.component';
import { TimelineBoardCreateModalComponent } from '../../boards/timeline-board-create-modal.component';

@Component({
  selector: 'app-boards-directory-page',
  standalone: true,
  imports: [BoardCreateModalComponent, TimelineBoardCreateModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './boards-directory.page.html',
})
export class BoardsDirectoryPage implements OnInit {
  private readonly api = inject(BoardsApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly boards = signal<BoardView[]>([]);
  readonly actors = signal<BoardActor[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly createOpen = signal(false);
  readonly timelineCreateOpen = signal(false);

  readonly totals = computed(() => ({
    boards: this.boards().length,
    notes: this.boards().reduce((sum, board) => sum + board.notesCount, 0),
    pinned: this.boards().reduce((sum, board) => sum + board.pinnedCount, 0),
  }));

  preview = boardPreviewGradient;
  initials = initials;
  relativeTime = relativeTime;

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [boards, actors] = await Promise.all([
        this.api.listBoards(),
        this.api.listActors().catch(() => [] as BoardActor[]),
      ]);
      this.boards.set(boards);
      this.actors.set(actors);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : String(err));
      this.toast.error(this.error()!);
    } finally {
      this.loading.set(false);
    }
  }

  openBoard(board: BoardView): void {
    void this.router.navigate(['/boards', board.slug]);
  }

  onCreated(board: BoardView): void {
    void this.router.navigate(['/boards', board.slug]);
  }

  onKeydown(event: KeyboardEvent, board: BoardView): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.openBoard(board);
    }
  }
}

