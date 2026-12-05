import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  BoardView,
  RequestIdentity,
  TimelinesSyncReport,
  clampNotePosition,
} from '@lemon/boards-sdk';
import { BoardsRepository } from '../boards/boards.repository';
import { TimelinesIntegrationService, TimelinesNotePayload } from './timelines-integration.service';

const PAGE_SIZE = 200;
const MAX_PAGES = 100;
/** Incremental pull window; older edits are refreshed by the manual full re-scan. */
const SYNC_WINDOW_DAYS = 30;
/** Backfill ignores the incremental window and starts from the beginning of history. */
const FULL_HISTORY_FROM = '1970-01-01';
const MOSCOW_OFFSET = '+03:00';

/** Moscow `YYYY-MM-DD` for "today minus N days" — independent of the host timezone. */
function moscowDateKeyDaysAgo(days: number): string {
  const shifted = new Date(Date.now() + 3 * 60 * 60 * 1000);
  shifted.setUTCDate(shifted.getUTCDate() - days);
  return shifted.toISOString().slice(0, 10);
}

/** `dateKey` + `time` are stored by TimeLines in Moscow time; keep that contract explicit. */
function toOccurredAt(note: TimelinesNotePayload): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(note.dateKey || '')) return null;
  const time = /^\d{2}:\d{2}$/.test(note.time || '') ? note.time : '00:00';
  const date = new Date(`${note.dateKey}T${time}:00${MOSCOW_OFFSET}`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function asMedia(value: unknown): unknown[] {
  if (!Array.isArray(value)) return [];
  // Never persist base64 blobs: media must stay a Media Hub/URL reference (board invariant 6).
  return value.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const url = String((item as { url?: unknown }).url ?? '');
    return url.length > 0 && !url.startsWith('data:');
  });
}

/**
 * Pulls a TimeLine board into a `TIMELINE` board (mirror + local snapshot).
 *
 * Crude by design: one direction, no deletion tracking, no conflict resolution.
 * What is preserved is identity (`source_note_id`) and idempotency — a re-run never
 * duplicates entries, and unchanged rows are not rewritten.
 */
@Injectable()
export class TimelinesImportService {
  private readonly logger = new Logger(TimelinesImportService.name);

  constructor(
    private readonly repo: BoardsRepository,
    private readonly timelines: TimelinesIntegrationService,
  ) {}

  async sync(board: BoardView, identity: RequestIdentity): Promise<TimelinesSyncReport> {
    const report: TimelinesSyncReport = {
      boardSlug: board.slug,
      sourceBoardSlug: board.timelinesBoardSlug,
      imported: 0,
      updated: 0,
      skipped: 0,
      synced: false,
      backfill: false,
    };

    if (board.boardKind !== 'TIMELINE' || !board.timelinesBoardSlug) {
      report.error = 'Доска не привязана к TimeLine';
      return report;
    }

    report.backfill = !board.timelinesBackfilledAt;
    const fromDate = report.backfill ? FULL_HISTORY_FROM : moscowDateKeyDaysAgo(SYNC_WINDOW_DAYS);
    const sourceSlug = board.timelinesBoardSlug;
    const syncedAt = new Date().toISOString();
    let zIndex = await this.repo.maxZIndex(board.id);

    for (let page = 0; page < MAX_PAGES; page += 1) {
      const { notes, error } = await this.timelines.fetchSourceNotes(sourceSlug, identity, {
        fromDate,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      if (error) {
        report.error = error;
        await this.recordState(board, null, error);
        return report;
      }
      if (notes.length === 0) break;

      for (const note of notes) {
        if (!note?.id) {
          report.skipped += 1;
          continue;
        }
        const occurredAt = toOccurredAt(note) ?? note.createdAt ?? syncedAt;
        const position = clampNotePosition({
          x: 220 + (report.imported % 4) * 80,
          y: 220 + (report.imported % 8) * 70,
          boardWidth: board.width,
          boardHeight: board.height,
          noteWidth: 300,
        });
        const written = await this.repo.upsertSourceNote({
          id: `note-${randomUUID()}`,
          boardId: board.id,
          x: position.x,
          y: position.y,
          zIndex: zIndex + 1,
          width: 300,
          style: note.type === 'action' ? 'STICKY' : 'MESSAGE',
          actorId: note.actorId ?? null,
          actorName: note.actorName?.trim() || 'TimeLines',
          actorAvatar: note.actorAvatar ?? null,
          actorAccent: note.actorAccent ?? null,
          actorTitle: note.actorTitle ?? null,
          authorProfileId: note.authorProfileId ?? null,
          authorProfileName: note.authorProfileName ?? null,
          content: String(note.text ?? ''),
          statusEmoji: note.moodEmoji ?? null,
          tags: Array.isArray(note.tags) ? note.tags : [],
          media: asMedia(note.mediaAttachments).slice(0, 12),
          occurredAt,
          sourceNoteId: note.id,
          sourceSyncedAt: syncedAt,
          sourcePayload: {
            title: note.title ?? null,
            type: note.type ?? null,
            url: board.timelinesBoardUrl ?? null,
            subActor: note.subActorId
              ? {
                  id: note.subActorId,
                  name: note.subActorName ?? null,
                  avatar: note.subActorAvatar ?? null,
                  accent: note.subActorAccent ?? null,
                }
              : null,
            replyTo: note.replyToNoteId
              ? {
                  id: note.replyToNoteId,
                  authorName: note.replyToAuthorName ?? null,
                  snippet: note.replyToTextSnippet ?? null,
                }
              : null,
            crossRefs: Array.isArray(note.crossRefs) ? note.crossRefs : [],
            sourcePinned: Boolean(note.isPinned),
            visibility: note.visibility ?? null,
          },
          createdAt: note.createdAt ?? occurredAt,
        });

        if (!written) {
          report.skipped += 1;
          continue;
        }
        if (written.inserted) {
          zIndex += 1;
          report.imported += 1;
        } else {
          report.updated += 1;
        }
      }

      if (notes.length < PAGE_SIZE) break;
      if (page === MAX_PAGES - 1) {
        report.error = `Слишком много записей: обработано ${MAX_PAGES * PAGE_SIZE}`;
      }
    }

    report.synced = !report.error;
    await this.recordState(board, report.error ? null : syncedAt, report.error ?? null, report.backfill);
    if (report.error) this.logger.warn(`TimeLines sync for ${board.slug}: ${report.error}`);
    return report;
  }

  private async recordState(
    board: BoardView,
    syncedAt: string | null,
    error: string | null,
    backfill = false,
  ): Promise<void> {
    const fields: Record<string, unknown> = { timelines_sync_error: error };
    if (syncedAt) {
      fields.timelines_synced_at = syncedAt;
      if (backfill) fields.timelines_backfilled_at = syncedAt;
    }
    await this.repo.updateBoard(board.id, fields);
  }
}
