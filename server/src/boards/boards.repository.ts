import { Injectable } from '@nestjs/common';
import { BoardNoteFilters, BoardNoteMedia, BoardTodoItem } from '@lemon/boards-sdk';
import { DatabaseService } from '../database/database.service';
import { BoardMemberRow, BoardRow, NoteRow } from '../common/rows';

const BOARD_COLUMNS = new Set([
  'id', 'slug', 'title', 'description', 'width', 'height', 'style', 'privacy', 'allow_agents',
  'owner_profile_id', 'owner_profile_name', 'default_actor_id', 'tower_element',
  'seasons_stream_slug', 'seasons_feed_slug', 'seasons_enabled',
  'timelines_enabled', 'timelines_board_id', 'timelines_board_slug', 'timelines_board_url',
  'is_archived', 'is_default',
]);

const NOTE_COLUMNS = new Set([
  'id', 'board_id', 'x', 'y', 'z_index', 'width', 'style', 'actor_id', 'actor_name', 'actor_avatar',
  'actor_accent', 'actor_title', 'workstation_user', 'author_profile_id', 'author_profile_name',
  'content', 'status_emoji', 'accent_color', 'has_pin', 'is_pinned', 'pinned_at', 'tags',
  'link_title', 'link_url', 'media', 'todo_items', 'event_at', 'seasons_note_id', 'seasons_synced_at',
  'timelines_note_id', 'timelines_synced_at',
]);

