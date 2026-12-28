import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import {
  ArtifactConceptTier,
  ArtifactLifecyclePhase,
  ArtifactTouchKind,
  BoardMode,
  BoardNoteFilters,
  BoardNoteSort,
  BoardSemanticKind,
  BoardStyleConfig,
  CreateBoardInput,
  CreateNoteInput,
  HeroStylePolarity,
  NoteGeoLocation,
  NoteLikeCadence,
  NoteStyle,
  NoteWeatherSnapshot,
  NoteWorldMomentSnapshot,
  QuestExecutionMode,
  QuestStatus,
  RequestIdentity,
  TimelineAppearanceConfig,
  TowerElement,
  UpdateBoardInput,
  UpdateNoteInput,
  normalizeNoteGeo,
  normalizeWorkstationUser,
} from '@lemon/boards-sdk';
import { ActorsService } from '../actors/actors.service';
import { ArtifactsService } from '../artifacts/artifacts.service';
import { BoardsService } from '../boards/boards.service';
import { NotesCommentsService } from '../boards/notes-comments.service';
import { NotesLikesService } from '../boards/notes-likes.service';
import { NotesService } from '../boards/notes.service';
import { QuestsService } from '../quests/quests.service';

const NOTE_STYLE_ENUM = [
  'MESSAGE',
  'CLUSTER',
  'STICKY',
  'PHOTO',
  'AUDIO',
  'VIDEO',
  'TODO',
  'IDEA',
  'CALENDAR',
];

const ACCENT_COLOR_ENUM = ['lavender', 'mint', 'peach', 'sky', 'lemon', 'rose'];
const WORKSTATION_ENUM = ['ПК-1', 'ПК-2', 'ПК-3'];
const TOWER_ENUM = ['GENESIS', 'EARTH', 'WATER', 'FIRE', 'AIR'];
const SEMANTIC_KIND_ENUM = ['BOARD', 'GLOBAL_DAY', 'AGENT_SUMMARY', 'DIARY', 'TOWER'];

const WEATHER_SNAPSHOT_SCHEMA = {
  type: ['object', 'null'],
  description: 'Weather snapshot attached to a note (pass null in patch to clear).',
  properties: {
    condition: { type: 'string' },
    label: { type: 'string' },
    icon: { type: 'string' },
    temperatureC: { type: 'number' },
    locationName: { type: 'string' },
    capturedAt: { type: 'string' },
  },
  required: ['condition', 'label', 'icon', 'temperatureC', 'locationName'],
};

const WORLD_MOMENT_SNAPSHOT_SCHEMA = {
  type: ['object', 'null'],
  description: 'World resonance / hashtag digest snapshot attached to a note (pass null in patch to clear).',
  properties: {
    id: { type: 'string' },
    title: { type: 'string' },
    summary: { type: 'string' },
    icon: { type: 'string' },
    hashtags: { type: 'array', items: { type: 'string' } },
    bestMomentRankLabel: { type: 'string' },
    capturedAt: { type: 'string' },
  },
  required: ['id', 'title'],
};

const NOTE_GEO_SCHEMA = {
  type: ['object', 'null'],
  description: 'Geographic coordinates attached to a note for Globe view (pass null in patch to clear).',
  properties: {
    lat: { type: 'number', minimum: -90, maximum: 90 },
    lon: { type: 'number', minimum: -180, maximum: 180 },
    label: { type: ['string', 'null'] },
    country: { type: ['string', 'null'] },
  },
  required: ['lat', 'lon'],
};

function optionalStringOrNull(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return String(value);
}

function optionalFiniteNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

function parseWeatherSnapshot(value: unknown): NoteWeatherSnapshot | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('weather must be an object or null');
  }
  const obj = value as Record<string, unknown>;
  const condition = String(obj.condition ?? '').trim();
  const label = String(obj.label ?? '').trim();
  const icon = String(obj.icon ?? '').trim();
  const locationName = String(obj.locationName ?? '').trim();
  const temperatureC = Number(obj.temperatureC);
  if (!condition || !label || !icon || !locationName || !Number.isFinite(temperatureC)) {
    throw new BadRequestException(
      'weather requires condition, label, icon, locationName (strings) and temperatureC (number)',
    );
  }
  return {
    condition,
    label,
    icon,
    temperatureC,
    locationName,
    ...(obj.capturedAt ? { capturedAt: String(obj.capturedAt).trim() } : {}),
  };
}

function parseWorldMomentSnapshot(value: unknown): NoteWorldMomentSnapshot | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('worldMoment must be an object or null');
  }
  const obj = value as Record<string, unknown>;
  const id = String(obj.id ?? '').trim();
  const title = String(obj.title ?? '').trim();
  if (!id || !title) {
    throw new BadRequestException('worldMoment requires non-empty id and title');
  }
  return {
    id,
    title,
    ...(obj.summary !== undefined ? { summary: String(obj.summary).trim() } : {}),
    ...(obj.icon !== undefined ? { icon: String(obj.icon).trim() } : {}),
    ...(Array.isArray(obj.hashtags) ? { hashtags: obj.hashtags.map((tag) => String(tag).trim()).filter(Boolean) } : {}),
    ...(obj.bestMomentRankLabel !== undefined
      ? { bestMomentRankLabel: String(obj.bestMomentRankLabel).trim() }
      : {}),
    ...(obj.capturedAt !== undefined ? { capturedAt: String(obj.capturedAt).trim() } : {}),
  };
}

function parseNoteGeo(value: unknown): NoteGeoLocation | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const parsed = normalizeNoteGeo(value);
  if (!parsed) {
    throw new BadRequestException('geo requires finite lat (-90..90) and lon (-180..180)');
  }
  return parsed;
}

