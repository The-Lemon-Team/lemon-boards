import { Injectable, Logger } from '@nestjs/common';
import {
  BoardNoteView,
  BoardView,
  buildTimelinesBoardUrl,
} from '@lemon/boards-sdk';

const SYNC_TIMEOUT_MS = 4500;

interface TimelinesBoardRef {
  id: string;
  slug: string;
  title?: string;
}

interface TimelinesBoardResponse {
  id?: string;
  slug?: string;
  board?: TimelinesBoardRef;
  boards?: TimelinesBoardRef[];
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`timeout after ${ms}ms`)), ms)),
  ]);
}

function noteHeadline(note: BoardNoteView): string {
  const firstLine = (note.content || '')
    .split('\n')
    .map((line) => line.replace(/[*_`#>]/g, '').trim())
    .find(Boolean);
  return (firstLine || `${note.style} · ${note.actorName}`).slice(0, 90);
}

/**
 * Best-effort bridge from a Board to a Lemon Universe TimeLine board.
 *
 * A Board may be standalone, Seasons-only, TimeLines-only, or TimeLines+Seasons.
 * In the pass-through mode TimeLines already owns the Seasons projection, so
 * Boards must not create a duplicate Seasons note.
 */
@Injectable()
export class TimelinesIntegrationService {
  private readonly logger = new Logger(TimelinesIntegrationService.name);
  /** API endpoint used for board/note calls. */
  readonly baseUrl: string;
  /** Browser URL of the Angular TimeLines app (API and UI live on different ports). */
  readonly webUrl: string;

  constructor() {
    this.baseUrl = (process.env.LEMON_TIMELINES_URL || 'http://127.0.0.1:3010').replace(/\/+$/, '');
    this.webUrl = (process.env.LEMON_TIMELINES_WEB_URL || 'http://127.0.0.1:4210').replace(/\/+$/, '');
  }

  async getStatus(board: BoardView): Promise<{
    connected: boolean;
    baseUrl: string;
    webUrl: string;
    boardId: string | null;
    boardSlug: string | null;
    url: string | null;
    error?: string;
  }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/health`, { signal: AbortSignal.timeout(3000) });
      return {
        connected: res.ok,
        baseUrl: this.baseUrl,
        webUrl: this.webUrl,
        boardId: board.timelinesBoardId,
        boardSlug: board.timelinesBoardSlug,
        url: board.timelinesBoardUrl ?? buildTimelinesBoardUrl(this.webUrl, board.timelinesBoardSlug),
      };
    } catch (err) {
      return {
        connected: false,
        baseUrl: this.baseUrl,
        webUrl: this.webUrl,
        boardId: board.timelinesBoardId,
        boardSlug: board.timelinesBoardSlug,
        url: board.timelinesBoardUrl ?? buildTimelinesBoardUrl(this.webUrl, board.timelinesBoardSlug),
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /** Idempotently finds or creates the linked TimeLine board and returns its refs. */
  async ensureBoard(board: BoardView): Promise<{ boardId: string; boardSlug: string; url: string } | null> {
    if (board.timelinesBoardSlug) {
      return {
        boardId: board.timelinesBoardId ?? board.timelinesBoardSlug,
        boardSlug: board.timelinesBoardSlug,
        url: board.timelinesBoardUrl ?? buildTimelinesBoardUrl(this.webUrl, board.timelinesBoardSlug) ?? '',
      };
    }

    const headers = this.headers(board);
    const wantedSlug = `boards-${board.slug}`.slice(0, 64);

    try {
      const list = await withTimeout(
        fetch(`${this.baseUrl}/api/timelines/boards?includeArchived=true`, {
          headers,
          signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
        }),
        SYNC_TIMEOUT_MS,
      );
      if (list.ok) {
        const payload = (await list.json()) as TimelinesBoardResponse | TimelinesBoardRef[];
        const boards = Array.isArray(payload) ? payload : payload.boards ?? [];
        const existing = boards.find((item) => item.slug === wantedSlug);
        if (existing?.slug) {
          return {
            boardId: existing.id || existing.slug,
            boardSlug: existing.slug,
            url: buildTimelinesBoardUrl(this.webUrl, existing.slug) ?? '',
          };
        }
      }

      const response = await withTimeout(
        fetch(`${this.baseUrl}/api/timelines/boards`, {
          method: 'POST',
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify({
            slug: wantedSlug,
            title: `${board.title} · Lemon Boards`,
            description: board.description || `Зеркало доски «${board.title}» в TimeLines`,
            hashtags: ['lemon-boards', board.slug],
            icon: 'view_timeline',
            boardKind: 'CUSTOM_PROJECT',
            boardMode: 'TIMELINE',
            privacy: board.privacy,
            allowAgents: board.allowAgents,
            ownerProfileId: board.ownerProfileId,
            defaultActorId: board.defaultActorId ?? undefined,
            seasonsStreamSlug: board.seasonsStreamSlug,
            seasonsFeedSlug: board.seasonsFeedSlug,
          }),
          signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
        }),
        SYNC_TIMEOUT_MS,
      );

      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        this.logger.warn(`TimeLines board link failed (${response.status}): ${detail.slice(0, 300)}`);
        return null;
      }

      const payload = (await response.json()) as TimelinesBoardResponse & TimelinesBoardRef;
      const ref = payload.board ?? payload;
      const boardSlug = ref.slug || wantedSlug;
      const boardId = ref.id || boardSlug;
      return {
        boardId,
        boardSlug,
        url: buildTimelinesBoardUrl(this.webUrl, boardSlug) ?? '',
      };
    } catch (err) {
      this.logger.warn(`TimeLines board link skipped: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  }

  /** Best-effort projection of a board note into the linked TimeLine board. */
  async syncNote(
    board: BoardView,
    note: BoardNoteView,
  ): Promise<{ synced: boolean; noteId: string | null; error?: string }> {
    const target = await this.ensureBoard(board);
    if (!target) return { synced: false, noteId: null, error: 'TimeLines board is not linked' };

    try {
      const mediaAssetIds = note.media
        .map((item) => item.mediaAssetId)
        .filter((value): value is string => Boolean(value));
      const response = await withTimeout(
        fetch(`${this.baseUrl}/api/timelines/notes`, {
          method: 'POST',
          headers: { ...this.headers(board), 'content-type': 'application/json' },
          body: JSON.stringify({
            boardId: target.boardId,
            title: noteHeadline(note),
            text: note.content || noteHeadline(note),
            type: note.todoItems.length > 0 ? 'action' : 'thought',
            actorId: note.actorId ?? undefined,
            actorName: note.actorName,
            actorAvatar: note.actorAvatar ?? undefined,
            actorAccent: note.actorAccent ?? undefined,
            actorTitle: note.actorTitle ?? undefined,
            authorProfileId: note.authorProfileId ?? undefined,
            authorProfileName: note.authorProfileName ?? undefined,
            moodEmoji: note.statusEmoji ?? undefined,
            tags: Array.from(new Set(['lemon-boards', board.slug, ...note.tags])),
            mediaAssetIds: mediaAssetIds.length > 0 ? mediaAssetIds : undefined,
          }),
          signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
        }),
        SYNC_TIMEOUT_MS,
      );

      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        this.logger.debug(`TimeLines sync skipped for note ${note.id} (${response.status}): ${detail.slice(0, 240)}`);
        return { synced: false, noteId: null, error: `HTTP ${response.status}` };
      }

      const payload = (await response.json()) as { id?: string; note?: { id?: string } };
      const noteId = payload.note?.id ?? payload.id ?? null;
      return { synced: true, noteId };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.debug(`TimeLines sync skipped for note ${note.id}: ${message}`);
      return { synced: false, noteId: null, error: message };
    }
  }

  async deleteNote(board: BoardView, note: BoardNoteView): Promise<{ deleted: boolean; error?: string }> {
    if (!note.timelinesNoteId) return { deleted: false };
    try {
      const res = await withTimeout(
        fetch(`${this.baseUrl}/api/timelines/notes/${encodeURIComponent(note.timelinesNoteId)}`, {
          method: 'DELETE',
          headers: this.headers(board),
          signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
        }),
        SYNC_TIMEOUT_MS,
      );
      return { deleted: res.ok, error: res.ok ? undefined : `HTTP ${res.status}` };
    } catch (err) {
      return { deleted: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  private headers(board: Pick<BoardView, 'ownerProfileId' | 'ownerProfileName'>): Record<string, string> {
    const headers: Record<string, string> = {
      'x-profile-id': board.ownerProfileId,
      'x-profile-type': 'HUMAN',
    };
    if (board.ownerProfileName) {
      headers['x-profile-name'] = encodeURIComponent(board.ownerProfileName);
    }
    return headers;
  }
}
