import { Injectable } from '@nestjs/common';
import {
  BoardNoteFilters,
  BoardNoteMedia,
  BoardNoteSort,
  BoardTodoItem,
  NoteLikeActorPreview,
  NoteLikeActorSnapshot,
  NoteReactionSummary,
  buildCommentSnippet,
  classifyLikeCadence,
  normalizeEmotionEmoji,
  normalizeReactionEmoji,
} from '@lemon/boards-sdk';
import { DatabaseService } from '../database/database.service';
import {
  BoardFolderRow,
  BoardMemberRow,
  BoardRow,
  CommentReactionRow,
  CrossLinkRow,
  NoteCommentRow,
  NoteLikeRow,
  NoteRow,
  parseJsonObject,
  toIso,
} from '../common/rows';

const BOARD_COLUMNS = new Set([
  'id', 'slug', 'title', 'description', 'folder_id', 'width', 'height', 'style', 'privacy', 'allow_agents',
  'owner_profile_id', 'owner_profile_name', 'default_actor_id', 'tower_element',
  'seasons_stream_slug', 'seasons_feed_slug', 'seasons_enabled', 'board_kind',
  'board_mode', 'semantic_kind', 'hashtags', 'vibe_id', 'timeline_appearance', 'filter_presets', 'desktop_config', 'simple_boards', 'attachments', 'flow_id',
  'timelines_enabled', 'timelines_board_id', 'timelines_board_slug', 'timelines_board_url',
  'timelines_link', 'timelines_synced_at', 'timelines_backfilled_at', 'timelines_sync_error',
  'is_archived', 'is_default', 'created_at', 'updated_at',
]);

const NOTE_COLUMNS = new Set([
  'id', 'board_id', 'x', 'y', 'z_index', 'width', 'style', 'title', 'semantic_type', 'mood_emoji',
  'date_key', 'time', 'time_minutes', 'actor_id', 'actor_name', 'actor_avatar',
  'actor_accent', 'actor_title', 'sub_actor_id', 'sub_actor_name', 'sub_actor_avatar',
  'workstation_user', 'author_profile_id', 'author_profile_name',
  'content', 'status_emoji', 'accent_color', 'has_pin', 'is_pinned', 'pinned_at',
  'is_favorite', 'favorited_at', 'is_pinned_to_hero',
  'likes_count', 'liked_days_count', 'like_span_days', 'first_liked_at', 'last_liked_at', 'like_cadence', 'like_actors_preview', 'reactions_summary',
  'comments_count', 'last_comment_at', 'comments_preview',
  'tags',
  'link_title', 'link_url', 'media', 'todo_items', 'event_at',
  'reply_to_note_id', 'reply_to_author_name', 'reply_to_text_snippet',
  'weather', 'world_moment', 'shared_with_group', 'external_ref',
  'seasons_note_id', 'seasons_synced_at',
  'timelines_note_id', 'timelines_synced_at', 'source_note_id', 'occurred_at', 'source_synced_at',
  'source_payload', 'hidden_at', 'deleted_at', 'created_at', 'updated_at',
]);