export const BOARDS_MCP_TOOLS = [
  {
    name: 'boards_list_boards',
    description: 'List Lemon Boards visible to the MCP caller (privacy and allowAgents aware).',
    inputSchema: {
      type: 'object',
      properties: {
        includeArchived: { type: 'boolean' },
        favoriteOnly: { type: 'boolean' },
        folderId: { type: 'string' },
      },
    },
  },
  {
    name: 'boards_get_board',
    description: 'Get a board by slug with members, counters and Seasons binding.',
    inputSchema: { type: 'object', properties: { slug: { type: 'string' } }, required: ['slug'] },
  },
  {
    name: 'boards_create_board',
    description:
      'Create a bounded board. Supports style preset, boardMode, semanticKind, hashtags, privacy and allowAgents. MCP agents cannot create agent-blocked boards.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        slug: { type: 'string' },
        description: { type: 'string' },
        privacy: { type: 'string', enum: ['PUBLIC', 'PRIVATE'] },
        allowAgents: { type: 'boolean' },
        boardMode: { type: 'string', enum: ['SIMPLE', 'VERTICAL_TIMELINE', 'HORIZONTAL_TIMELINE', 'DIARY', 'DESKTOP', 'QUESTS', 'GLOBE'] },
        semanticKind: { type: 'string', enum: SEMANTIC_KIND_ENUM },
        hashtags: { type: 'array', items: { type: 'string' } },
        vibeId: { type: 'string' },
        timelineAppearance: { type: 'object' },
        stylePreset: { type: 'string' },
        width: { type: 'number' },
        height: { type: 'number' },
        defaultActorId: { type: 'string' },
        towerElement: { type: 'string', enum: TOWER_ENUM },
        folderId: { type: 'string' },
        isFavorite: { type: 'boolean' },
      },
      required: ['title'],
    },
  },
  {
    name: 'boards_update_board',
    description:
      'Update board title, description, boardMode, semanticKind, hashtags, style preset, privacy, allowAgents, Seasons feed or TimeLines mirror.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        privacy: { type: 'string', enum: ['PUBLIC', 'PRIVATE'] },
        allowAgents: { type: 'boolean' },
        boardMode: { type: 'string', enum: ['SIMPLE', 'VERTICAL_TIMELINE', 'HORIZONTAL_TIMELINE', 'DIARY', 'DESKTOP', 'QUESTS', 'GLOBE'] },
        semanticKind: { type: 'string', enum: SEMANTIC_KIND_ENUM },
        hashtags: { type: 'array', items: { type: 'string' } },
        vibeId: { type: 'string' },
        timelineAppearance: { type: 'object' },
        defaultActorId: { type: ['string', 'null'] },
        towerElement: { type: ['string', 'null'], enum: [...TOWER_ENUM, null] },
        stylePreset: { type: 'string' },
        seasonsFeedSlug: { type: 'string' },
        seasonsEnabled: { type: 'boolean' },
        timelinesEnabled: { type: 'boolean' },
        timelinesBoardSlug: { type: 'string' },
        isArchived: { type: 'boolean' },
        isFavorite: { type: 'boolean' },
        folderId: { type: 'string' },
      },
      required: ['slug'],
    },
  },
  {
    name: 'boards_favorite_board',
    description: 'Mark or unmark a board as favorite (⭐) for the current profile.',
    inputSchema: {
      type: 'object',
      properties: { slug: { type: 'string' }, favorite: { type: 'boolean' } },
      required: ['slug'],
    },
  },
  {
    name: 'boards_manage_members',
    description: 'Add or remove a board member (private contour). Requires manage rights.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        action: { type: 'string', enum: ['add', 'remove'] },
        profileId: { type: 'string' },
        profileName: { type: 'string' },
        profileType: { type: 'string', enum: ['HUMAN', 'AGENT', 'GM'] },
        role: { type: 'string', enum: ['OWNER', 'EDITOR', 'MEMBER', 'AGENT', 'VIEWER'] },
      },
      required: ['slug', 'action', 'profileId'],
    },
  },
  {
    name: 'boards_list_notes',
    description:
      'List notes with tag, actor, style, pinned, favorite, date range (dateKey/fromDate/toDate), sort, pagination and text filters.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        tag: { type: 'string' },
        actorId: { type: 'string' },
        style: { type: 'string', enum: NOTE_STYLE_ENUM },
        pinned: { type: 'boolean' },
        favoriteOnly: { type: 'boolean' },
        dateKey: { type: 'string', description: 'Exact date filter YYYY-MM-DD' },
        fromDate: { type: 'string', description: 'Inclusive start date filter YYYY-MM-DD' },
        toDate: { type: 'string', description: 'Inclusive end date filter YYYY-MM-DD' },
        search: { type: 'string' },
        workstationUser: { type: 'string', enum: WORKSTATION_ENUM },
        includeHidden: { type: 'boolean' },
        simpleBoardId: { type: 'string', description: 'Filter notes placed/pinned on a specific Simple Board tab ID' },
        minLikes: { type: 'number', description: 'Minimum active likes count' },
        likeCadence: { type: 'string', enum: ['once', 'daily', 'weekly', 'persistent', 'recurring'] },
        likedByActorId: { type: 'string', description: 'Filter notes liked by this character actorId' },
        likedFromDate: { type: 'string', description: 'Filter notes liked on or after YYYY-MM-DD' },
        likedToDate: { type: 'string', description: 'Filter notes liked on or before YYYY-MM-DD' },
        reactionEmoji: { type: 'string', description: 'Filter notes having this reaction emoji (e.g. 🔥)' },
        limit: { type: 'number', description: 'Max notes to return (1..500)' },
        offset: { type: 'number', description: 'Pagination offset (>= 0)' },
        sort: {
          type: 'string',
          enum: ['canvas', 'recent', 'chronological', 'likes', 'likes_recent', 'liked_days', 'persistent'],
        },
      },
      required: ['slug'],
    },
  },
  {
    name: 'boards_get_note',
    description: 'Get a single note by ID with full metadata, snapshots and cross-links.',
    inputSchema: {
      type: 'object',
      properties: { noteId: { type: 'string' } },
      required: ['noteId'],
    },
  },
  {
    name: 'boards_post_note',
    description:
      'Create a note on a Simple, Vertical Timeline, Horizontal Timeline, or Diary board. Supports characters, ПК-1/ПК-2/ПК-3, media, todo lists, dateKey/time, moodEmoji/statusEmoji, worldMoment, weather, eventAt, replyToNoteId, externalRef (idempotent), pinning and favorites.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        width: { type: 'number' },
        title: { type: 'string' },
        content: { type: 'string' },
        style: { type: 'string', enum: NOTE_STYLE_ENUM },
        semanticType: { type: 'string', enum: ['thought', 'proposal', 'action'] },
        moodEmoji: { type: 'string' },
        statusEmoji: { type: 'string' },
        dateKey: { type: 'string', description: 'YYYY-MM-DD (Moscow date)' },
        time: { type: 'string', description: 'HH:MM (24h Moscow time)' },
        accentColor: { type: 'string', enum: ACCENT_COLOR_ENUM },
        tags: { type: 'array', items: { type: 'string' } },
        actorId: { type: 'string' },
        actorName: { type: 'string' },
        actorAvatar: { type: 'string' },
        actorAccent: { type: 'string' },
        actorTitle: { type: 'string' },
        subActorId: { type: 'string' },
        subActorName: { type: 'string' },
        subActorAvatar: { type: 'string' },
        workstationUser: { type: 'string', enum: WORKSTATION_ENUM },
        linkTitle: { type: 'string' },
        linkUrl: { type: 'string' },
        hasPin: { type: 'boolean' },
        isPinned: { type: 'boolean' },
        isFavorite: { type: 'boolean' },
        isPinnedToHero: { type: 'boolean' },
        eventAt: { type: 'string', description: 'ISO 8601 timestamp for CALENDAR notes' },
        replyToNoteId: { type: 'string' },
        weather: WEATHER_SNAPSHOT_SCHEMA,
        worldMoment: WORLD_MOMENT_SNAPSHOT_SCHEMA,
        geo: NOTE_GEO_SCHEMA,
        sharedWithGroup: { type: 'boolean' },
        externalRef: { type: 'string', description: 'Idempotency key per board; existing note with same key is returned.' },
        media: { type: 'array', items: { type: 'object' } },
        todoItems: { type: 'array', items: { type: 'object' } },
      },
      required: ['slug'],
    },
  },
  {
    name: 'boards_patch_note',
    description:
      'Patch note title, content, style, semanticType, dateKey/time, moodEmoji/statusEmoji, accentColor, tags, worldMoment, weather, links, actor, media, todo list, pin or favorite flags.',
    inputSchema: {
      type: 'object',
      properties: {
        noteId: { type: 'string' },
        title: { type: ['string', 'null'] },
        content: { type: 'string' },
        style: { type: 'string', enum: NOTE_STYLE_ENUM },
        semanticType: { type: 'string', enum: ['thought', 'proposal', 'action'] },
        moodEmoji: { type: ['string', 'null'] },
        statusEmoji: { type: ['string', 'null'] },
        dateKey: { type: 'string', description: 'YYYY-MM-DD' },
        time: { type: 'string', description: 'HH:MM' },
        accentColor: { type: 'string', enum: ACCENT_COLOR_ENUM },
        tags: { type: 'array', items: { type: 'string' } },
        linkTitle: { type: ['string', 'null'] },
        linkUrl: { type: ['string', 'null'] },
        hasPin: { type: 'boolean' },
        isPinned: { type: 'boolean' },
        isFavorite: { type: 'boolean' },
        isPinnedToHero: { type: 'boolean' },
        width: { type: 'number' },
        eventAt: { type: ['string', 'null'] },
        weather: WEATHER_SNAPSHOT_SCHEMA,
        worldMoment: WORLD_MOMENT_SNAPSHOT_SCHEMA,
        geo: NOTE_GEO_SCHEMA,
        sharedWithGroup: { type: 'boolean' },
        actorId: { type: ['string', 'null'] },
        subActorId: { type: ['string', 'null'] },
        media: { type: 'array', items: { type: 'object' } },
        todoItems: { type: 'array', items: { type: 'object' } },
      },
      required: ['noteId'],
    },
  },
  {
    name: 'boards_move_note',
    description: 'Move a note inside the bounded canvas (server clamps coordinates).',
    inputSchema: {
      type: 'object',
      properties: {
        noteId: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        bringToFront: { type: 'boolean' },
      },
      required: ['noteId', 'x', 'y'],
    },
  },
  {
    name: 'boards_pin_note',
    description: 'Pin or unpin a note on the board.',
    inputSchema: {
      type: 'object',
      properties: { noteId: { type: 'string' }, pinned: { type: 'boolean' } },
      required: ['noteId'],
    },
  },
  {
    name: 'boards_favorite_note',
    description: 'Mark or unmark a note as favorite (⭐).',
    inputSchema: {
      type: 'object',
      properties: { noteId: { type: 'string' }, favorite: { type: 'boolean' } },
      required: ['noteId'],
    },
  },
  {
    name: 'boards_like_note',
    description:
      'Add a character-attributed like event to a note with optional comment/wish (noteText) and Simple Board context.',
    inputSchema: {
      type: 'object',
      properties: {
        noteId: { type: 'string' },
        actorId: { type: 'string', description: 'Canonical actorId liking the note (e.g. actor-ginny)' },
        noteText: { type: 'string', description: 'Optional reason or wish from the character' },
        simpleBoardId: { type: 'string' },
        dateKey: { type: 'string', description: 'Optional YYYY-MM-DD date key (Moscow time)' },
        reactionEmoji: { type: 'string', description: 'Reaction emoji (default ❤️; supports any emoji like 👍, 👎, 🔥, 💡)' },
      },
      required: ['noteId', 'actorId'],
    },
  },
  {
    name: 'boards_get_note_likes',
    description: 'Get like history, actor x day matrix, and cadence summary for a note.',
    inputSchema: {
      type: 'object',
      properties: { noteId: { type: 'string' } },
      required: ['noteId'],
    },
  },
  {
    name: 'boards_remove_note_like',
    description: 'Delete a specific like event from note Like History and recompute note like stats.',
    inputSchema: {
      type: 'object',
      properties: { noteId: { type: 'string' }, likeId: { type: 'string' } },
      required: ['noteId', 'likeId'],
    },
  },
  {
    name: 'boards_list_note_comments',
    description: 'List native comments (with emotions and reactions) on a note.',
    inputSchema: {
      type: 'object',
      properties: { noteId: { type: 'string' } },
      required: ['noteId'],
    },
  },
  {
    name: 'boards_add_note_comment',
    description: 'Add a native comment to a note with optional emotion emoji and 1-level reply.',
    inputSchema: {
      type: 'object',
      properties: {
        noteId: { type: 'string' },
        actorId: { type: 'string', description: 'Canonical actorId authoring the comment' },
        content: { type: 'string', description: 'Comment text (1..2000 chars)' },
        emotionEmoji: { type: 'string', description: 'Optional emotion emoji (e.g. 😊, 🔥, 💡)' },
        parentCommentId: { type: 'string', description: 'Optional parent comment id for replies' },
      },
      required: ['noteId', 'actorId', 'content'],
    },
  },
  {
    name: 'boards_update_note_comment',
    description: 'Update text, emotion emoji, or character of a note comment.',
    inputSchema: {
      type: 'object',
      properties: {
        noteId: { type: 'string' },
        commentId: { type: 'string' },
        content: { type: 'string' },
        emotionEmoji: { type: ['string', 'null'] },
        actorId: { type: 'string' },
      },
      required: ['noteId', 'commentId'],
    },
  },
  {
    name: 'boards_delete_note_comment',
    description: 'Soft-delete a comment (and its direct replies) from a note.',
    inputSchema: {
      type: 'object',
      properties: { noteId: { type: 'string' }, commentId: { type: 'string' } },
      required: ['noteId', 'commentId'],
    },
  },
  {
    name: 'boards_react_note_comment',
    description: 'Toggle an emoji reaction on a note comment from a character.',
    inputSchema: {
      type: 'object',
      properties: {
        noteId: { type: 'string' },
        commentId: { type: 'string' },
        actorId: { type: 'string' },
        reactionEmoji: { type: 'string' },
      },
      required: ['noteId', 'commentId', 'actorId'],
    },
  },
  {
    name: 'boards_top_liked_notes',
    description: 'Get top liked notes globally across all accessible boards (privacy & allowAgents aware).',
    inputSchema: {
      type: 'object',
      properties: {
        minLikes: { type: 'number' },
        cadence: { type: 'string', enum: ['once', 'daily', 'weekly', 'persistent', 'recurring'] },
        actorId: { type: 'string', description: 'Filter by liking character actorId' },
        fromDate: { type: 'string' },
        toDate: { type: 'string' },
        reactionEmoji: { type: 'string' },
        search: { type: 'string' },
        sort: { type: 'string', enum: ['likes', 'likes_recent', 'liked_days', 'persistent'] },
        limit: { type: 'number' },
      },
    },
  },
  {
    name: 'boards_likes_analytics',
    description: 'Get board or Simple Board likes cadence analytics (daily/weekly/persistent/recurring) and top notes.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        simpleBoardId: { type: 'string' },
        actorId: { type: 'string' },
        fromDate: { type: 'string' },
        toDate: { type: 'string' },
        cadence: { type: 'string', enum: ['once', 'daily', 'weekly', 'persistent', 'recurring'] },
        reactionEmoji: { type: 'string' },
        sort: { type: 'string', enum: ['likes', 'likes_recent', 'liked_days', 'persistent'] },
        limit: { type: 'number' },
      },
      required: ['slug'],
    },
  },
  {
    name: 'boards_create_cross_link',
    description: 'Create a cross-link between two notes across boards.',
    inputSchema: {
      type: 'object',
      properties: {
        sourceNoteId: { type: 'string' },
        targetNoteId: { type: 'string' },
        relationType: { type: 'string' },
        relationLabel: { type: 'string' },
      },
      required: ['sourceNoteId', 'targetNoteId'],
    },
  },
  {
    name: 'boards_post_agent_summary',
    description: 'Post a structured AI agent summary note with an optional cross-linked anchor note.',
    inputSchema: {
      type: 'object',
      properties: {
        boardId: { type: 'string' },
        title: { type: 'string' },
        text: { type: 'string' },
        actorId: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        anchorBoardId: { type: 'string' },
        anchorLabel: { type: 'string' },
      },
      required: ['boardId', 'text'],
    },
  },
  {
    name: 'boards_toggle_todo',
    description: 'Toggle a todo item in a note and return recomputed progress.',
    inputSchema: {
      type: 'object',
      properties: {
        noteId: { type: 'string' },
        todoId: { type: 'string' },
        completed: { type: 'boolean' },
      },
      required: ['noteId', 'todoId'],
    },
  },
  {
    name: 'boards_delete_note',
    description: 'Soft-delete a note and its Lemon Seasons/TimeLines projection (can be undone with boards_restore_note).',
    inputSchema: { type: 'object', properties: { noteId: { type: 'string' } }, required: ['noteId'] },
  },
  {
    name: 'boards_restore_note',
    description: 'Restore a soft-deleted note (undo delete) and re-sync its projections.',
    inputSchema: { type: 'object', properties: { noteId: { type: 'string' } }, required: ['noteId'] },
  },
  {
    name: 'boards_sync_seasons',
    description: 'Project every board note into the bound Lemon Seasons feed.',
    inputSchema: { type: 'object', properties: { slug: { type: 'string' } }, required: ['slug'] },
  },
  {
    name: 'boards_list_actors',
    description: 'List canonical Lemon Heroes characters usable as note authors.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'boards_list_folders',
    description: 'List board topic folders with board counts.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'boards_create_folder',
    description: 'Create a board topic folder.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        icon: { type: 'string' },
        color: { type: 'string' },
      },
      required: ['name'],
    },
  },
  {
    name: 'quests_get_day',
    description: 'Get daily quests bundle (routines, checklists with steps, habits with soft streaks/trends) for a board.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        date: { type: 'string', description: 'YYYY-MM-DD (Europe/Moscow)' },
      },
      required: ['slug'],
    },
  },
  {
    name: 'quests_toggle_item',
    description: 'Toggle or set status on a daily routine or habit run.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        templateId: { type: 'string' },
        dateKey: { type: 'string' },
        status: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'DELEGATED', 'NEEDS_REVIEW', 'DONE', 'SKIPPED'] },
        noteText: { type: 'string' },
      },
      required: ['slug', 'templateId'],
    },
  },
  {
    name: 'quests_update_step',
    description: 'Update a checklist quest step (e.g. agent sets IN_PROGRESS / NEEDS_REVIEW with artifactNote, human sets DONE).',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        runId: { type: 'string' },
        stepId: { type: 'string' },
        status: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'DELEGATED', 'NEEDS_REVIEW', 'DONE', 'SKIPPED'] },
        executionMode: { type: 'string', enum: ['MANUAL', 'ASSISTED', 'DELEGATED'] },
        artifactNote: { type: 'string' },
      },
      required: ['slug', 'runId', 'stepId'],
    },
  },
  {
    name: 'quests_ingest_metric',
    description: 'Record an external metric reading (e.g. Mi Band steps, Predictor signal) for quest bindings.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        dateKey: { type: 'string' },
        source: { type: 'string' },
        metricKey: { type: 'string' },
        value: { type: 'number' },
        unit: { type: 'string' },
        payload: { type: 'object' },
      },
      required: ['slug', 'source', 'metricKey', 'value'],
    },
  },
  {
    name: 'boards_list_artifacts',
    description:
      'List Living Artifacts (monuments, relics, project habitats) on a board with live entropy and LIGHT/DARK paradox summaries.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        collectionId: { type: 'string' },
        projectSlug: { type: 'string' },
        state: { type: 'string', enum: ['ACTIVE', 'DORMANT', 'MUTATED', 'HARVEST_READY', 'SYNTHESIZED'] },
      },
      required: ['slug'],
    },
  },
  {
    name: 'boards_create_artifact',
    description:
      'Create a Living Artifact (evolving paradoxical object / project monument) on a board with origin hero LIGHT or DARK polarity.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        collectionId: { type: 'string' },
        projectSlug: { type: 'string' },
        title: { type: 'string' },
        lore: { type: 'string' },
        significance: { type: 'string' },
        originActorId: { type: 'string' },
        originPolarity: { type: 'string', enum: ['LIGHT', 'DARK'] },
        conceptTier: { type: 'string', enum: ['SURFACE', 'FEATURE', 'ARCHITECTURE', 'SYNTHESIS'] },
        lifecyclePhase: { type: 'string', enum: ['FORGE', 'RELEASE_MONUMENT', 'MAINTENANCE', 'ENTROPY_TAKEOVER'] },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['slug', 'collectionId', 'title', 'lore', 'significance', 'originActorId'],
    },
  },
  {
    name: 'boards_touch_artifact',
    description:
      'Apply a hero touch (REFRESH, TAKEOVER, ENTROPY_CLAIM, BLESS, CONSOLIDATE, REVISIT) in LIGHT or DARK style polarity, growing a permanent visual detail layer on the artifact.',
    inputSchema: {
      type: 'object',
      properties: {
        artifactId: { type: 'string' },
        actorId: { type: 'string' },
        polarity: { type: 'string', enum: ['LIGHT', 'DARK'] },
        touchKind: { type: 'string', enum: ['REFRESH', 'TAKEOVER', 'ENTROPY_CLAIM', 'BLESS', 'CONSOLIDATE', 'REVISIT', 'COUNTER_IMPULSE'] },
        reaction: { type: 'string' },
        comment: { type: 'string' },
        taskKey: { type: 'string' },
        incomingConceptTier: { type: 'string', enum: ['SURFACE', 'FEATURE', 'ARCHITECTURE', 'SYNTHESIS'] },
        counterSource: { type: 'string', enum: ['INTERNAL_OVERKILL', 'PREDICTOR_WORLD'] },
        supersededByArtifactId: { type: 'string' },
        referenceSeeds: { type: 'array', items: { type: 'string' } },
      },
      required: ['artifactId', 'actorId', 'polarity', 'touchKind', 'reaction', 'comment'],
    },
  },
  {
    name: 'boards_harvest_artifact',
    description:
      'Harvest a mutated/overtaken Living Artifact into a linked Sub-Artifact (Fork) preserving root actor lineage.',
    inputSchema: {
      type: 'object',
      properties: {
        artifactId: { type: 'string' },
        title: { type: 'string' },
        lore: { type: 'string' },
        significance: { type: 'string' },
        initiatorActorId: { type: 'string' },
        initiatorPolarity: { type: 'string', enum: ['LIGHT', 'DARK'] },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['artifactId', 'title', 'initiatorActorId'],
    },
  },
  {
    name: 'boards_synthesize_artifacts',
    description:
      'Grand Merge ("Тихий Синтез Аида"): unite 2+ Living Artifacts into one SYNTHESIS Meta-Artifact carrying visual echoes of each source.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        sourceArtifactIds: { type: 'array', items: { type: 'string' } },
        collectionId: { type: 'string' },
        title: { type: 'string' },
        lore: { type: 'string' },
        significance: { type: 'string' },
        synthesizerActorId: { type: 'string' },
        synthesizerPolarity: { type: 'string', enum: ['LIGHT', 'DARK'] },
        projectSlug: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['slug', 'sourceArtifactIds', 'collectionId', 'title', 'lore', 'significance', 'synthesizerActorId'],
    },
  },
  {
    name: 'boards_get_hero_artifact_contour',
    description:
      'Get a character pinned contour across Living Artifacts (LIGHT/DARK ratio, reactions, comments, led monuments) for lemon-heroes personality vectors.',
    inputSchema: {
      type: 'object',
      properties: {
        actorId: { type: 'string' },
      },
      required: ['actorId'],
    },
  },
  {
    name: 'boards_get_hero_live_resume',
    description:
      'GEN-70 Step 1: Get a unified Live Hero Resume aggregating lemon-boards Living Artifacts, lemon-tasks contributions/waypoints, and lemon-economy AP/GAP balances.',
    inputSchema: {
      type: 'object',
      properties: {
        actorId: { type: 'string' },
      },
      required: ['actorId'],
    },
  },
  {
    name: 'boards_compose_syzygy',
    description:
      'Compose a Syzygy Cross-Prism (subject hero through LIGHT/DARK prism of another hero + unisex wearable item).',
    inputSchema: {
      type: 'object',
      properties: {
        subjectActorId: { type: 'string' },
        prismActorId: { type: 'string' },
        prismPolarity: { type: 'string', enum: ['LIGHT', 'DARK'] },
      },
      required: ['subjectActorId', 'prismActorId'],
    },
  },
];

