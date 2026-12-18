import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import {
  NoteMediaAttachmentInput,
  NoteTodoItem,
  SeasonsApiClient,
  SeasonsCombinatorBridge,
  computeTodoStats,
} from '@lemon/seasons-neurons';
import {
  BOARDS_SEASONS_STREAM_SLUG,
  BoardNoteView,
  BoardView,
  SeasonsSyncResult,
  buildNoteExternalId,
} from '@lemon/boards-sdk';

const SYNC_TIMEOUT_MS = 3500;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`timeout after ${ms}ms`)), ms)),
  ]);
}

function noteTitle(note: BoardNoteView): string {
  const firstLine = (note.content || '')
    .split('\n')
    .map((line) => line.replace(/[*_`#>]/g, '').trim())
    .find(Boolean);
  return (firstLine || `${note.style} · ${note.actorName}`).slice(0, 90);
}

@Injectable()
export class SeasonsIntegrationService implements OnModuleDestroy {
  private readonly logger = new Logger(SeasonsIntegrationService.name);
  public readonly baseUrl: string;
  /** Browser URL of the feed-app (API and UI live on different ports). */
  public readonly webUrl: string;
  private readonly token: string;
  private readonly client: SeasonsApiClient;
  private readonly bridge: SeasonsCombinatorBridge;
  private readonly ensuredFeeds = new Set<string>();
  private lastSyncedAt: string | null = null;

  constructor() {
    this.baseUrl = (process.env.LEMON_SEASONS_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
    this.webUrl = (process.env.LEMON_SEASONS_WEB_URL || 'http://127.0.0.1:5180').replace(/\/+$/, '');
    this.token =
      process.env.LEMON_SEASONS_TOKEN ||
      process.env.ADMIN_TOKEN ||
      'lenta_adm_master_permanent_7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c';
    this.client = new SeasonsApiClient({ baseUrl: this.baseUrl, token: this.token });
    this.bridge = new SeasonsCombinatorBridge({
      seasons: this.client,
      defaultStreamSlug: BOARDS_SEASONS_STREAM_SLUG,
      defaultPrivacy: 'private',
      bestEffortTelemetry: true,
    });
  }

  onModuleDestroy(): void {
    this.bridge.destroy();
  }

  async getStatus(feedSlug?: string): Promise<{
    connected: boolean;
    baseUrl: string;
    webUrl: string;
    streamSlug: string;
    feedSlug?: string;
    lastSyncedAt: string | null;
    error?: string;
  }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/health`, { signal: AbortSignal.timeout(8000) });
      return {
        connected: res.ok,
        baseUrl: this.baseUrl,
        webUrl: this.webUrl,
        streamSlug: BOARDS_SEASONS_STREAM_SLUG,
        feedSlug,
        lastSyncedAt: this.lastSyncedAt,
      };
    } catch (err) {
      return {
        connected: false,
        baseUrl: this.baseUrl,
        webUrl: this.webUrl,
        streamSlug: BOARDS_SEASONS_STREAM_SLUG,
        feedSlug,
        lastSyncedAt: this.lastSyncedAt,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async ensureBoardFeed(board: BoardView): Promise<void> {
    if (this.ensuredFeeds.has(board.seasonsFeedSlug)) return;
    await this.bridge.ensureTopology({
      streamSlug: BOARDS_SEASONS_STREAM_SLUG,
      streamTitle: 'Lemon Boards',
      streamIcon: '📌',
      streamColor: '#630ED4',
      privacy: board.privacy === 'PUBLIC' ? 'public' : 'private',
      feeds: [
        {
          slug: board.seasonsFeedSlug,
          title: `${board.title} · Lemon Boards`,
          description: board.description || `Заметки доски «${board.title}»`,
          icon: '📌',
          color: board.style.accent,
          hashtags: ['lemon-boards', board.slug],
        },
      ],
    });
    this.ensuredFeeds.add(board.seasonsFeedSlug);
  }

  /** Best-effort projection of a board note into the bound Lemon Seasons feed. */
  async syncNote(board: BoardView, note: BoardNoteView): Promise<SeasonsSyncResult> {
    const feedSlug = board.seasonsFeedSlug;
    try {
      await withTimeout(this.ensureBoardFeed(board), SYNC_TIMEOUT_MS);
      const todoList: NoteTodoItem[] = note.todoItems.map((item) => ({
        id: item.id,
        title: item.title,
        completed: item.completed,
        priority: item.priority,
        scope: 'PROJECT',
        author: note.actorName,
        createdAt: item.createdAt,
        completedAt: item.completedAt,
      }));
      const images: NoteMediaAttachmentInput[] = note.media
        .filter((item) => item.kind === 'IMAGE')
        .map((item, index) => ({
          url: item.url,
          thumbnailUrl: item.thumbnailUrl ?? item.url,
          filename: item.filename ?? undefined,
          mimeType: item.mimeType ?? undefined,
          sizeBytes: item.sizeBytes ?? undefined,
          caption: item.caption ?? undefined,
          alt: item.caption ?? undefined,
          isMain: index === 0,
          mediaAssetId: item.mediaAssetId ?? undefined,
        }));
      const mediaAssetIds = note.media
        .map((item) => item.mediaAssetId)
        .filter((value): value is string => Boolean(value));

      const result = await withTimeout(
        this.bridge.ingestNote({
          externalId: buildNoteExternalId(board.id, note.id),
          title: noteTitle(note),
          content: this.renderContent(board, note),
          summary: `${board.title} · ${note.style} · ${note.actorName}${note.workstationUser ? ` · ${note.workstationUser}` : ''}`,
          type: todoList.length > 0 ? 'PERIOD' : 'SINGLE',
          status: 'PUBLISHED',
          privacy: board.privacy === 'PUBLIC' ? 'public' : 'private',
          streamSlug: BOARDS_SEASONS_STREAM_SLUG,
          feedSlug,
          icon: note.statusEmoji || (note.isPinned ? '📌' : '🗒️'),
          author: note.actorName,
          tags: Array.from(new Set(['lemon-boards', board.slug, ...note.tags])),
          origin: 'LEMON_BOARDS',
          todoList: todoList.length > 0 ? todoList : undefined,
          images: images.length > 0 ? images : undefined,
          mediaAssetIds: mediaAssetIds.length > 0 ? mediaAssetIds : undefined,
          metadata: {
            boardId: board.id,
            boardSlug: board.slug,
            noteId: note.id,
            style: note.style,
            x: note.x,
            y: note.y,
            zIndex: note.zIndex,
            actorId: note.actorId,
            actorName: note.actorName,
            actorTitle: note.actorTitle,
            workstationUser: note.workstationUser,
            isPinned: note.isPinned,
            privacy: board.privacy,
            allowAgents: board.allowAgents,
            linkUrl: note.linkUrl,
            eventAt: note.eventAt,
            todoStats: computeTodoStats(todoList),
            mediaCount: note.media.length,
          },
        }),
        SYNC_TIMEOUT_MS,
      );
      this.lastSyncedAt = new Date().toISOString();
      return { synced: true, noteId: result.noteId, feedSlug };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.debug(`Seasons sync skipped for note ${note.id}: ${message}`);
      return { synced: false, noteId: null, feedSlug, error: message };
    }
  }

  async deleteNote(note: BoardNoteView): Promise<{ deleted: boolean; error?: string }> {
    if (!note.seasonsNoteId) return { deleted: false };
    try {
      await withTimeout(this.client.deleteNote(note.seasonsNoteId), SYNC_TIMEOUT_MS);
      return { deleted: true };
    } catch (err) {
      return { deleted: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** Best-effort forward of a character reaction/like event to Lemon Seasons (uses actorId + noteText). */
  async syncNoteLike(
    seasonsNoteId: string | null | undefined,
    input: { actorId: string; reactionEmoji?: string | null; noteText?: string | null },
  ): Promise<{ synced: boolean; seasonsLikeId: string | null }> {
    if (!seasonsNoteId) return { synced: false, seasonsLikeId: null };
    const emoji = input.reactionEmoji?.trim();
    const decoratedText =
      emoji && emoji !== '❤️'
        ? `[${emoji}] ${input.noteText ?? ''}`.trim()
        : (input.noteText ?? undefined);
    try {
      const res = await fetch(
        `${this.baseUrl}/api/v1/notes/${encodeURIComponent(seasonsNoteId)}/likes`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.token}`,
          },
          body: JSON.stringify({
            actorId: input.actorId,
            ...(decoratedText ? { noteText: decoratedText } : {}),
          }),
          signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
        },
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { like?: { id?: string } };
      return { synced: true, seasonsLikeId: data?.like?.id ?? null };
    } catch (err) {
      this.logger.debug(`Seasons like sync skipped for ${seasonsNoteId}: ${err instanceof Error ? err.message : String(err)}`);
      return { synced: false, seasonsLikeId: null };
    }
  }

  /** Best-effort removal of a like event in Lemon Seasons. */
  async removeNoteLike(
    seasonsNoteId: string | null | undefined,
    seasonsLikeId: string | null | undefined,
  ): Promise<boolean> {
    if (!seasonsNoteId || !seasonsLikeId) return false;
    try {
      const res = await fetch(
        `${this.baseUrl}/api/v1/notes/${encodeURIComponent(seasonsNoteId)}/likes/${encodeURIComponent(seasonsLikeId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${this.token}` },
          signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
        },
      );
      return res.ok;
    } catch (err) {
      this.logger.debug(
        `Seasons like remove skipped for ${seasonsNoteId}/${seasonsLikeId}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return false;
    }
  }

  async syncBoard(board: BoardView, notes: BoardNoteView[]): Promise<{ synced: number; failed: number; feedSlug: string }> {
    let synced = 0;
    let failed = 0;
    for (const note of notes) {
      const result = await this.syncNote(board, note);
      if (result.synced) synced += 1;
      else failed += 1;
    }
    return { synced, failed, feedSlug: board.seasonsFeedSlug };
  }

  private renderContent(board: BoardView, note: BoardNoteView): string {
    const lines: string[] = [];
    if (note.content.trim()) lines.push(note.content.trim());
    const meta = [
      `**Доска**: ${board.title} (\`/${board.slug}\`)`,
      `**Стиль**: \`${note.style}\``,
      note.workstationUser ? `**Рабочая станция**: \`${note.workstationUser}\`` : null,
      note.linkUrl ? `**Ссылка**: [${note.linkTitle || note.linkUrl}](${note.linkUrl})` : null,
      note.media.length > 0 ? `**Медиа**: ${note.media.length}` : null,
    ].filter((line): line is string => Boolean(line));
    if (meta.length > 0) lines.push('', ...meta.map((line) => `- ${line}`));
    if (note.tags.length > 0) lines.push('', note.tags.map((tag) => `#${tag}`).join(' '));
    return lines.join('\n');
  }
}