function serialize(key: string, value: unknown): unknown {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (key === 'media' || key === 'todo_items' || key === 'style') {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  return value;
}

@Injectable()
export class BoardsRepository {
  constructor(private readonly db: DatabaseService) {}

  private get boardSelect(): string {
    return `SELECT b.*,
      (SELECT COUNT(*) FROM board_notes n WHERE n.board_id = b.id) AS notes_count,
      (SELECT COUNT(*) FROM board_notes n WHERE n.board_id = b.id AND n.is_pinned = TRUE) AS pinned_count
      FROM boards b`;
  }

  async listBoards(): Promise<BoardRow[]> {
    const res = await this.db.query<BoardRow>(`${this.boardSelect} ORDER BY b.is_default DESC, b.updated_at DESC`);
    return res.rows;
  }

  async findBoardBySlug(slug: string): Promise<BoardRow | null> {
    const res = await this.db.query<BoardRow>(`${this.boardSelect} WHERE b.slug = $1`, [slug]);
    return res.rows[0] ?? null;
  }

  async findBoardById(id: string): Promise<BoardRow | null> {
    const res = await this.db.query<BoardRow>(`${this.boardSelect} WHERE b.id = $1`, [id]);
    return res.rows[0] ?? null;
  }

  async slugExists(slug: string): Promise<boolean> {
    const res = await this.db.query<{ exists: boolean }>('SELECT EXISTS(SELECT 1 FROM boards WHERE slug = $1) AS exists', [slug]);
    return Boolean(res.rows[0]?.exists);
  }

  async loadMembers(boardId?: string): Promise<BoardMemberRow[]> {
    const res = boardId
      ? await this.db.query<BoardMemberRow>('SELECT * FROM board_members WHERE board_id = $1 ORDER BY created_at ASC', [boardId])
      : await this.db.query<BoardMemberRow>('SELECT * FROM board_members ORDER BY created_at ASC');
    return res.rows;
  }

  async createBoard(fields: Record<string, unknown>): Promise<BoardRow> {
    const entries = Object.entries(fields).filter(([key, value]) => BOARD_COLUMNS.has(key) && value !== undefined);
    const columns = entries.map(([key]) => key);
    const params = entries.map(([key, value]) => serialize(key, value) as unknown);
    const placeholders = columns.map((_, index) => `$${index + 1}`);
    const res = await this.db.query<BoardRow>(
      `INSERT INTO boards (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`,
      params,
    );
    return res.rows[0];
  }

  async updateBoard(id: string, fields: Record<string, unknown>): Promise<BoardRow | null> {
    const entries = Object.entries(fields).filter(([key, value]) => BOARD_COLUMNS.has(key) && key !== 'id' && value !== undefined);
    if (entries.length === 0) return this.findBoardById(id);
    const sets = entries.map(([key], index) => `${key} = $${index + 1}`);
    const values = entries.map(([key, value]) => serialize(key, value));
    const res = await this.db.query<BoardRow>(
      `UPDATE boards SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${values.length + 1} RETURNING *`,
      [...values, id],
    );
    return res.rows[0] ?? null;
  }

  async upsertMember(fields: {
    boardId: string;
    profileId: string;
    profileName?: string | null;
    profileType?: string;
    role?: string;
    canPost?: boolean;
    canPin?: boolean;
    addedByProfileId?: string | null;
  }): Promise<BoardMemberRow> {
    const res = await this.db.query<BoardMemberRow>(
      `INSERT INTO board_members (board_id, profile_id, profile_name, profile_type, role, can_post, can_pin, added_by_profile_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (board_id, profile_id) DO UPDATE SET
         profile_name = COALESCE(EXCLUDED.profile_name, board_members.profile_name),
         profile_type = EXCLUDED.profile_type,
         role = EXCLUDED.role,
         can_post = EXCLUDED.can_post,
         can_pin = EXCLUDED.can_pin
       RETURNING *`,
      [
        fields.boardId,
        fields.profileId,
        fields.profileName ?? null,
        fields.profileType ?? 'HUMAN',
        fields.role ?? 'MEMBER',
        fields.canPost ?? true,
        fields.canPin ?? true,
        fields.addedByProfileId ?? null,
      ],
    );
    return res.rows[0];
  }

  async removeMember(boardId: string, profileId: string): Promise<boolean> {
    const res = await this.db.query('DELETE FROM board_members WHERE board_id = $1 AND profile_id = $2', [boardId, profileId]);
    return (res.rowCount ?? 0) > 0;
  }

  async listNotes(boardId: string, filters: BoardNoteFilters = {}): Promise<NoteRow[]> {
    const res = await this.db.query<NoteRow>(
      `SELECT * FROM board_notes
       WHERE board_id = $1
         AND ($2::text IS NULL OR EXISTS (SELECT 1 FROM unnest(tags) AS t WHERE lower(t) = lower($2)))
         AND ($3::text IS NULL OR actor_id = $3)
         AND ($4::text IS NULL OR style = $4)
         AND ($5::boolean IS NOT TRUE OR is_pinned = TRUE)
         AND ($6::text IS NULL OR content ILIKE '%' || $6 || '%'
              OR EXISTS (SELECT 1 FROM unnest(tags) AS t WHERE t ILIKE '%' || $6 || '%'))
         AND ($7::text IS NULL OR workstation_user = $7)
       ORDER BY is_pinned DESC, pinned_at DESC NULLS LAST, z_index ASC, created_at ASC`,
      [
        boardId,
        filters.tag?.trim() || null,
        filters.actorId?.trim() || null,
        filters.style?.trim() || null,
        Boolean(filters.pinnedOnly),
        filters.search?.trim() || null,
        filters.workstationUser?.trim() || null,
      ],
    );
    return res.rows;
  }

  async findNoteById(id: string): Promise<NoteRow | null> {
    const res = await this.db.query<NoteRow>('SELECT * FROM board_notes WHERE id = $1', [id]);
    return res.rows[0] ?? null;
  }

  async maxZIndex(boardId: string): Promise<number> {
    const res = await this.db.query<{ max: number | null }>(
      'SELECT MAX(z_index) AS max FROM board_notes WHERE board_id = $1',
      [boardId],
    );
    return Number(res.rows[0]?.max ?? 0);
  }

  async createNote(fields: Record<string, unknown>): Promise<NoteRow> {
    const entries = Object.entries(fields).filter(([key, value]) => NOTE_COLUMNS.has(key) && value !== undefined);
    const columns = entries.map(([key]) => key);
    const values = entries.map(([key, value]) => serialize(key, value));
    const placeholders = columns.map((_, index) => `$${index + 1}`);
    const res = await this.db.query<NoteRow>(
      `INSERT INTO board_notes (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`,
      values,
    );
    return res.rows[0];
  }

  async updateNote(id: string, fields: Record<string, unknown>): Promise<NoteRow | null> {
    const entries = Object.entries(fields).filter(([key, value]) => NOTE_COLUMNS.has(key) && key !== 'id' && value !== undefined);
    if (entries.length === 0) return this.findNoteById(id);
    const sets = entries.map(([key], index) => `${key} = $${index + 1}`);
    const values = entries.map(([key, value]) => serialize(key, value));
    const res = await this.db.query<NoteRow>(
      `UPDATE board_notes SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${values.length + 1} RETURNING *`,
      [...values, id],
    );
    return res.rows[0] ?? null;
  }

  async deleteNote(id: string): Promise<boolean> {
    const res = await this.db.query('DELETE FROM board_notes WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async countBoards(): Promise<number> {
    const res = await this.db.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM boards');
    return Number(res.rows[0]?.count ?? 0);
  }

  async recordSeasonsSync(noteId: string, seasonsNoteId: string): Promise<void> {
    await this.db.query(
      'UPDATE board_notes SET seasons_note_id = $2, seasons_synced_at = NOW() WHERE id = $1',
      [noteId, seasonsNoteId],
    );
  }

  async recordTimelinesSync(noteId: string, timelinesNoteId: string): Promise<void> {
    await this.db.query(
      'UPDATE board_notes SET timelines_note_id = $2, timelines_synced_at = NOW() WHERE id = $1',
      [noteId, timelinesNoteId],
    );
  }
}

export type NoteMediaPayload = BoardNoteMedia[];
export type NoteTodoPayload = BoardTodoItem[];