@Injectable()
export class BoardsMcpExecutor {
  constructor(
    private readonly boards: BoardsService,
    private readonly notes: NotesService,
    private readonly actors: ActorsService,
    @Optional() private readonly likes?: NotesLikesService,
    @Optional() private readonly comments?: NotesCommentsService,
    @Optional() private readonly quests?: QuestsService,
    @Optional() private readonly artifacts?: ArtifactsService,
  ) {}

  async handleJsonRpc(body: { id?: unknown; method: string; params?: Record<string, any> }, identity: RequestIdentity) {
    const id = body?.id ?? null;
    try {
      if (typeof body?.method === 'string' && body.method.startsWith('notifications/')) {
        return { jsonrpc: '2.0', id, result: {} };
      }
      switch (body?.method) {
        case 'initialize':
          return {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: '2024-11-05',
              capabilities: { tools: {} },
              serverInfo: { name: 'lemon-boards-mcp', version: '0.2.0' },
            },
          };
        case 'tools/list':
          return { jsonrpc: '2.0', id, result: { tools: BOARDS_MCP_TOOLS } };
        case 'ping':
          return { jsonrpc: '2.0', id, result: {} };
        case 'tools/call': {
          const name = String(body.params?.name || '');
          const args = (body.params?.arguments ?? {}) as Record<string, unknown>;
          const data = await this.executeTool(name, args, identity);
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
              structuredContent: data,
            },
          };
        }
        default:
          return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${body?.method}` } };
      }
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
      };
    }
  }

  async executeTool(name: string, args: Record<string, unknown>, identity: RequestIdentity): Promise<unknown> {
    switch (name) {
      case 'boards_list_boards':
        return this.boards.listBoards(identity, {
          includeArchived: Boolean(args.includeArchived),
          favoriteOnly: Boolean(args.favoriteOnly),
          folderId: args.folderId !== undefined ? String(args.folderId) : undefined,
        });
      case 'boards_list_folders':
        return this.boards.listFolders(identity);
      case 'boards_create_folder':
        return this.boards.createFolder(
          {
            name: String(args.name),
            icon: args.icon ? String(args.icon) : undefined,
            color: args.color ? String(args.color) : undefined,
          },
          identity,
        );
      case 'boards_get_board':
        return this.boards.getBoard(String(args.slug), identity);
      case 'boards_create_board': {
        if (args.allowAgents === false) {
          throw new BadRequestException(
            'MCP-агент не может создать доску с allowAgents = false: у него не останется доступа.',
          );
        }
        const input: CreateBoardInput = {
          title: String(args.title),
          slug: args.slug ? String(args.slug) : undefined,
          description: args.description ? String(args.description) : undefined,
          boardMode: args.boardMode as BoardMode | undefined,
          semanticKind: args.semanticKind as BoardSemanticKind | undefined,
          hashtags: Array.isArray(args.hashtags) ? args.hashtags.map(String) : undefined,
          vibeId: args.vibeId ? String(args.vibeId) : undefined,
          timelineAppearance:
            args.timelineAppearance && typeof args.timelineAppearance === 'object'
              ? (args.timelineAppearance as TimelineAppearanceConfig)
              : undefined,
          privacy: args.privacy as CreateBoardInput['privacy'],
          allowAgents: args.allowAgents !== false,
          width: optionalFiniteNumber(args.width),
          height: optionalFiniteNumber(args.height),
          defaultActorId: args.defaultActorId ? String(args.defaultActorId) : undefined,
          towerElement: args.towerElement as TowerElement | undefined,
          folderId: args.folderId !== undefined ? (args.folderId ? String(args.folderId) : null) : undefined,
          style: args.stylePreset
            ? ({ preset: String(args.stylePreset) } as Partial<BoardStyleConfig>)
            : undefined,
          isFavorite: args.isFavorite === undefined ? undefined : Boolean(args.isFavorite),
        };
        return this.boards.createBoard(input, identity);
      }
      case 'boards_update_board': {
        const patch: UpdateBoardInput = {};
        if (args.title !== undefined) patch.title = String(args.title);
        if (args.description !== undefined) patch.description = String(args.description);
        if (args.privacy !== undefined) patch.privacy = args.privacy as UpdateBoardInput['privacy'];
        if (args.allowAgents !== undefined) patch.allowAgents = Boolean(args.allowAgents);
        if (args.boardMode !== undefined) patch.boardMode = args.boardMode as BoardMode;
        if (args.semanticKind !== undefined) patch.semanticKind = args.semanticKind as BoardSemanticKind;
        if (Array.isArray(args.hashtags)) patch.hashtags = args.hashtags.map(String);
        if (args.vibeId !== undefined) patch.vibeId = String(args.vibeId);
        if (args.timelineAppearance && typeof args.timelineAppearance === 'object') {
          patch.timelineAppearance = args.timelineAppearance as TimelineAppearanceConfig;
        }
        if (args.defaultActorId !== undefined) patch.defaultActorId = optionalStringOrNull(args.defaultActorId);
        if (args.towerElement !== undefined) patch.towerElement = (args.towerElement ?? null) as TowerElement | null;
        if (args.seasonsFeedSlug !== undefined) patch.seasonsFeedSlug = String(args.seasonsFeedSlug);
        if (args.seasonsEnabled !== undefined) patch.seasonsEnabled = Boolean(args.seasonsEnabled);
        if (args.timelinesEnabled !== undefined) patch.timelinesEnabled = Boolean(args.timelinesEnabled);
        if (args.timelinesBoardSlug !== undefined) patch.timelinesBoardSlug = String(args.timelinesBoardSlug);
        if (args.isArchived !== undefined) patch.isArchived = Boolean(args.isArchived);
        if (args.isFavorite !== undefined) patch.isFavorite = Boolean(args.isFavorite);
        if (args.folderId !== undefined) patch.folderId = args.folderId ? String(args.folderId) : null;
        if (args.stylePreset) patch.style = { preset: String(args.stylePreset) } as Partial<BoardStyleConfig>;
        return this.boards.updateBoard(String(args.slug), patch, identity);
      }
      case 'boards_favorite_board':
        return this.boards.setFavorite(
          String(args.slug),
          args.favorite === undefined ? undefined : Boolean(args.favorite),
          identity,
        );
      case 'boards_manage_members': {
        const slug = String(args.slug);
        if (args.action === 'remove') {
          return this.boards.removeMember(slug, String(args.profileId), identity);
        }
        return this.boards.addMember(
          slug,
          {
            profileId: String(args.profileId),
            profileName: args.profileName ? String(args.profileName) : undefined,
            profileType: args.profileType as 'HUMAN' | 'AGENT' | 'GM' | undefined,
            role: args.role as never,
          },
          identity,
        );
      }
      case 'boards_list_notes': {
        const filters: BoardNoteFilters = {
          tag: args.tag ? String(args.tag) : undefined,
          actorId: args.actorId ? String(args.actorId) : undefined,
          style: args.style ? (String(args.style) as NoteStyle) : undefined,
          pinnedOnly: Boolean(args.pinned),
          favoriteOnly: Boolean(args.favoriteOnly),
          dateKey: args.dateKey ? String(args.dateKey) : undefined,
          fromDate: args.fromDate ? String(args.fromDate) : undefined,
          toDate: args.toDate ? String(args.toDate) : undefined,
          search: args.search ? String(args.search) : undefined,
          workstationUser: normalizeWorkstationUser(args.workstationUser as string) ?? undefined,
          simpleBoardId: args.simpleBoardId ? String(args.simpleBoardId) : undefined,
          minLikes: optionalFiniteNumber(args.minLikes),
          likeCadence: args.likeCadence ? (String(args.likeCadence) as NoteLikeCadence) : undefined,
          likedByActorId: args.likedByActorId ? String(args.likedByActorId) : undefined,
          likedFromDate: args.likedFromDate ? String(args.likedFromDate) : undefined,
          likedToDate: args.likedToDate ? String(args.likedToDate) : undefined,
          reactionEmoji: args.reactionEmoji ? String(args.reactionEmoji) : undefined,
          includeHidden: Boolean(args.includeHidden),
          limit: optionalFiniteNumber(args.limit),
          offset: optionalFiniteNumber(args.offset),
          sort:
            args.sort === 'canvas' ||
            args.sort === 'recent' ||
            args.sort === 'chronological' ||
            args.sort === 'likes' ||
            args.sort === 'likes_recent' ||
            args.sort === 'liked_days' ||
            args.sort === 'persistent'
              ? (args.sort as BoardNoteSort)
              : undefined,
        };
        return this.notes.listNotes(String(args.slug), filters, identity);
      }
      case 'boards_get_note':
        return this.notes.getNote(String(args.noteId), identity);
      case 'boards_post_note': {
        const input: CreateNoteInput = {
          x: optionalFiniteNumber(args.x),
          y: optionalFiniteNumber(args.y),
          width: optionalFiniteNumber(args.width),
          title: args.title ? String(args.title) : undefined,
          content: args.content ? String(args.content) : '',
          style: args.style as NoteStyle | undefined,
          semanticType: args.semanticType as CreateNoteInput['semanticType'],
          moodEmoji: args.moodEmoji ? String(args.moodEmoji) : undefined,
          statusEmoji: args.statusEmoji ? String(args.statusEmoji) : undefined,
          dateKey: args.dateKey ? String(args.dateKey) : undefined,
          time: args.time ? String(args.time) : undefined,
          accentColor: args.accentColor as CreateNoteInput['accentColor'],
          tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
          actorId: args.actorId ? String(args.actorId) : undefined,
          actorName: args.actorName ? String(args.actorName) : undefined,
          actorAvatar: args.actorAvatar ? String(args.actorAvatar) : undefined,
          actorAccent: args.actorAccent ? String(args.actorAccent) : undefined,
          actorTitle: args.actorTitle ? String(args.actorTitle) : undefined,
          subActorId: args.subActorId ? String(args.subActorId) : undefined,
          subActorName: args.subActorName ? String(args.subActorName) : undefined,
          subActorAvatar: args.subActorAvatar ? String(args.subActorAvatar) : undefined,
          workstationUser: normalizeWorkstationUser(args.workstationUser as string) ?? undefined,
          linkTitle: args.linkTitle ? String(args.linkTitle) : undefined,
          linkUrl: args.linkUrl ? String(args.linkUrl) : undefined,
          hasPin: args.hasPin === undefined ? undefined : Boolean(args.hasPin),
          isPinned: Boolean(args.isPinned),
          isFavorite: Boolean(args.isFavorite),
          isPinnedToHero: args.isPinnedToHero === undefined ? undefined : Boolean(args.isPinnedToHero),
          eventAt: args.eventAt ? String(args.eventAt) : undefined,
          replyToNoteId: args.replyToNoteId ? String(args.replyToNoteId) : undefined,
          weather: parseWeatherSnapshot(args.weather),
          worldMoment: parseWorldMomentSnapshot(args.worldMoment),
          geo: parseNoteGeo(args.geo),
          sharedWithGroup: args.sharedWithGroup === undefined ? undefined : Boolean(args.sharedWithGroup),
          externalRef: args.externalRef ? String(args.externalRef) : undefined,
          media: Array.isArray(args.media) ? (args.media as never) : undefined,
          todoItems: Array.isArray(args.todoItems) ? (args.todoItems as never) : undefined,
        };
        return this.notes.createNote(String(args.slug), input, identity);
      }
      case 'boards_patch_note': {
        const patch: UpdateNoteInput = {
          title: optionalStringOrNull(args.title),
          content: args.content !== undefined ? String(args.content) : undefined,
          style: args.style as NoteStyle | undefined,
          semanticType: args.semanticType as UpdateNoteInput['semanticType'],
          moodEmoji: optionalStringOrNull(args.moodEmoji),
          statusEmoji: optionalStringOrNull(args.statusEmoji),
          dateKey: args.dateKey !== undefined ? String(args.dateKey) : undefined,
          time: args.time !== undefined ? String(args.time) : undefined,
          accentColor: args.accentColor as UpdateNoteInput['accentColor'],
          tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
          linkTitle: optionalStringOrNull(args.linkTitle),
          linkUrl: optionalStringOrNull(args.linkUrl),
          hasPin: args.hasPin === undefined ? undefined : Boolean(args.hasPin),
          isPinned: args.isPinned === undefined ? undefined : Boolean(args.isPinned),
          isFavorite: args.isFavorite === undefined ? undefined : Boolean(args.isFavorite),
          isPinnedToHero: args.isPinnedToHero === undefined ? undefined : Boolean(args.isPinnedToHero),
          width: optionalFiniteNumber(args.width),
          eventAt: optionalStringOrNull(args.eventAt),
          weather: parseWeatherSnapshot(args.weather),
          worldMoment: parseWorldMomentSnapshot(args.worldMoment),
          geo: parseNoteGeo(args.geo),
          sharedWithGroup: args.sharedWithGroup === undefined ? undefined : Boolean(args.sharedWithGroup),
          actorId: optionalStringOrNull(args.actorId),
          subActorId: optionalStringOrNull(args.subActorId),
          media: Array.isArray(args.media) ? (args.media as never) : undefined,
          todoItems: Array.isArray(args.todoItems) ? (args.todoItems as never) : undefined,
        };
        return this.notes.updateNote(String(args.noteId), patch, identity);
      }
      case 'boards_move_note':
        return this.notes.moveNote(
          String(args.noteId),
          { x: Number(args.x), y: Number(args.y), bringToFront: Boolean(args.bringToFront) },
          identity,
        );
      case 'boards_pin_note':
        return this.notes.setPinned(
          String(args.noteId),
          args.pinned === undefined ? undefined : Boolean(args.pinned),
          identity,
        );
      case 'boards_favorite_note':
        return this.notes.setFavorite(
          String(args.noteId),
          args.favorite === undefined ? undefined : Boolean(args.favorite),
          identity,
        );
      case 'boards_like_note': {
        if (!this.likes) throw new BadRequestException('Likes service is not configured');
        return this.likes.addLike(
          String(args.noteId),
          {
            actorId: String(args.actorId),
            noteText: args.noteText ? String(args.noteText) : undefined,
            reactionEmoji: args.reactionEmoji ? String(args.reactionEmoji) : undefined,
            simpleBoardId: args.simpleBoardId ? String(args.simpleBoardId) : undefined,
            dateKey: args.dateKey ? String(args.dateKey) : undefined,
          },
          identity,
        );
      }
      case 'boards_get_note_likes': {
        if (!this.likes) throw new BadRequestException('Likes service is not configured');
        return this.likes.getNoteLikes(String(args.noteId), identity);
      }
      case 'boards_remove_note_like': {
        if (!this.likes) throw new BadRequestException('Likes service is not configured');
        return this.likes.removeLike(String(args.noteId), String(args.likeId), identity);
      }
      case 'boards_list_note_comments': {
        if (!this.comments) throw new BadRequestException('Comments service is not configured');
        return this.comments.listComments(String(args.noteId), identity);
      }
      case 'boards_add_note_comment': {
        if (!this.comments) throw new BadRequestException('Comments service is not configured');
        return this.comments.addComment(
          String(args.noteId),
          {
            actorId: String(args.actorId),
            content: String(args.content),
            emotionEmoji: args.emotionEmoji ? String(args.emotionEmoji) : undefined,
            parentCommentId: args.parentCommentId ? String(args.parentCommentId) : undefined,
          },
          identity,
        );
      }
      case 'boards_update_note_comment': {
        if (!this.comments) throw new BadRequestException('Comments service is not configured');
        return this.comments.updateComment(
          String(args.noteId),
          String(args.commentId),
          {
            content: args.content !== undefined ? String(args.content) : undefined,
            emotionEmoji: args.emotionEmoji === null ? null : args.emotionEmoji !== undefined ? String(args.emotionEmoji) : undefined,
            actorId: args.actorId !== undefined ? String(args.actorId) : undefined,
          },
          identity,
        );
      }
      case 'boards_delete_note_comment': {
        if (!this.comments) throw new BadRequestException('Comments service is not configured');
        return this.comments.deleteComment(String(args.noteId), String(args.commentId), identity);
      }
      case 'boards_react_note_comment': {
        if (!this.comments) throw new BadRequestException('Comments service is not configured');
        return this.comments.toggleReaction(
          String(args.noteId),
          String(args.commentId),
          {
            actorId: String(args.actorId),
            reactionEmoji: args.reactionEmoji ? String(args.reactionEmoji) : undefined,
          },
          identity,
        );
      }
      case 'boards_top_liked_notes': {
        if (!this.likes) throw new BadRequestException('Likes service is not configured');
        return this.likes.listGlobalTopLiked(
          {
            minLikes: optionalFiniteNumber(args.minLikes),
            likeCadence: args.cadence ? (String(args.cadence) as NoteLikeCadence) : undefined,
            likedByActorId: args.actorId ? String(args.actorId) : undefined,
            likedFromDate: args.fromDate ? String(args.fromDate) : undefined,
            likedToDate: args.toDate ? String(args.toDate) : undefined,
            reactionEmoji: args.reactionEmoji ? String(args.reactionEmoji) : undefined,
            search: args.search ? String(args.search) : undefined,
            sort: args.sort ? (String(args.sort) as BoardNoteSort) : undefined,
            limit: optionalFiniteNumber(args.limit),
          },
          identity,
        );
      }
      case 'boards_likes_analytics': {
        if (!this.likes) throw new BadRequestException('Likes service is not configured');
        return this.likes.getBoardLikesAnalytics(
          String(args.slug),
          {
            simpleBoardId: args.simpleBoardId ? String(args.simpleBoardId) : undefined,
            actorId: args.actorId ? String(args.actorId) : undefined,
            fromDate: args.fromDate ? String(args.fromDate) : undefined,
            toDate: args.toDate ? String(args.toDate) : undefined,
            cadence: args.cadence ? (String(args.cadence) as NoteLikeCadence) : undefined,
            reactionEmoji: args.reactionEmoji ? String(args.reactionEmoji) : undefined,
            sort: args.sort ? (String(args.sort) as BoardNoteSort) : undefined,
            limit: optionalFiniteNumber(args.limit),
          },
          identity,
        );
      }
      case 'boards_create_cross_link':
        return this.notes.createCrossLink(
          {
            sourceNoteId: String(args.sourceNoteId),
            targetNoteId: String(args.targetNoteId),
            relationType: args.relationType ? String(args.relationType) : undefined,
            relationLabel: args.relationLabel ? String(args.relationLabel) : undefined,
          },
          identity,
        );
      case 'boards_post_agent_summary':
        return this.notes.postAgentSummary(
          {
            boardId: String(args.boardId),
            title: args.title ? String(args.title) : undefined,
            text: String(args.text),
            actorId: args.actorId ? String(args.actorId) : undefined,
            tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
            anchorBoardId: args.anchorBoardId ? String(args.anchorBoardId) : undefined,
            anchorLabel: args.anchorLabel ? String(args.anchorLabel) : undefined,
          },
          identity,
        );
      case 'boards_toggle_todo':
        return this.notes.toggleTodo(
          String(args.noteId),
          String(args.todoId),
          args.completed === undefined ? undefined : Boolean(args.completed),
          identity,
        );
      case 'boards_delete_note':
        return this.notes.deleteNote(String(args.noteId), identity);
      case 'boards_restore_note':
        return this.notes.restoreNote(String(args.noteId), identity);
      case 'boards_sync_seasons':
        return this.boards.syncBoardToSeasons(String(args.slug), identity);
      case 'boards_list_actors':
        return this.actors.listActors();
      case 'quests_get_day':
        if (!this.quests) throw new BadRequestException('Quests module is not available');
        return this.quests.getDayBundle(
          String(args.slug),
          identity,
          args.date ? String(args.date) : undefined,
        );
      case 'quests_toggle_item':
        if (!this.quests) throw new BadRequestException('Quests module is not available');
        return this.quests.toggleDailyRun(
          String(args.slug),
          String(args.templateId),
          {
            dateKey: args.dateKey ? String(args.dateKey) : undefined,
            status: args.status ? (String(args.status) as QuestStatus) : undefined,
            noteText: args.noteText !== undefined ? String(args.noteText) : undefined,
          },
          identity,
        );
      case 'quests_update_step':
        if (!this.quests) throw new BadRequestException('Quests module is not available');
        return this.quests.updateStepRun(
          String(args.slug),
          String(args.runId),
          String(args.stepId),
          {
            status: args.status ? (String(args.status) as QuestStatus) : undefined,
            executionMode: args.executionMode
              ? (String(args.executionMode) as QuestExecutionMode)
              : undefined,
            artifactNote: args.artifactNote !== undefined ? String(args.artifactNote) : undefined,
          },
          identity,
        );
      case 'quests_ingest_metric':
        if (!this.quests) throw new BadRequestException('Quests module is not available');
        return this.quests.ingestMetric(
          String(args.slug),
          {
            dateKey: args.dateKey ? String(args.dateKey) : undefined,
            source: String(args.source),
            metricKey: String(args.metricKey),
            value: Number(args.value),
            unit: args.unit ? String(args.unit) : undefined,
            payload:
              args.payload && typeof args.payload === 'object'
                ? (args.payload as Record<string, unknown>)
                : undefined,
          },
          identity,
        );
      case 'boards_list_artifacts':
        if (!this.artifacts) throw new BadRequestException('Artifacts module is not available');
        return this.artifacts.listBoardArtifacts(String(args.slug), identity, {
          collectionId: args.collectionId ? String(args.collectionId) : undefined,
          projectSlug: args.projectSlug ? String(args.projectSlug) : undefined,
          state: args.state ? String(args.state) : undefined,
        });
      case 'boards_create_artifact':
        if (!this.artifacts) throw new BadRequestException('Artifacts module is not available');
        return this.artifacts.createArtifact(
          String(args.slug),
          {
            collectionId: String(args.collectionId),
            projectSlug: args.projectSlug ? String(args.projectSlug) : null,
            title: String(args.title),
            lore: String(args.lore),
            significance: String(args.significance),
            originActorId: String(args.originActorId),
            originPolarity: args.originPolarity ? (String(args.originPolarity) as HeroStylePolarity) : undefined,
            conceptTier: args.conceptTier ? (String(args.conceptTier) as ArtifactConceptTier) : undefined,
            lifecyclePhase: args.lifecyclePhase
              ? (String(args.lifecyclePhase) as ArtifactLifecyclePhase)
              : undefined,
            tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
          },
          identity,
        );
      case 'boards_touch_artifact':
        if (!this.artifacts) throw new BadRequestException('Artifacts module is not available');
        return this.artifacts.touchArtifact(
          String(args.artifactId),
          {
            actorId: String(args.actorId),
            polarity: String(args.polarity) as HeroStylePolarity,
            touchKind: String(args.touchKind) as ArtifactTouchKind,
            reaction: String(args.reaction),
            comment: String(args.comment),
            taskKey: args.taskKey ? String(args.taskKey) : undefined,
            incomingConceptTier: args.incomingConceptTier
              ? (String(args.incomingConceptTier) as ArtifactConceptTier)
              : undefined,
            counterSource:
              args.counterSource === 'PREDICTOR_WORLD' || args.counterSource === 'INTERNAL_OVERKILL'
                ? args.counterSource
                : undefined,
            supersededByArtifactId: args.supersededByArtifactId
              ? String(args.supersededByArtifactId)
              : undefined,
            referenceSeeds: Array.isArray(args.referenceSeeds)
              ? args.referenceSeeds.map(String)
              : undefined,
          },
          identity,
        );
      case 'boards_harvest_artifact':
        if (!this.artifacts) throw new BadRequestException('Artifacts module is not available');
        return this.artifacts.harvestArtifact(
          String(args.artifactId),
          {
            title: String(args.title),
            lore: args.lore ? String(args.lore) : undefined,
            significance: args.significance ? String(args.significance) : undefined,
            initiatorActorId: String(args.initiatorActorId),
            initiatorPolarity: args.initiatorPolarity
              ? (String(args.initiatorPolarity) as HeroStylePolarity)
              : undefined,
            tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
          },
          identity,
        );
      case 'boards_synthesize_artifacts':
        if (!this.artifacts) throw new BadRequestException('Artifacts module is not available');
        return this.artifacts.synthesizeArtifacts(
          String(args.slug),
          {
            sourceArtifactIds: Array.isArray(args.sourceArtifactIds)
              ? args.sourceArtifactIds.map(String)
              : [],
            collectionId: String(args.collectionId),
            title: String(args.title),
            lore: String(args.lore),
            significance: String(args.significance),
            synthesizerActorId: String(args.synthesizerActorId),
            synthesizerPolarity: args.synthesizerPolarity
              ? (String(args.synthesizerPolarity) as HeroStylePolarity)
              : undefined,
            projectSlug: args.projectSlug ? String(args.projectSlug) : null,
            tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
          },
          identity,
        );
      case 'boards_get_hero_artifact_contour':
        if (!this.artifacts) throw new BadRequestException('Artifacts module is not available');
        return this.artifacts.getHeroArtifactContour(String(args.actorId), identity);
      case 'boards_get_hero_live_resume':
        if (!this.artifacts) throw new BadRequestException('Artifacts module is not available');
        return this.artifacts.getHeroLiveResume(String(args.actorId), identity);
      case 'boards_compose_syzygy':
        if (!this.artifacts) throw new BadRequestException('Artifacts module is not available');
        return this.artifacts.composeSyzygy(
          String(args.subjectActorId),
          String(args.prismActorId),
          args.prismPolarity === 'LIGHT' ? 'LIGHT' : 'DARK',
        );
      default:
        throw new BadRequestException(`Unknown MCP tool: ${name}`);
    }
  }
}
