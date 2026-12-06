import { Pool } from 'pg';
import {
  buildOccurredAtIso,
  clampNotePosition,
  normalizeBoardStyle,
  normalizeTags,
  parseTimeToMinutes,
} from '@lemon/boards-sdk';
import { BOARDS_TABLE_STATEMENTS } from '../database/boards.schema';

const SOURCE_URL =
  process.env.SOURCE_DATABASE_URL ||
  process.env.LEMON_UNIVERSE_DATABASE_URL ||
  'postgresql://lemon:secret@127.0.0.1:5442/lemon_universe_db';

const TARGET_URL =
  process.env.TARGET_DATABASE_URL ||
  process.env.DATABASE_URL ||
  'postgresql://lemon:lemon_dev_password@127.0.0.1:5446/lemon_boards_db';

const DEFAULT_OWNER_ID = '1f3e6a64-721c-4d1d-8d52-6c3f4e30d30b';

function mapColorThemeToPreset(colorTheme?: string | null) {
  switch ((colorTheme || '').toLowerCase()) {
    case 'emerald':
    case 'mint':
      return 'mint-garden';
    case 'violet':
    case 'purple':
    case 'indigo':
      return 'lavender-dusk';
    case 'rose':
    case 'orange':
      return 'sunset-peach';
    case 'slate':
    case 'dark':
      return 'midnight-ink';
    default:
      return 'pastel-day';
  }
}