function serialize(key: string, value: unknown): unknown {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (
    key === 'media' ||
    key === 'todo_items' ||
    key === 'style' ||
    key === 'source_payload' ||
    key === 'timeline_appearance' ||
    key === 'filter_presets' ||
    key === 'desktop_config' ||
    key === 'simple_boards' ||
    key === 'attachments' ||
    key === 'weather' ||
    key === 'world_moment' ||
    key === 'like_actors_preview' ||
    key === 'reactions_summary' ||
    key === 'comments_preview'
  ) {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  return value;
}

@Injectable()
export class BoardsRepository {
  constructor(private readonly db: DatabaseService) {}

  private get boardSelect(): string {
    return `SELECT b.*,
      fld.name AS folder_name,
      fld.icon AS folder_icon,
      fld.color AS folder_color,
      COALESCE(
        ARRAY(
          SELECT bfi.folder_id
          FROM board_folder_items bfi
          JOIN board_folders f2 ON f2.id = bfi.folder_id
          WHERE bfi.board_id = b.id
          ORDER BY f2.sort_order ASC, f2.name ASC, bfi.created_at ASC
        ),
        '{}'::text[]
      ) AS folder_ids,
      COALESCE(
        (
          SELECT json_agg(
            json_build_object('id', f2.id, 'name', f2.name, 'icon', f2.icon, 'color', f2.color)
            ORDER BY f2.sort_order ASC, f2.name ASC, bfi.created_at ASC
          )
          FROM board_folder_items bfi
          JOIN board_folders f2 ON f2.id = bfi.folder_id
          WHERE bfi.board_id = b.id
        ),
        '[]'::json
      ) AS folders_json,
      (bf.profile_id IS NOT NULL) AS is_favorite,
      bf.created_at AS favorited_at,
      (SELECT COUNT(*) FROM board_notes n WHERE n.board_id = b.id AND n.hidden_at IS NULL AND n.deleted_at IS NULL) AS notes_count,
      (SELECT COUNT(*) FROM board_notes n WHERE n.board_id = b.id AND n.is_pinned = TRUE AND n.hidden_at IS NULL AND n.deleted_at IS NULL) AS pinned_count,
      (SELECT COUNT(*) FROM board_notes n WHERE n.board_id = b.id AND n.is_favorite = TRUE AND n.hidden_at IS NULL AND n.deleted_at IS NULL) AS favorite_count
      FROM boards b
      LEFT JOIN board_folders fld ON fld.id = b.folder_id
      LEFT JOIN board_favorites bf ON bf.board_id = b.id AND bf.profile_id = $1::text`;
  }

  async listBoards(profileId?: string | null): Promise<BoardRow[]> {
    const res = await this.db.query<BoardRow>(
      `${this.boardSelect} ORDER BY (bf.profile_id IS NOT NULL) DESC, bf.created_at DESC NULLS LAST, b.is_default DESC, b.updated_at DESC`,
      [profileId ?? null],
    );
    return res.rows;
  }

  async findBoardBySlug(slug: string, profileId?: string | null): Promise<BoardRow | null> {
    const res = await this.db.query<BoardRow>(`${this.boardSelect} WHERE b.slug = $2`, [profileId ?? null, slug]);
    return res.rows[0] ?? null;
  }

  async findBoardById(id: string, profileId?: string | null): Promise<BoardRow | null> {
    const res = await this.db.query<BoardRow>(`${this.boardSelect} WHERE b.id = $2`, [profileId ?? null, id]);
    return res.rows[0] ?? null;
  }

  async setBoardFavorite(boardId: string, profileId: string, favorite: boolean): Promise<void> {
    if (favorite) {
      await this.db.query(
        `INSERT INTO board_favorites (board_id, profile_id)
         VALUES ($1, $2)
         ON CONFLICT (board_id, profile_id) DO NOTHING`,
        [boardId, profileId],
      );
      return;
    }
    await this.db.query('DELETE FROM board_favorites WHERE board_id = $1 AND profile_id = $2', [boardId, profileId]);
  }

  async slugExists(slug: string): Promise<boolean> {
    const res = await this.db.query<{ exists: boolean }>('SELECT EXISTS(SELECT 1 FROM boards WHERE slug = $1) AS exists', [slug]);
    return Boolean(res.rows[0]?.exists);
  }

  /* ─────────────────────────── Board folders ─────────────────────────── */

  async listFolders(): Promise<BoardFolderRow[]> {
    const res = await this.db.query<BoardFolderRow>(
      `SELECT f.*,
              (
                SELECT COUNT(DISTINCT b.id)
                FROM boards b
                LEFT JOIN board_folder_items bfi ON bfi.board_id = b.id AND bfi.folder_id = f.id
                WHERE b.is_archived = FALSE
                  AND (b.folder_id = f.id OR bfi.folder_id IS NOT NULL)
              ) AS boards_count
       FROM board_folders f
       ORDER BY f.sort_order ASC, f.name ASC, f.created_at ASC`,
    );
    return res.rows;
  }

  async findFolderById(id: string): Promise<BoardFolderRow | null> {
    const res = await this.db.query<BoardFolderRow>(
      `SELECT f.*,
              (
                SELECT COUNT(DISTINCT b.id)
                FROM boards b
                LEFT JOIN board_folder_items bfi ON bfi.board_id = b.id AND bfi.folder_id = f.id
                WHERE b.is_archived = FALSE
                  AND (b.folder_id = f.id OR bfi.folder_id IS NOT NULL)
              ) AS boards_count
       FROM board_folders f
       WHERE f.id = $1`,
      [id],
    );
    return res.rows[0] ?? null;
  }

  async findFolderBySlug(slug: string): Promise<BoardFolderRow | null> {
    const res = await this.db.query<BoardFolderRow>(
      `SELECT f.*,
              (
                SELECT COUNT(DISTINCT b.id)
                FROM boards b
                LEFT JOIN board_folder_items bfi ON bfi.board_id = b.id AND bfi.folder_id = f.id
                WHERE b.is_archived = FALSE
                  AND (b.folder_id = f.id OR bfi.folder_id IS NOT NULL)
              ) AS boards_count
       FROM board_folders f
       WHERE f.slug = $1`,
      [slug],
    );
    return res.rows[0] ?? null;
  }

  async setBoardFolders(boardId: string, folderIds: string[]): Promise<void> {
    await this.db.query('DELETE FROM board_folder_items WHERE board_id = $1', [boardId]);
    for (const folderId of folderIds) {
      await this.db.query(
        `INSERT INTO board_folder_items (board_id, folder_id)
         VALUES ($1, $2)
         ON CONFLICT (board_id, folder_id) DO NOTHING`,
        [boardId, folderId],
      );
    }
    await this.db.query(
      'UPDATE boards SET folder_id = $2, updated_at = NOW() WHERE id = $1',
      [boardId, folderIds[0] ?? null],
    );
  }

  async folderSlugExists(slug: string): Promise<boolean> {
    const res = await this.db.query<{ exists: boolean }>(
      'SELECT EXISTS(SELECT 1 FROM board_folders WHERE slug = $1) AS exists',
      [slug],
    );
    return Boolean(res.rows[0]?.exists);
  }

  async createFolder(fields: {
    id: string;
    slug: string;
    name: string;
    icon: string;
    color: string;
    sortOrder: number;
    ownerProfileId: string | null;
  }): Promise<BoardFolderRow> {
    const res = await this.db.query<BoardFolderRow>(
      `INSERT INTO board_folders (id, slug, name, icon, color, sort_order, owner_profile_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *, 0::bigint AS boards_count`,
      [
        fields.id,
        fields.slug,
        fields.name,
        fields.icon,
        fields.color,
        fields.sortOrder,
        fields.ownerProfileId,
      ],
    );
    return res.rows[0];
  }

  async updateFolder(
    id: string,
    fields: { name?: string; icon?: string; color?: string; sort_order?: number },
  ): Promise<BoardFolderRow | null> {
    const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
    if (entries.length === 0) return this.findFolderById(id);
    const sets = entries.map(([key], idx) => `${key} = $${idx + 1}`);
    const values = entries.map(([, value]) => value);
    const res = await this.db.query<{ id: string }>(
      `UPDATE board_folders SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${values.length + 1} RETURNING id`,
      [...values, id],
    );
    if (!res.rows[0]) return null;
    return this.findFolderById(id);
  }

  async deleteFolder(id: string): Promise<boolean> {
    const res = await this.db.query('DELETE FROM board_folders WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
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

  async updateBoard(id: string, fields: Record<string, unknown>, profileId?: string | null): Promise<BoardRow | null> {
    const entries = Object.entries(fields).filter(([key, value]) => BOARD_COLUMNS.has(key) && key !== 'id' && value !== undefined);
    if (entries.length === 0) return this.findBoardById(id, profileId);
    const sets = entries.map(([key], index) => `${key} = $${index + 1}`);
    const values = entries.map(([key, value]) => serialize(key, value));
    const res = await this.db.query<BoardRow>(
      `UPDATE boards SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${values.length + 1} RETURNING id`,
      [...values, id],
    );
    if (!res.rows[0]) return null;
    return this.findBoardById(id, profileId);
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

  private buildNoteFilterArgs(boardId: string, filters: BoardNoteFilters = {}): Array<string | number | boolean | null> {
    const minLikes =
      Number.isFinite(filters.minLikes) && Number(filters.minLikes) > 0
        ? Math.floor(Number(filters.minLikes))
        : null;
    return [
      boardId,
      filters.tag?.trim() || null,
      filters.actorId?.trim() || null,
      filters.style?.trim() || null,
      Boolean(filters.pinnedOnly),
      filters.search?.trim() || null,
      filters.workstationUser?.trim() || null,
      Boolean(filters.includeHidden),
      Boolean(filters.favoriteOnly),
      filters.dateKey?.trim() || null,
      filters.fromDate?.trim() || null,
      filters.toDate?.trim() || null,
      filters.simpleBoardId?.trim() || null,
      minLikes,
      filters.likeCadence?.trim() || null,
      filters.likedByActorId?.trim() || null,
      filters.likedFromDate?.trim() || null,
      filters.likedToDate?.trim() || null,
      filters.reactionEmoji?.trim() ? normalizeReactionEmoji(filters.reactionEmoji) : null,
    ];
  }

  private static readonly NOTES_WHERE_SQL = `
    WHERE board_id = $1
      AND deleted_at IS NULL
      AND ($2::text IS NULL OR EXISTS (SELECT 1 FROM unnest(tags) AS t WHERE lower(t) = lower($2)))
      AND ($3::text IS NULL OR actor_id = $3)
      AND ($4::text IS NULL OR style = $4)
      AND ($5::boolean IS NOT TRUE OR is_pinned = TRUE)
      AND ($6::text IS NULL OR content ILIKE '%' || $6 || '%'
           OR COALESCE(title, '') ILIKE '%' || $6 || '%'
           OR EXISTS (SELECT 1 FROM unnest(tags) AS t WHERE t ILIKE '%' || $6 || '%'))
      AND ($7::text IS NULL OR workstation_user = $7)
      AND ($8::boolean IS TRUE OR hidden_at IS NULL)
      AND ($9::boolean IS NOT TRUE OR is_favorite = TRUE)
      AND ($10::text IS NULL OR date_key = $10)
      AND ($11::text IS NULL OR date_key >= $11)
      AND ($12::text IS NULL OR date_key <= $12)
      AND ($13::text IS NULL OR EXISTS (
        SELECT 1
        FROM boards b_sb,
             jsonb_array_elements(COALESCE(b_sb.simple_boards, '[]'::jsonb)) AS sb_tab
        WHERE b_sb.id = board_notes.board_id
          AND sb_tab->>'id' = $13
          AND COALESCE(sb_tab->'pinnedNoteIds', '[]'::jsonb) ? board_notes.id
      ))
      AND ($14::int IS NULL OR likes_count >= $14)
      AND ($15::text IS NULL OR like_cadence = $15)
      AND ($16::text IS NULL OR EXISTS (
        SELECT 1 FROM board_note_likes l
        WHERE l.note_id = board_notes.id AND l.revoked_at IS NULL AND l.actor_id = $16
      ))
      AND ($17::text IS NULL OR EXISTS (
        SELECT 1 FROM board_note_likes l
        WHERE l.note_id = board_notes.id AND l.revoked_at IS NULL AND l.date_key >= $17
      ))
      AND ($18::text IS NULL OR EXISTS (
        SELECT 1 FROM board_note_likes l
        WHERE l.note_id = board_notes.id AND l.revoked_at IS NULL AND l.date_key <= $18
      ))
      AND ($19::text IS NULL OR EXISTS (
        SELECT 1 FROM board_note_likes l
        WHERE l.note_id = board_notes.id AND l.revoked_at IS NULL AND COALESCE(l.reaction_emoji, '❤️') = $19
      ))`;

  private resolveNoteOrderBy(sort?: BoardNoteSort, alias = ''): string {
    const p = alias ? `${alias}.` : '';
    switch (sort) {
      case 'likes':
        return `ORDER BY ${p}likes_count DESC, ${p}liked_days_count DESC, ${p}last_liked_at DESC NULLS LAST, ${p}created_at DESC`;
      case 'likes_recent':
        return `ORDER BY ${p}last_liked_at DESC NULLS LAST, ${p}likes_count DESC, ${p}created_at DESC`;
      case 'liked_days':
        return `ORDER BY ${p}liked_days_count DESC, ${p}likes_count DESC, ${p}last_liked_at DESC NULLS LAST`;
      case 'persistent':
        return `ORDER BY ${p}like_span_days DESC, ${p}liked_days_count DESC, ${p}likes_count DESC, ${p}last_liked_at DESC NULLS LAST`;
      case 'recent':
        return `ORDER BY ${p}occurred_at DESC NULLS LAST, ${p}created_at DESC, ${p}id DESC`;
      case 'chronological':
        return `ORDER BY ${p}date_key ASC NULLS LAST, ${p}time_minutes ASC NULLS LAST, ${p}occurred_at ASC NULLS LAST, ${p}created_at ASC, ${p}id ASC`;
      default:
        return `ORDER BY ${p}is_favorite DESC, ${p}is_pinned DESC, ${p}pinned_at DESC NULLS LAST, ${p}z_index ASC, ${p}created_at ASC`;
    }
  }

  async countNotes(boardId: string, filters: BoardNoteFilters = {}): Promise<number> {
    const res = await this.db.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM board_notes ${BoardsRepository.NOTES_WHERE_SQL}`,
      this.buildNoteFilterArgs(boardId, filters),
    );
    return Number(res.rows[0]?.total ?? 0);
  }

  async listNotes(boardId: string, filters: BoardNoteFilters = {}): Promise<NoteRow[]> {
    const args = this.buildNoteFilterArgs(boardId, filters);
    const orderBy = this.resolveNoteOrderBy(filters.sort);

    const limit = Number.isFinite(filters.limit) && Number(filters.limit) > 0
      ? Math.min(500, Math.floor(Number(filters.limit)))
      : null;
    const offset = Number.isFinite(filters.offset) && Number(filters.offset) >= 0
      ? Math.floor(Number(filters.offset))
      : 0;

    let sql = `SELECT * FROM board_notes ${BoardsRepository.NOTES_WHERE_SQL} ${orderBy}`;
    if (limit !== null) {
      args.push(limit, offset);
      sql += ` LIMIT $${args.length - 1} OFFSET $${args.length}`;
    }

    const res = await this.db.query<NoteRow>(sql, args);
    return res.rows;
  }

  /**
   * Idempotent mirror of a TimeLine entry. Insert-or-update by `(board_id, source_note_id)`;
   * the update only touches content fields and only when they actually changed, so repeated
   * syncs do not churn `updated_at` or overwrite local pin / style / placement.
   * Returns `null` when the entry already exists with identical content.
   */
  async upsertSourceNote(fields: {
    id: string;
    boardId: string;
    x: number;
    y: number;
    zIndex: number;
    width: number;
    style: string;
    actorId: string | null;
    actorName: string;
    actorAvatar: string | null;
    actorAccent: string | null;
    actorTitle: string | null;
    authorProfileId: string | null;
    authorProfileName: string | null;
    content: string;
    statusEmoji: string | null;
    tags: string[];
    media: unknown;
    occurredAt: string;
    sourceNoteId: string;
    sourceSyncedAt: string;
    sourcePayload: Record<string, unknown>;
    createdAt: string;
  }): Promise<{ row: NoteRow; inserted: boolean } | null> {
    const res = await this.db.query<NoteRow & { inserted: boolean }>(
      `INSERT INTO board_notes (
         id, board_id, x, y, z_index, width, style, actor_id, actor_name, actor_avatar, actor_accent,
         actor_title, author_profile_id, author_profile_name, content, status_emoji, accent_color,
         has_pin, is_pinned, tags, media, todo_items, occurred_at, source_note_id, source_synced_at,
         source_payload, created_at, updated_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
         $12, $13, $14, $15, $16, 'lavender',
         TRUE, FALSE, $17, $18::jsonb, '[]'::jsonb, $19, $20, $21,
         $22::jsonb, $23, $23
       )
       ON CONFLICT (board_id, source_note_id) WHERE source_note_id IS NOT NULL
       DO UPDATE SET
         actor_id = EXCLUDED.actor_id,
         actor_name = EXCLUDED.actor_name,
         actor_avatar = EXCLUDED.actor_avatar,
         actor_accent = EXCLUDED.actor_accent,
         actor_title = EXCLUDED.actor_title,
         author_profile_id = EXCLUDED.author_profile_id,
         author_profile_name = EXCLUDED.author_profile_name,
         content = EXCLUDED.content,
         status_emoji = EXCLUDED.status_emoji,
         tags = EXCLUDED.tags,
         media = EXCLUDED.media,
         occurred_at = EXCLUDED.occurred_at,
         source_synced_at = EXCLUDED.source_synced_at,
         source_payload = EXCLUDED.source_payload,
         updated_at = NOW()
       WHERE board_notes.content IS DISTINCT FROM EXCLUDED.content
          OR board_notes.actor_id IS DISTINCT FROM EXCLUDED.actor_id
          OR board_notes.actor_name IS DISTINCT FROM EXCLUDED.actor_name
          OR board_notes.actor_avatar IS DISTINCT FROM EXCLUDED.actor_avatar
          OR board_notes.actor_accent IS DISTINCT FROM EXCLUDED.actor_accent
          OR board_notes.actor_title IS DISTINCT FROM EXCLUDED.actor_title
          OR board_notes.author_profile_id IS DISTINCT FROM EXCLUDED.author_profile_id
          OR board_notes.author_profile_name IS DISTINCT FROM EXCLUDED.author_profile_name
          OR board_notes.status_emoji IS DISTINCT FROM EXCLUDED.status_emoji
          OR board_notes.tags IS DISTINCT FROM EXCLUDED.tags
          OR board_notes.media IS DISTINCT FROM EXCLUDED.media
          OR board_notes.occurred_at IS DISTINCT FROM EXCLUDED.occurred_at
          OR board_notes.source_payload IS DISTINCT FROM EXCLUDED.source_payload
       RETURNING *, (xmax::text::bigint = 0) AS inserted`,
      [
        fields.id,
        fields.boardId,
        fields.x,
        fields.y,
        fields.zIndex,
        fields.width,
        fields.style,
        fields.actorId,
        fields.actorName,
        fields.actorAvatar,
        fields.actorAccent,
        fields.actorTitle,
        fields.authorProfileId,
        fields.authorProfileName,
        fields.content,
        fields.statusEmoji,
        fields.tags,
        JSON.stringify(fields.media ?? []),
        fields.occurredAt,
        fields.sourceNoteId,
        fields.sourceSyncedAt,
        JSON.stringify(fields.sourcePayload ?? {}),
        fields.createdAt,
      ],
    );
    const row = res.rows[0];
    if (!row) return null;
    return { row, inserted: Boolean(row.inserted) };
  }

  async findNoteById(id: string, options: { includeDeleted?: boolean } = {}): Promise<NoteRow | null> {
    const sql = options.includeDeleted
      ? 'SELECT * FROM board_notes WHERE id = $1'
      : 'SELECT * FROM board_notes WHERE id = $1 AND deleted_at IS NULL';
    const res = await this.db.query<NoteRow>(sql, [id]);
    return res.rows[0] ?? null;
  }

  async findNoteByExternalRef(boardId: string, externalRef: string): Promise<NoteRow | null> {
    const res = await this.db.query<NoteRow>(
      'SELECT * FROM board_notes WHERE board_id = $1 AND external_ref = $2 AND deleted_at IS NULL',
      [boardId, externalRef],
    );
    return res.rows[0] ?? null;
  }

  async listCrossLinksForNotes(noteIds: string[]): Promise<Map<string, CrossLinkRow[]>> {
    const map = new Map<string, CrossLinkRow[]>();
    if (noteIds.length === 0) return map;
    const res = await this.db.query<CrossLinkRow>(
      `SELECT l.*,
              tb.slug AS target_board_slug,
              tb.title AS target_board_title,
              tn.time AS target_time,
              tn.date_key AS target_date_key,
              LEFT(tn.content, 120) AS target_snippet
       FROM board_cross_links l
       LEFT JOIN boards tb ON tb.id = l.target_board_id
       LEFT JOIN board_notes tn ON tn.id = l.target_note_id
       WHERE l.source_note_id = ANY($1)
         AND tn.deleted_at IS NULL
       ORDER BY l.created_at ASC`,
      [noteIds],
    );
    for (const row of res.rows) {
      const list = map.get(row.source_note_id) ?? [];
      list.push(row);
      map.set(row.source_note_id, list);
    }
    return map;
  }

  async createCrossLink(fields: {
    id: string;
    sourceBoardId: string;
    sourceNoteId: string;
    targetBoardId: string;
    targetNoteId: string;
    relationType: string;
    relationLabel: string | null;
    previewCache: Record<string, unknown>;
  }): Promise<CrossLinkRow> {
    const res = await this.db.query<CrossLinkRow>(
      `INSERT INTO board_cross_links (
         id, source_board_id, source_note_id, target_board_id, target_note_id,
         relation_type, relation_label, preview_cache
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
       RETURNING *`,
      [
        fields.id,
        fields.sourceBoardId,
        fields.sourceNoteId,
        fields.targetBoardId,
        fields.targetNoteId,
        fields.relationType,
        fields.relationLabel,
        JSON.stringify(fields.previewCache ?? {}),
      ],
    );
    return res.rows[0];
  }

  async deleteCrossLink(id: string): Promise<boolean> {
    const res = await this.db.query('DELETE FROM board_cross_links WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async maxZIndex(boardId: string): Promise<number> {
    const res = await this.db.query<{ max: number | null }>(
      'SELECT MAX(z_index) AS max FROM board_notes WHERE board_id = $1 AND deleted_at IS NULL',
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
      `UPDATE board_notes SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${values.length + 1} AND deleted_at IS NULL RETURNING *`,
      [...values, id],
    );
    return res.rows[0] ?? null;
  }

  async moveNoteToBoard(
    noteId: string,
    targetBoardId: string,
    x: number,
    y: number,
    zIndex: number,
  ): Promise<NoteRow | null> {
    return this.db.withTransaction(async (client) => {
      const updated = await client.query<NoteRow>(
        `UPDATE board_notes
         SET board_id = $1,
             x = $2,
             y = $3,
             z_index = $4,
             seasons_note_id = NULL,
             seasons_synced_at = NULL,
             timelines_note_id = NULL,
             timelines_synced_at = NULL,
             updated_at = NOW()
         WHERE id = $5 AND deleted_at IS NULL
         RETURNING *`,
        [targetBoardId, x, y, zIndex, noteId],
      );
      if (!updated.rows[0]) return null;
      await client.query(
        'UPDATE board_note_likes SET board_id = $1 WHERE note_id = $2',
        [targetBoardId, noteId],
      );
      await client.query(
        'UPDATE board_note_comments SET board_id = $1 WHERE note_id = $2',
        [targetBoardId, noteId],
      );
      await client.query(
        'UPDATE board_comment_reactions SET board_id = $1 WHERE note_id = $2',
        [targetBoardId, noteId],
      );
      await client.query(
        'UPDATE board_cross_links SET source_board_id = $1 WHERE source_note_id = $2',
        [targetBoardId, noteId],
      );
      await client.query(
        'UPDATE board_cross_links SET target_board_id = $1 WHERE target_note_id = $2',
        [targetBoardId, noteId],
      );
      return updated.rows[0];
    });
  }

  async softDeleteNote(id: string): Promise<NoteRow | null> {
    const res = await this.db.query<NoteRow>(
      `UPDATE board_notes
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING *`,
      [id],
    );
    return res.rows[0] ?? null;
  }

  async restoreNote(id: string): Promise<NoteRow | null> {
    const res = await this.db.query<NoteRow>(
      `UPDATE board_notes
       SET deleted_at = NULL,
           seasons_note_id = NULL,
           seasons_synced_at = NULL,
           timelines_note_id = NULL,
           timelines_synced_at = NULL,
           updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NOT NULL
       RETURNING *`,
      [id],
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

  /* ─────────────────────────── Likes & Top queries ─────────────────────────── */

  async insertNoteLike(fields: {
    id: string;
    noteId: string;
    boardId: string;
    actorId: string;
    actorMeta: NoteLikeActorSnapshot;
    profileId: string;
    profileName: string | null;
    simpleBoardId: string | null;
    dateKey: string;
    reactionEmoji: string;
    noteText: string | null;
  }): Promise<NoteLikeRow> {
    const res = await this.db.query<NoteLikeRow>(
      `INSERT INTO board_note_likes (
         id, note_id, board_id, actor_id, actor_meta, profile_id, profile_name,
         simple_board_id, date_key, reaction_emoji, note_text
       ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        fields.id,
        fields.noteId,
        fields.boardId,
        fields.actorId,
        JSON.stringify(fields.actorMeta),
        fields.profileId,
        fields.profileName,
        fields.simpleBoardId,
        fields.dateKey,
        normalizeReactionEmoji(fields.reactionEmoji),
        fields.noteText,
      ],
    );
    return res.rows[0];
  }

  async setLikeSeasonsId(likeId: string, seasonsLikeId: string): Promise<void> {
    await this.db.query(
      'UPDATE board_note_likes SET seasons_like_id = $2 WHERE id = $1',
      [likeId, seasonsLikeId],
    );
  }

  async findNoteLikeById(likeId: string): Promise<NoteLikeRow | null> {
    const res = await this.db.query<NoteLikeRow>(
      'SELECT * FROM board_note_likes WHERE id = $1 AND revoked_at IS NULL',
      [likeId],
    );
    return res.rows[0] ?? null;
  }

  async revokeNoteLike(noteId: string, likeId: string): Promise<NoteLikeRow | null> {
    const res = await this.db.query<NoteLikeRow>(
      `UPDATE board_note_likes
       SET revoked_at = NOW()
       WHERE id = $1 AND note_id = $2 AND revoked_at IS NULL
       RETURNING *`,
      [likeId, noteId],
    );
    return res.rows[0] ?? null;
  }

  async listNoteLikes(noteId: string): Promise<NoteLikeRow[]> {
    const res = await this.db.query<NoteLikeRow>(
      `SELECT * FROM board_note_likes
       WHERE note_id = $1 AND revoked_at IS NULL
       ORDER BY created_at DESC, id DESC`,
      [noteId],
    );
    return res.rows;
  }

  async listBoardNoteLikes(
    boardId: string,
    opts: { simpleBoardId?: string | null; actorId?: string | null; fromDate?: string | null; toDate?: string | null; reactionEmoji?: string | null } = {},
  ): Promise<NoteLikeRow[]> {
    const normalizedEmoji = opts.reactionEmoji?.trim() ? normalizeReactionEmoji(opts.reactionEmoji) : null;
    const res = await this.db.query<NoteLikeRow>(
      `SELECT l.*
       FROM board_note_likes l
       JOIN board_notes n ON n.id = l.note_id
       WHERE l.board_id = $1
         AND l.revoked_at IS NULL
         AND n.deleted_at IS NULL
         AND n.hidden_at IS NULL
         AND ($2::text IS NULL OR l.actor_id = $2)
         AND ($3::text IS NULL OR l.date_key >= $3)
         AND ($4::text IS NULL OR l.date_key <= $4)
         AND ($5::text IS NULL OR EXISTS (
           SELECT 1
           FROM boards b_sb,
                jsonb_array_elements(COALESCE(b_sb.simple_boards, '[]'::jsonb)) AS sb_tab
           WHERE b_sb.id = l.board_id
             AND sb_tab->>'id' = $5
             AND COALESCE(sb_tab->'pinnedNoteIds', '[]'::jsonb) ? l.note_id
         ))
         AND ($6::text IS NULL OR COALESCE(l.reaction_emoji, '❤️') = $6)
       ORDER BY l.created_at DESC, l.id DESC`,
      [
        boardId,
        opts.actorId?.trim() || null,
        opts.fromDate?.trim() || null,
        opts.toDate?.trim() || null,
        opts.simpleBoardId?.trim() || null,
        normalizedEmoji,
      ],
    );
    return res.rows;
  }

  async recomputeNoteLikesAggregates(noteId: string): Promise<{
    row: NoteRow | null;
    likes: NoteLikeRow[];
    spanDays: number;
  }> {
    const likes = await this.listNoteLikes(noteId);
    const total = likes.length;
    const stats = classifyLikeCadence(
      likes.map((l) => l.date_key),
      total,
    );
    const byDateAsc = [...likes].sort(
      (a, b) =>
        a.date_key.localeCompare(b.date_key) ||
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
    const firstLike = byDateAsc[0];
    const lastLike = byDateAsc[byDateAsc.length - 1];
    const firstLikedAt = firstLike ? `${firstLike.date_key}T00:00:00.000Z` : null;
    const lastLikedAt = lastLike ? `${lastLike.date_key}T23:59:59.000Z` : null;

    const previewMap = new Map<string, NoteLikeActorPreview>();
    const reactionGroups = new Map<string, { count: number; actors: Map<string, NoteLikeActorPreview> }>();
    for (const like of likes) {
      const meta = parseJsonObject(like.actor_meta) ?? {};
      const actorName = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : like.actor_id;
      const actorAvatar = typeof meta.avatar === 'string' ? meta.avatar : null;
      const actorAccent = typeof meta.accent === 'string' ? meta.accent : null;
      const existing = previewMap.get(like.actor_id);
      if (existing) {
        existing.count += 1;
      } else {
        previewMap.set(like.actor_id, {
          actorId: like.actor_id,
          actorName,
          actorAvatar,
          actorAccent,
          count: 1,
        });
      }

      const emoji = normalizeReactionEmoji(like.reaction_emoji);
      let rGroup = reactionGroups.get(emoji);
      if (!rGroup) {
        rGroup = { count: 0, actors: new Map() };
        reactionGroups.set(emoji, rGroup);
      }
      rGroup.count += 1;
      const rActor = rGroup.actors.get(like.actor_id);
      if (rActor) {
        rActor.count += 1;
      } else {
        rGroup.actors.set(like.actor_id, {
          actorId: like.actor_id,
          actorName,
          actorAvatar,
          actorAccent,
          count: 1,
        });
      }
    }
    const preview = Array.from(previewMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
    const reactionsSummary: NoteReactionSummary[] = Array.from(reactionGroups.entries())
      .map(([emoji, group]) => ({
        emoji,
        count: group.count,
        actors: Array.from(group.actors.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 6),
      }))
      .sort((a, b) => b.count - a.count || a.emoji.localeCompare(b.emoji));

    const updated = await this.updateNote(noteId, {
      likes_count: total,
      liked_days_count: stats.likedDaysCount,
      like_span_days: stats.spanDays,
      first_liked_at: firstLikedAt,
      last_liked_at: lastLikedAt,
      like_cadence: stats.cadence,
      like_actors_preview: preview,
      reactions_summary: reactionsSummary,
    });
    return { row: updated, likes, spanDays: stats.spanDays };
  }

  async listGlobalTopLikedNotes(
    boardIds: string[],
    filters: {
      minLikes?: number;
      likeCadence?: string;
      likedByActorId?: string;
      likedFromDate?: string;
      likedToDate?: string;
      reactionEmoji?: string;
      search?: string;
      sort?: BoardNoteSort;
      limit?: number;
    } = {},
  ): Promise<Array<NoteRow & { board_slug: string; board_title: string; board_simple_boards: unknown }>> {
    if (boardIds.length === 0) return [];
    const minLikes = Math.max(1, Math.floor(Number(filters.minLikes ?? 1)));
    const limit = Math.min(200, Math.max(1, Math.floor(Number(filters.limit ?? 50))));
    const normalizedEmoji = filters.reactionEmoji?.trim() ? normalizeReactionEmoji(filters.reactionEmoji) : null;
    const orderBy = this.resolveNoteOrderBy(filters.sort ?? 'likes', 'n');
    const res = await this.db.query<
      NoteRow & { board_slug: string; board_title: string; board_simple_boards: unknown }
    >(
      `SELECT n.*,
              b.slug AS board_slug,
              b.title AS board_title,
              b.simple_boards AS board_simple_boards
       FROM board_notes n
       JOIN boards b ON b.id = n.board_id
       WHERE n.board_id = ANY($1)
         AND n.deleted_at IS NULL
         AND n.hidden_at IS NULL
         AND n.likes_count >= $2
         AND ($3::text IS NULL OR n.like_cadence = $3)
         AND ($4::text IS NULL OR EXISTS (
           SELECT 1 FROM board_note_likes l
           WHERE l.note_id = n.id AND l.revoked_at IS NULL AND l.actor_id = $4
         ))
         AND ($5::text IS NULL OR EXISTS (
           SELECT 1 FROM board_note_likes l
           WHERE l.note_id = n.id AND l.revoked_at IS NULL AND l.date_key >= $5
         ))
         AND ($6::text IS NULL OR EXISTS (
           SELECT 1 FROM board_note_likes l
           WHERE l.note_id = n.id AND l.revoked_at IS NULL AND l.date_key <= $6
         ))
         AND ($7::text IS NULL OR n.content ILIKE '%' || $7 || '%'
              OR COALESCE(n.title, '') ILIKE '%' || $7 || '%'
              OR EXISTS (SELECT 1 FROM unnest(n.tags) AS t WHERE t ILIKE '%' || $7 || '%'))
         AND ($8::text IS NULL OR EXISTS (
           SELECT 1 FROM board_note_likes l
           WHERE l.note_id = n.id AND l.revoked_at IS NULL AND COALESCE(l.reaction_emoji, '❤️') = $8
         ))
       ${orderBy}
       LIMIT $9`,
      [
        boardIds,
        minLikes,
        filters.likeCadence?.trim() || null,
        filters.likedByActorId?.trim() || null,
        filters.likedFromDate?.trim() || null,
        filters.likedToDate?.trim() || null,
        filters.search?.trim() || null,
        normalizedEmoji,
        limit,
      ],
    );
    return res.rows;
  }

  /* ─────────────────────────── Comments & Emotions ─────────────────────────── */

  async listNoteComments(noteId: string): Promise<NoteCommentRow[]> {
    const res = await this.db.query<NoteCommentRow>(
      `SELECT * FROM board_note_comments
       WHERE note_id = $1 AND deleted_at IS NULL
       ORDER BY created_at ASC, id ASC`,
      [noteId],
    );
    return res.rows;
  }

  async findNoteComment(noteId: string, commentId: string): Promise<NoteCommentRow | null> {
    const res = await this.db.query<NoteCommentRow>(
      `SELECT * FROM board_note_comments
       WHERE id = $1 AND note_id = $2 AND deleted_at IS NULL`,
      [commentId, noteId],
    );
    return res.rows[0] ?? null;
  }

  async createNoteComment(fields: {
    id: string;
    noteId: string;
    boardId: string;
    parentCommentId: string | null;
    actorId: string;
    actorMeta: NoteLikeActorSnapshot;
    profileId: string;
    profileName: string | null;
    content: string;
    emotionEmoji: string | null;
  }): Promise<NoteCommentRow> {
    const res = await this.db.query<NoteCommentRow>(
      `INSERT INTO board_note_comments (
         id, note_id, board_id, parent_comment_id, actor_id, actor_meta,
         profile_id, profile_name, content, emotion_emoji
       ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10)
       RETURNING *`,
      [
        fields.id,
        fields.noteId,
        fields.boardId,
        fields.parentCommentId,
        fields.actorId,
        JSON.stringify(fields.actorMeta),
        fields.profileId,
        fields.profileName,
        fields.content,
        normalizeEmotionEmoji(fields.emotionEmoji),
      ],
    );
    return res.rows[0];
  }

  async updateNoteComment(
    noteId: string,
    commentId: string,
    fields: {
      content?: string;
      emotionEmoji?: string | null;
      actorId?: string;
      actorMeta?: NoteLikeActorSnapshot;
    },
  ): Promise<NoteCommentRow | null> {
    const sets: string[] = [];
    const values: unknown[] = [];
    if (fields.content !== undefined) {
      values.push(fields.content);
      sets.push(`content = $${values.length}`);
    }
    if (fields.emotionEmoji !== undefined) {
      values.push(normalizeEmotionEmoji(fields.emotionEmoji));
      sets.push(`emotion_emoji = $${values.length}`);
    }
    if (fields.actorId !== undefined) {
      values.push(fields.actorId);
      sets.push(`actor_id = $${values.length}`);
    }
    if (fields.actorMeta !== undefined) {
      values.push(JSON.stringify(fields.actorMeta));
      sets.push(`actor_meta = $${values.length}::jsonb`);
    }
    if (sets.length === 0) return this.findNoteComment(noteId, commentId);
    values.push(commentId, noteId);
    const res = await this.db.query<NoteCommentRow>(
      `UPDATE board_note_comments
       SET ${sets.join(', ')}, updated_at = NOW()
       WHERE id = $${values.length - 1} AND note_id = $${values.length} AND deleted_at IS NULL
       RETURNING *`,
      values,
    );
    return res.rows[0] ?? null;
  }

  async softDeleteNoteComment(noteId: string, commentId: string): Promise<NoteCommentRow | null> {
    return this.db.withTransaction(async (client) => {
      const deleted = await client.query<NoteCommentRow>(
        `UPDATE board_note_comments
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND note_id = $2 AND deleted_at IS NULL
         RETURNING *`,
        [commentId, noteId],
      );
      if (!deleted.rows[0]) return null;
      await client.query(
        `UPDATE board_note_comments
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE parent_comment_id = $1 AND note_id = $2 AND deleted_at IS NULL`,
        [commentId, noteId],
      );
      return deleted.rows[0];
    });
  }

  async toggleCommentReaction(fields: {
    id: string;
    commentId: string;
    noteId: string;
    boardId: string;
    actorId: string;
    actorMeta: NoteLikeActorSnapshot;
    profileId: string;
    reactionEmoji: string;
    mode?: 'add' | 'toggle';
  }): Promise<{ reacted: boolean; reactionId: string | null; row: CommentReactionRow | null }> {
    const emoji = normalizeReactionEmoji(fields.reactionEmoji);
    if (fields.mode !== 'add') {
      const existing = await this.db.query<CommentReactionRow>(
        `SELECT * FROM board_comment_reactions
         WHERE comment_id = $1 AND actor_id = $2 AND reaction_emoji = $3 AND revoked_at IS NULL
         ORDER BY created_at DESC LIMIT 1`,
        [fields.commentId, fields.actorId, emoji],
      );
      if (existing.rows[0]) {
        await this.db.query(
          `UPDATE board_comment_reactions SET revoked_at = NOW() WHERE id = $1`,
          [existing.rows[0].id],
        );
        return { reacted: false, reactionId: existing.rows[0].id, row: null };
      }
    }
    const inserted = await this.db.query<CommentReactionRow>(
      `INSERT INTO board_comment_reactions (
         id, comment_id, note_id, board_id, actor_id, actor_meta, profile_id, reaction_emoji
       ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
       RETURNING *`,
      [
        fields.id,
        fields.commentId,
        fields.noteId,
        fields.boardId,
        fields.actorId,
        JSON.stringify(fields.actorMeta),
        fields.profileId,
        emoji,
      ],
    );
    return { reacted: true, reactionId: fields.id, row: inserted.rows[0] ?? null };
  }

  async listCommentReactions(commentId: string): Promise<CommentReactionRow[]> {
    const res = await this.db.query<CommentReactionRow>(
      `SELECT * FROM board_comment_reactions
       WHERE comment_id = $1 AND revoked_at IS NULL
       ORDER BY created_at DESC, id DESC`,
      [commentId],
    );
    return res.rows;
  }

  async revokeCommentReaction(commentId: string, reactionId: string): Promise<CommentReactionRow | null> {
    const res = await this.db.query<CommentReactionRow>(
      `UPDATE board_comment_reactions
       SET revoked_at = NOW()
       WHERE id = $1 AND comment_id = $2 AND revoked_at IS NULL
       RETURNING *`,
      [reactionId, commentId],
    );
    return res.rows[0] ?? null;
  }

  async recomputeCommentReactionsAggregates(commentId: string): Promise<NoteCommentRow | null> {
    const res = await this.db.query<CommentReactionRow>(
      `SELECT * FROM board_comment_reactions
       WHERE comment_id = $1 AND revoked_at IS NULL
       ORDER BY created_at DESC, id DESC`,
      [commentId],
    );
    const reactionGroups = new Map<string, { count: number; actors: Map<string, NoteLikeActorPreview> }>();
    for (const r of res.rows) {
      const emoji = normalizeReactionEmoji(r.reaction_emoji);
      const meta = parseJsonObject(r.actor_meta) ?? {};
      const actorName = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : r.actor_id;
      const actorAvatar = typeof meta.avatar === 'string' ? meta.avatar : null;
      const actorAccent = typeof meta.accent === 'string' ? meta.accent : null;
      let group = reactionGroups.get(emoji);
      if (!group) {
        group = { count: 0, actors: new Map() };
        reactionGroups.set(emoji, group);
      }
      group.count += 1;
      const actor = group.actors.get(r.actor_id);
      if (actor) actor.count += 1;
      else {
        group.actors.set(r.actor_id, { actorId: r.actor_id, actorName, actorAvatar, actorAccent, count: 1 });
      }
    }
    const summary: NoteReactionSummary[] = Array.from(reactionGroups.entries())
      .map(([emoji, group]) => ({
        emoji,
        count: group.count,
        actors: Array.from(group.actors.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 6),
      }))
      .sort((a, b) => b.count - a.count || a.emoji.localeCompare(b.emoji));

    const updated = await this.db.query<NoteCommentRow>(
      `UPDATE board_note_comments
       SET reactions_summary = $1::jsonb, reactions_count = $2
       WHERE id = $3
       RETURNING *`,
      [JSON.stringify(summary), res.rows.length, commentId],
    );
    return updated.rows[0] ?? null;
  }

  async recomputeNoteCommentsAggregates(noteId: string): Promise<{ row: NoteRow | null; comments: NoteCommentRow[] }> {
    const comments = await this.listNoteComments(noteId);
    const total = comments.length;
    const lastComment = comments[comments.length - 1];
    const lastCommentAt = lastComment ? (toIso(lastComment.created_at) ?? new Date().toISOString()) : null;
    const preview = comments.slice(-2).map((c) => {
      const meta = parseJsonObject(c.actor_meta) ?? {};
      return {
        id: c.id,
        actorId: c.actor_id,
        actorName: typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : c.actor_id,
        actorAvatar: typeof meta.avatarUrl === 'string' ? meta.avatarUrl : (typeof meta.avatar === 'string' ? meta.avatar : null),
        actorAccent: typeof meta.accent === 'string' ? meta.accent : null,
        emotionEmoji: normalizeEmotionEmoji(c.emotion_emoji),
        contentSnippet: buildCommentSnippet(c.content),
        createdAt: toIso(c.created_at) ?? new Date().toISOString(),
      };
    });
    const updated = await this.updateNote(noteId, {
      comments_count: total,
      last_comment_at: lastCommentAt,
      comments_preview: preview,
    });
    return { row: updated, comments };
  }
}

export type NoteMediaPayload = BoardNoteMedia[];
export type NoteTodoPayload = BoardTodoItem[];