async function main() {
  const apply = process.argv.includes('--apply');
  console.log(`Lemon Boards ← TimeLines migration (${apply ? 'APPLY' : 'DRY-RUN'})`);
  console.log(`  Source: ${SOURCE_URL.replace(/:[^:@]+@/, ':***@')}`);
  console.log(`  Target: ${TARGET_URL.replace(/:[^:@]+@/, ':***@')}`);

  const source = new Pool({ connectionString: SOURCE_URL });
  const target = new Pool({ connectionString: TARGET_URL });

  try {
    if (apply) {
      for (const stmt of BOARDS_TABLE_STATEMENTS) {
        await target.query(stmt);
      }
    }

    const [boardsRes, membersRes, notesRes, xrefsRes, pLinksRes, pLinkBoardsRes] = await Promise.all([
      source.query('SELECT * FROM timeline_boards ORDER BY created_at ASC'),
      source.query(
        `SELECT m.*, p.display_name AS profile_name, p.player_type::text AS profile_type
         FROM timeline_board_members m
         LEFT JOIN profiles p ON p.id = m.profile_id
         ORDER BY m.created_at ASC`,
      ),
      source.query('SELECT * FROM timeline_notes ORDER BY created_at ASC'),
      source.query('SELECT * FROM timeline_cross_links ORDER BY created_at ASC'),
      source.query('SELECT * FROM projectarium_links ORDER BY created_at ASC'),
      source.query('SELECT * FROM projectarium_link_boards'),
    ]);

    console.log(
      `Source counts: boards=${boardsRes.rows.length}, members=${membersRes.rows.length}, notes=${notesRes.rows.length}, xrefs=${xrefsRes.rows.length}, projectariumLinks=${pLinksRes.rows.length}`,
    );

    if (!apply) {
      const existingBoards = await target.query('SELECT id, slug FROM boards');
      const existingIds = new Set(existingBoards.rows.map((r) => r.id));
      const newBoards = boardsRes.rows.filter((b) => !existingIds.has(b.id));
      console.log(`Dry-run: ${newBoards.length} boards would be imported (${boardsRes.rows.length - newBoards.length} already present).`);
      return;
    }

    let importedBoards = 0;
    let importedMembers = 0;
    let importedNotes = 0;
    let importedXrefs = 0;
    let importedPLinks = 0;

    for (const b of boardsRes.rows) {
      const slugCheck = await target.query<{ id: string }>('SELECT id FROM boards WHERE slug = $1', [b.slug]);
      const finalSlug =
        slugCheck.rows[0] && slugCheck.rows[0].id !== b.id
          ? `tl-${String(b.slug).slice(0, 44)}`
          : b.slug;

      const boardMode = b.board_mode === 'DIARY' ? 'VERTICAL_TIMELINE' : 'HORIZONTAL_TIMELINE';
      const semanticKind = ['GLOBAL_DAY', 'AGENT_SUMMARY', 'DIARY', 'TOWER'].includes(String(b.board_kind))
        ? String(b.board_kind)
        : 'BOARD';
      const style = normalizeBoardStyle({ preset: mapColorThemeToPreset(b.color_theme) });

      const res = await target.query(
        `INSERT INTO boards (
           id, slug, title, description, width, height, style, privacy, allow_agents,
           owner_profile_id, owner_profile_name, default_actor_id, tower_element,
           seasons_stream_slug, seasons_feed_slug, seasons_enabled,
           board_kind, board_mode, semantic_kind, hashtags, vibe_id, flow_id,
           is_archived, is_default, created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4, 1920, 1080, $5::jsonb, $6, $7,
           $8, NULL, $9, NULL,
           $10, $11, TRUE,
           'CANVAS', $12, $13, $14, $15, $16,
           $17, FALSE, $18, $19
         )
         ON CONFLICT (id) DO NOTHING`,
        [
          b.id,
          finalSlug,
          b.title,
          b.description ?? null,
          JSON.stringify(style),
          b.privacy || 'PRIVATE',
          b.allow_agents !== false,
          b.owner_profile_id || DEFAULT_OWNER_ID,
          b.default_actor_id ?? null,
          b.seasons_stream_slug || 'lemon-universe',
          b.seasons_feed_slug || `boards-${finalSlug}`,
          boardMode,
          semanticKind,
          normalizeTags(b.hashtags ?? []),
          b.vibe_id || 'CHRONO_DAYFLOW',
          b.flow_id ? String(b.flow_id) : null,
          Boolean(b.is_archived),
          b.created_at,
          b.updated_at,
        ],
      );
      if ((res.rowCount ?? 0) > 0) importedBoards += 1;
    }

    for (const m of membersRes.rows) {
      const res = await target.query(
        `INSERT INTO board_members (
           board_id, profile_id, profile_name, profile_type, role, can_post, can_pin, added_by_profile_id, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7, $8)
         ON CONFLICT (board_id, profile_id) DO NOTHING`,
        [
          m.board_id,
          String(m.profile_id),
          m.profile_name ?? null,
          ['HUMAN', 'AGENT', 'GM'].includes(String(m.profile_type)) ? m.profile_type : 'HUMAN',
          ['OWNER', 'EDITOR', 'MEMBER', 'AGENT', 'VIEWER'].includes(String(m.role)) ? m.role : 'MEMBER',
          m.can_post !== false,
          m.added_by_profile_id ? String(m.added_by_profile_id) : null,
          m.created_at,
        ],
      );
      if ((res.rowCount ?? 0) > 0) importedMembers += 1;
    }

    for (let i = 0; i < notesRes.rows.length; i += 1) {
      const n = notesRes.rows[i];
      const pos = clampNotePosition({
        x: 240 + ((i * 290) % 1440),
        y: 260 + ((i * 170) % 720),
        boardWidth: 1920,
        boardHeight: 1080,
      });
      const noteStyle = n.type === 'action' ? 'STICKY' : n.type === 'proposal' ? 'IDEA' : 'MESSAGE';
      const timeMinutes = Number.isFinite(Number(n.time_minutes)) ? Number(n.time_minutes) : parseTimeToMinutes(n.time);
      const occurredAt = buildOccurredAtIso(n.date_key, n.time);

      const res = await target.query(
        `INSERT INTO board_notes (
           id, board_id, x, y, z_index, width, style, title, semantic_type, mood_emoji,
           date_key, time, time_minutes, occurred_at,
           actor_id, actor_name, actor_avatar, actor_accent, actor_title,
           sub_actor_id, sub_actor_name, sub_actor_avatar,
           author_profile_id, author_profile_name, content, status_emoji, accent_color,
           has_pin, is_pinned, pinned_at, is_pinned_to_hero, tags, media, todo_items,
           reply_to_note_id, reply_to_author_name, reply_to_text_snippet,
           weather, world_moment, shared_with_group, external_ref,
           seasons_note_id, seasons_synced_at, created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5, 280, $6, $7, $8, $9,
           $10, $11, $12, $13,
           $14, $15, $16, $17, $18,
           $19, $20, $21,
           $22, $23, $24, $9, 'lavender',
           TRUE, $25, $26, $27, $28, $29::jsonb, '[]'::jsonb,
           $30, $31, $32,
           $33::jsonb, $34::jsonb, $35, $36,
           $37, $38, $39, $39
         )
         ON CONFLICT (id) DO NOTHING`,
        [
          n.id,
          n.board_id,
          pos.x,
          pos.y,
          i + 1,
          noteStyle,
          n.title ?? null,
          n.type || 'thought',
          n.mood_emoji ?? null,
          n.date_key,
          n.time,
          timeMinutes,
          occurredAt,
          n.actor_id ?? null,
          n.actor_name || 'Персонаж',
          n.actor_avatar ?? null,
          n.actor_accent ?? null,
          n.actor_title ?? null,
          n.sub_actor_id ?? null,
          n.sub_actor_name ?? null,
          n.sub_actor_avatar ?? null,
          n.author_profile_id ? String(n.author_profile_id) : null,
          n.author_profile_name ?? null,
          n.text || '',
          Boolean(n.is_pinned),
          n.pinned_at ?? null,
          Boolean(n.is_pinned_to_hero),
          normalizeTags(n.tags ?? []),
          JSON.stringify(Array.isArray(n.media_attachments) ? n.media_attachments : []),
          n.reply_to_note_id ?? null,
          n.reply_to_author_name ?? null,
          n.reply_to_text_snippet ?? null,
          n.weather ? JSON.stringify(n.weather) : null,
          n.world_moment ? JSON.stringify(n.world_moment) : null,
          Boolean(n.shared_with_group),
          n.external_ref || n.id,
          n.seasons_note_id ?? null,
          n.seasons_synced_at ?? null,
          n.created_at,
        ],
      );
      if ((res.rowCount ?? 0) > 0) importedNotes += 1;
    }

    for (const x of xrefsRes.rows) {
      const res = await target.query(
        `INSERT INTO board_cross_links (
           id, source_board_id, source_note_id, target_board_id, target_note_id,
           relation_type, relation_label, preview_cache, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
         ON CONFLICT (id) DO NOTHING`,
        [
          x.id,
          x.source_board_id,
          x.source_note_id,
          x.target_board_id,
          x.target_note_id,
          x.relation_type || 'CHILD_SESSION',
          x.relation_label ?? null,
          JSON.stringify(x.preview_cache ?? {}),
          x.created_at,
        ],
      );
      if ((res.rowCount ?? 0) > 0) importedXrefs += 1;
    }

    for (const p of pLinksRes.rows) {
      const res = await target.query(
        `INSERT INTO board_projectarium_links (
           id, stand_slug, label, projectarium_url, token_hash, token_prefix, scopes,
           created_by_profile_id, created_at, rotated_at, revoked_at, last_used_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (id) DO NOTHING`,
        [
          String(p.id),
          p.stand_slug,
          p.label ?? null,
          p.projectarium_url ?? null,
          p.token_hash,
          p.token_prefix,
          Array.isArray(p.scopes) ? p.scopes : ['chronicle:read'],
          p.created_by_profile_id ? String(p.created_by_profile_id) : null,
          p.created_at,
          p.rotated_at ?? null,
          p.revoked_at ?? null,
          p.last_used_at ?? null,
        ],
      );
      if ((res.rowCount ?? 0) > 0) importedPLinks += 1;
    }

    for (const pb of pLinkBoardsRes.rows) {
      await target.query(
        `INSERT INTO board_projectarium_link_boards (link_id, board_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [String(pb.link_id), pb.board_id],
      );
    }

    console.log(
      `Applied: boards=${importedBoards}, members=${importedMembers}, notes=${importedNotes}, xrefs=${importedXrefs}, projectariumLinks=${importedPLinks}`,
    );
  } finally {
    await Promise.all([source.end(), target.end()]);
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
