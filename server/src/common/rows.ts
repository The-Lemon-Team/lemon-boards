import {
  AccentColor,
  BoardCrossRefView,
  BoardCommentReactionEventView,
  BoardFolderRef,
  BoardFolderView,
  BoardMemberView,
  BoardNoteCommentPreview,
  BoardNoteCommentReactionSummary,
  BoardNoteCommentView,
  BoardNoteLikeEventView,
  BoardNoteMedia,
  BoardNoteSource,
  BoardNoteView,
  BoardStyleConfig,
  BoardTodoItem,
  BoardView,
  NoteLikeActorPreview,
  NoteLikeActorSnapshot,
  NoteLikeCadence,
  NoteMediaKind,
  NoteReactionSummary,
  NoteSemanticType,
  NoteWeatherSnapshot,
  NoteWorldMomentSnapshot,
  boardIntegrationMode,
  NoteStyle,
  ProfileType,
  WorkstationUser,
  clampBoardSize,
  computeTodoProgress,
  getMoscowDateAndTime,
  mediaKindFromMime,
  normalizeAccentColor,
  normalizeBoardAttachments,
  normalizeBoardKind,
  normalizeBoardMode,
  normalizeBoardSemanticKind,
  normalizeBoardStyle,
  normalizeDesktopConfig,
  normalizeEmotionEmoji,
  normalizeFilterPresets,
  normalizeFolderColor,
  normalizeFolderIcon,
  normalizeNoteSemanticType,
  normalizeSatellites,
  normalizeNoteStyle,
  normalizePrivacy,
  normalizeReactionEmoji,
  normalizeSimpleBoards,
  normalizeTags,
  normalizeTimelineAppearance,
  normalizeTodoPriority,
  normalizeTowerElement,
  normalizeWorkstationUser,
  parseJsonArray,
  parseTimeToMinutes,
} from '@lemon/boards-sdk';

export interface BoardFolderRow {
  id: string;
  slug: string;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
  owner_profile_id: string | null;
  boards_count?: string | number;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface BoardRow {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  folder_id?: string | null;
  folder_ids?: string[] | null;
  folders_json?: unknown;
  folder_name?: string | null;
  folder_icon?: string | null;
  folder_color?: string | null;
  width: number;
  height: number;
  style: unknown;
  privacy: string;
  allow_agents: boolean;
  owner_profile_id: string;
  owner_profile_name: string | null;
  default_actor_id: string | null;
  tower_element: string | null;
  seasons_stream_slug: string;
  seasons_feed_slug: string;
  seasons_enabled: boolean;
  board_kind: string;
  board_mode?: string | null;
  semantic_kind?: string | null;
  hashtags?: string[] | null;
  vibe_id?: string | null;
  timeline_appearance?: unknown;
  filter_presets?: unknown;
  desktop_config?: unknown;
  simple_boards?: unknown;
  satellites?: unknown;
  attachments?: unknown;
  flow_id?: string | null;
  timelines_enabled: boolean;
  timelines_board_id: string | null;
  timelines_board_slug: string | null;
  timelines_board_url: string | null;
  timelines_link: string | null;
  timelines_synced_at: Date | string | null;
  timelines_backfilled_at: Date | string | null;
  timelines_sync_error: string | null;
  is_archived: boolean;
  is_default: boolean;
  is_favorite?: boolean;
  favorited_at?: Date | string | null;
  notes_count?: string | number;
  pinned_count?: string | number;
  favorite_count?: string | number;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface BoardMemberRow {
  board_id: string;
  profile_id: string;
  profile_name: string | null;
  profile_type: string;
  role: string;
  can_post: boolean;
  can_pin: boolean;
  added_by_profile_id: string | null;
  created_at: Date | string;
}

export interface NoteRow {
  id: string;
  board_id: string;
  x: number;
  y: number;
  z_index: number;
  width: number;
  style: string;
  title?: string | null;
  semantic_type?: string | null;
  mood_emoji?: string | null;
  date_key?: string | null;
  time?: string | null;
  time_minutes?: number | null;
  actor_id: string | null;
  actor_name: string;
  actor_avatar: string | null;
  actor_accent: string | null;
  actor_title: string | null;
  sub_actor_id?: string | null;
  sub_actor_name?: string | null;
  sub_actor_avatar?: string | null;
  workstation_user: string | null;
  author_profile_id: string | null;
  author_profile_name: string | null;
  content: string;
  status_emoji: string | null;
  accent_color: string;
  has_pin: boolean;
  is_pinned: boolean;
  pinned_at: Date | string | null;
  is_favorite?: boolean;
  favorited_at?: Date | string | null;
  is_pinned_to_hero?: boolean;
  likes_count?: number | string;
  liked_days_count?: number | string;
  first_liked_at?: Date | string | null;
  last_liked_at?: Date | string | null;
  like_cadence?: string | null;
  like_actors_preview?: unknown;
  reactions_summary?: unknown;
  comments_count?: number | string;
  last_comment_at?: Date | string | null;
  comments_preview?: unknown;
  tags: string[];
  link_title: string | null;
  link_url: string | null;
  media: unknown;
  todo_items: unknown;
  event_at: Date | string | null;
  reply_to_note_id?: string | null;
  reply_to_author_name?: string | null;
  reply_to_text_snippet?: string | null;
  weather?: unknown;
  world_moment?: unknown;
  shared_with_group?: boolean;
  external_ref?: string | null;
  seasons_note_id: string | null;
  seasons_synced_at: Date | string | null;
  timelines_note_id: string | null;
  timelines_synced_at: Date | string | null;
  source_note_id: string | null;
  occurred_at: Date | string | null;
  source_synced_at: Date | string | null;
  source_payload: unknown;
  hidden_at: Date | string | null;
  deleted_at?: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface NoteLikeRow {
  id: string;
  note_id: string;
  board_id: string;
  actor_id: string;
  actor_meta: unknown;
  profile_id: string;
  profile_name: string | null;
  simple_board_id: string | null;
  date_key: string;
  reaction_emoji?: string | null;
  note_text: string | null;
  seasons_like_id: string | null;
  created_at: Date | string;
  revoked_at: Date | string | null;
}

export interface NoteCommentRow {
  id: string;
  note_id: string;
  board_id: string;
  parent_comment_id: string | null;
  actor_id: string;
  actor_meta: unknown;
  profile_id: string;
  profile_name: string | null;
  content: string;
  emotion_emoji: string | null;
  reactions_summary: unknown;
  reactions_count: number | string;
  created_at: Date | string;
  updated_at: Date | string;
  deleted_at: Date | string | null;
}

export interface CommentReactionRow {
  id: string;
  comment_id: string;
  note_id: string;
  board_id: string;
  actor_id: string;
  actor_meta: unknown;
  profile_id: string;
  reaction_emoji: string;
  created_at: Date | string;
  revoked_at: Date | string | null;
}

export interface CrossLinkRow {
  id: string;
  source_board_id: string;
  source_note_id: string;
  target_board_id: string;
  target_note_id: string;
  relation_type: string;
  relation_label: string | null;
  preview_cache: unknown;
  created_at: Date | string;
  target_board_slug?: string | null;
  target_board_title?: string | null;
  target_time?: string | null;
  target_date_key?: string | null;
  target_snippet?: string | null;
}

export function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function mapMemberRow(row: BoardMemberRow): BoardMemberView {
  return {
    boardId: row.board_id,
    profileId: row.profile_id,
    profileName: row.profile_name,
    profileType: (['HUMAN', 'AGENT', 'GM'].includes(row.profile_type) ? row.profile_type : 'HUMAN') as ProfileType,
    role: (['OWNER', 'EDITOR', 'MEMBER', 'AGENT', 'VIEWER'].includes(row.role) ? row.role : 'MEMBER') as BoardMemberView['role'],
    canPost: Boolean(row.can_post),
    canPin: Boolean(row.can_pin),
    addedByProfileId: row.added_by_profile_id,
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
  };
}

export function mapFolderRow(row: BoardFolderRow): BoardFolderView {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    icon: normalizeFolderIcon(row.icon),
    color: normalizeFolderColor(row.color),
    sortOrder: Number(row.sort_order ?? 0),
    ownerProfileId: row.owner_profile_id ?? null,
    boardsCount: Number(row.boards_count ?? 0),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
  };
}

export function mapBoardRow(row: BoardRow, members: BoardMemberRow[]): BoardView {
  const size = clampBoardSize(Number(row.width), Number(row.height));
  const boardKind = normalizeBoardKind(row.board_kind);
  const boardMode = normalizeBoardMode(row.board_mode, boardKind);
  const parsedFolders = parseJsonArray<Record<string, unknown>>(row.folders_json, [])
    .filter((f) => f && typeof f.id === 'string' && typeof f.name === 'string')
    .map<BoardFolderRef>((f) => ({
      id: String(f.id),
      name: String(f.name),
      icon: normalizeFolderIcon(typeof f.icon === 'string' ? f.icon : null),
      color: normalizeFolderColor(typeof f.color === 'string' ? f.color : null),
    }));
  const rawIds = Array.isArray(row.folder_ids)
    ? row.folder_ids.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : [];
  const folderIds = rawIds.length
    ? Array.from(new Set(rawIds))
    : parsedFolders.length
      ? parsedFolders.map((f) => f.id)
      : row.folder_id
        ? [row.folder_id]
        : [];
  const primaryFolder = parsedFolders[0] ?? null;
  const primaryFolderId = folderIds[0] ?? row.folder_id ?? null;

  const timelineAppearance = normalizeTimelineAppearance(row.timeline_appearance);
  const desktopConfig = normalizeDesktopConfig(row.desktop_config, size.width, size.height);
  const satellites = normalizeSatellites(row.satellites ?? null, size.width, size.height, {
    legacyDesktopWidgets: desktopConfig.widgets,
    defaultWeatherLocation: timelineAppearance.weatherLocation,
  });

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    folderId: primaryFolderId,
    folderIds,
    folders: parsedFolders,
    folderName: primaryFolder?.name ?? row.folder_name ?? null,
    folderIcon: primaryFolder?.icon ?? (row.folder_icon ? normalizeFolderIcon(row.folder_icon) : null),
    folderColor: primaryFolder?.color ?? (row.folder_color ? normalizeFolderColor(row.folder_color) : null),
    boardKind,
    boardMode,
    semanticKind: normalizeBoardSemanticKind(row.semantic_kind),
    hashtags: normalizeTags(row.hashtags ?? []),
    vibeId: row.vibe_id?.trim() || 'CHRONO_DAYFLOW',
    timelineAppearance,
    filterPresets: normalizeFilterPresets(row.filter_presets),
    desktopConfig,
    simpleBoards: normalizeSimpleBoards(row.simple_boards, size.width, size.height),
    satellites,
    attachments: normalizeBoardAttachments(row.attachments),
    flowId: row.flow_id ?? null,
    width: size.width,
    height: size.height,
    style: normalizeBoardStyle(row.style as Partial<BoardStyleConfig> | null),
    privacy: normalizePrivacy(row.privacy),
    allowAgents: Boolean(row.allow_agents),
    ownerProfileId: row.owner_profile_id,
    ownerProfileName: row.owner_profile_name,
    defaultActorId: row.default_actor_id,
    towerElement: normalizeTowerElement(row.tower_element),
    seasonsStreamSlug: row.seasons_stream_slug,
    seasonsFeedSlug: row.seasons_feed_slug,
    seasonsEnabled: row.seasons_enabled === true,
    timelinesEnabled: Boolean(row.timelines_enabled),
    timelinesBoardId: row.timelines_board_id,
    timelinesBoardSlug: row.timelines_board_slug,
    timelinesBoardUrl: row.timelines_board_url,
    timelinesLink: row.timelines_link,
    timelinesSyncedAt: toIso(row.timelines_synced_at),
    timelinesBackfilledAt: toIso(row.timelines_backfilled_at),
    timelinesSyncError: row.timelines_sync_error,
    integrationMode: boardIntegrationMode({
      seasonsEnabled: row.seasons_enabled === true,
      timelinesEnabled: Boolean(row.timelines_enabled),
      boardKind,
    }),
    isArchived: Boolean(row.is_archived),
    isDefault: Boolean(row.is_default),
    isFavorite: Boolean(row.is_favorite),
    favoritedAt: toIso(row.favorited_at),
    notesCount: Number(row.notes_count ?? 0),
    pinnedCount: Number(row.pinned_count ?? 0),
    favoriteCount: Number(row.favorite_count ?? row.pinned_count ?? 0),
    members: members.map(mapMemberRow),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
  };
}

export function normalizeTodoRows(raw: unknown, fallbackCreatedAt: string): BoardTodoItem[] {
  const list = parseJsonArray<Record<string, unknown>>(raw);
  const result: BoardTodoItem[] = [];
  list.forEach((item, index) => {
    const title = String(item?.title ?? '').trim();
    if (!title) return;
    const completed = Boolean(item?.completed);
    result.push({
      id: String(item?.id ?? `todo-${index + 1}`),
      title: title.slice(0, 240),
      completed,
      priority: normalizeTodoPriority(item?.priority as string | undefined),
      createdAt: toIso(item?.createdAt as string | Date | null) ?? fallbackCreatedAt,
      completedAt: completed ? toIso(item?.completedAt as string | Date | null) ?? fallbackCreatedAt : null,
    });
  });
  return result;
}

export function normalizeMediaRows(raw: unknown): BoardNoteMedia[] {
  const list = parseJsonArray<Record<string, unknown>>(raw);
  const result: BoardNoteMedia[] = [];
  list.forEach((item, index) => {
    const url = String(item?.url ?? '').trim();
    if (!url) return;
    const mimeType = item?.mimeType ? String(item.mimeType) : null;
    const kind = (['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'].includes(String(item?.kind ?? ''))
      ? item.kind
      : mediaKindFromMime(mimeType)) as NoteMediaKind;
    result.push({
      id: String(item?.id ?? `media-${index + 1}`),
      mediaAssetId: item?.mediaAssetId ? String(item.mediaAssetId) : null,
      url,
      thumbnailUrl: item?.thumbnailUrl ? String(item.thumbnailUrl) : null,
      filename: item?.filename ? String(item.filename) : null,
      mimeType,
      sizeBytes: Number.isFinite(Number(item?.sizeBytes)) ? Number(item.sizeBytes) : null,
      kind,
      durationSeconds: Number.isFinite(Number(item?.durationSeconds)) ? Number(item.durationSeconds) : null,
      width: Number.isFinite(Number(item?.width)) ? Number(item.width) : null,
      height: Number.isFinite(Number(item?.height)) ? Number(item.height) : null,
      caption: item?.caption ? String(item.caption).slice(0, 280) : null,
    });
  });
  return result;
}

export function parseSourcePayload(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return {};
}

export function parseJsonObject(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function mapNoteLikeRow(row: NoteLikeRow): BoardNoteLikeEventView {
  const rawMeta = parseJsonObject(row.actor_meta) ?? {};
  const actorMeta: NoteLikeActorSnapshot = {
    name: typeof rawMeta.name === 'string' && rawMeta.name.trim() ? rawMeta.name.trim() : row.actor_id,
    avatar: typeof rawMeta.avatar === 'string' ? rawMeta.avatar : null,
    avatarUrl: typeof rawMeta.avatarUrl === 'string' ? rawMeta.avatarUrl : null,
    accent: typeof rawMeta.accent === 'string' ? rawMeta.accent : null,
    title: typeof rawMeta.title === 'string' ? rawMeta.title : null,
  };
  return {
    id: row.id,
    noteId: row.note_id,
    boardId: row.board_id,
    actorId: row.actor_id,
    actorMeta,
    profileId: row.profile_id,
    profileName: row.profile_name,
    simpleBoardId: row.simple_board_id,
    dateKey: row.date_key,
    reactionEmoji: normalizeReactionEmoji(row.reaction_emoji),
    noteText: row.note_text,
    seasonsLikeId: row.seasons_like_id,
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
  };
}

function normalizeLikeActorsPreview(raw: unknown): NoteLikeActorPreview[] {
  const items = parseJsonArray<Record<string, unknown>>(raw, []);
  return items
    .filter((entry) => entry && typeof entry.actorId === 'string')
    .map((entry) => ({
      actorId: String(entry.actorId),
      actorName: typeof entry.actorName === 'string' ? entry.actorName : String(entry.actorId),
      actorAvatar: typeof entry.actorAvatar === 'string' ? entry.actorAvatar : null,
      actorAccent: typeof entry.actorAccent === 'string' ? entry.actorAccent : null,
      count: Math.max(0, Number(entry.count ?? 0)),
    }))
    .filter((entry) => entry.count > 0);
}

function normalizeReactionsSummary(raw: unknown): NoteReactionSummary[] {
  const items = parseJsonArray<Record<string, unknown>>(raw, []);
  return items
    .filter((entry) => entry && typeof entry.emoji === 'string')
    .map((entry) => ({
      emoji: normalizeReactionEmoji(String(entry.emoji)),
      count: Math.max(0, Number(entry.count ?? 0)),
      actors: normalizeLikeActorsPreview(entry.actors),
    }))
    .filter((entry) => entry.count > 0);
}

function normalizeCommentsPreview(raw: unknown): BoardNoteCommentPreview[] {
  const items = parseJsonArray<Record<string, unknown>>(raw, []);
  return items
    .filter((entry) => entry && typeof entry.id === 'string')
    .map((entry) => ({
      id: String(entry.id),
      actorId: typeof entry.actorId === 'string' ? entry.actorId : 'actor-alexey',
      actorName: typeof entry.actorName === 'string' ? entry.actorName : 'Персонаж',
      actorAvatar: typeof entry.actorAvatar === 'string' ? entry.actorAvatar : null,
      actorAccent: typeof entry.actorAccent === 'string' ? entry.actorAccent : null,
      emotionEmoji: typeof entry.emotionEmoji === 'string' ? normalizeEmotionEmoji(entry.emotionEmoji) : null,
      contentSnippet: typeof entry.contentSnippet === 'string' ? entry.contentSnippet : '',
      createdAt: toIso(entry.createdAt as string | Date | null) ?? new Date().toISOString(),
    }));
}

export function mapNoteCommentRow(row: NoteCommentRow): BoardNoteCommentView {
  const rawMeta = parseJsonObject(row.actor_meta) ?? {};
  const actorMeta: NoteLikeActorSnapshot = {
    name: typeof rawMeta.name === 'string' && rawMeta.name.trim() ? rawMeta.name.trim() : row.actor_id,
    avatar: typeof rawMeta.avatar === 'string' ? rawMeta.avatar : null,
    avatarUrl: typeof rawMeta.avatarUrl === 'string' ? rawMeta.avatarUrl : null,
    accent: typeof rawMeta.accent === 'string' ? rawMeta.accent : null,
    title: typeof rawMeta.title === 'string' ? rawMeta.title : null,
  };
  const createdAt = toIso(row.created_at) ?? new Date().toISOString();
  const updatedAt = toIso(row.updated_at) ?? createdAt;
  const createdMs = new Date(createdAt).getTime();
  const updatedMs = new Date(updatedAt).getTime();
  return {
    id: row.id,
    noteId: row.note_id,
    boardId: row.board_id,
    parentCommentId: row.parent_comment_id ?? null,
    actorId: row.actor_id,
    actorMeta,
    profileId: row.profile_id,
    profileName: row.profile_name ?? null,
    content: row.content ?? '',
    emotionEmoji: normalizeEmotionEmoji(row.emotion_emoji),
    reactionsSummary: normalizeReactionsSummary(row.reactions_summary) as BoardNoteCommentReactionSummary[],
    reactionsCount: Math.max(0, Number(row.reactions_count ?? 0)),
    createdAt,
    updatedAt,
    isEdited: Number.isFinite(createdMs) && Number.isFinite(updatedMs) && updatedMs - createdMs > 1000,
  };
}

export function mapCommentReactionRow(row: CommentReactionRow): BoardCommentReactionEventView {
  const rawMeta = parseJsonObject(row.actor_meta) ?? {};
  return {
    id: row.id,
    commentId: row.comment_id,
    noteId: row.note_id,
    boardId: row.board_id,
    actorId: row.actor_id,
    actorMeta: {
      name: typeof rawMeta.name === 'string' && rawMeta.name.trim() ? rawMeta.name.trim() : row.actor_id,
      avatar: typeof rawMeta.avatar === 'string' ? rawMeta.avatar : null,
      avatarUrl: typeof rawMeta.avatarUrl === 'string' ? rawMeta.avatarUrl : null,
      accent: typeof rawMeta.accent === 'string' ? rawMeta.accent : null,
      title: typeof rawMeta.title === 'string' ? rawMeta.title : null,
    },
    profileId: row.profile_id,
    reactionEmoji: normalizeReactionEmoji(row.reaction_emoji),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
  };
}

const VALID_CADENCES = new Set<NoteLikeCadence>(['none', 'once', 'daily', 'weekly', 'persistent', 'recurring']);

export function mapCrossLinkRow(row: CrossLinkRow): BoardCrossRefView {
  const cache = parseJsonObject(row.preview_cache) ?? {};
  return {
    id: row.id,
    sourceBoardId: row.source_board_id,
    sourceNoteId: row.source_note_id,
    targetBoardId: row.target_board_id,
    targetBoardSlug: row.target_board_slug ?? (typeof cache.targetBoardSlug === 'string' ? cache.targetBoardSlug : null),
    targetBoardTitle: row.target_board_title ?? (typeof cache.targetBoardTitle === 'string' ? cache.targetBoardTitle : null),
    targetNoteId: row.target_note_id,
    targetTime: row.target_time ?? (typeof cache.targetTime === 'string' ? cache.targetTime : null),
    targetDateKey: row.target_date_key ?? (typeof cache.targetDateKey === 'string' ? cache.targetDateKey : null),
    targetSnippet: row.target_snippet ?? (typeof cache.targetSnippet === 'string' ? cache.targetSnippet : null),
    relationType: row.relation_type || 'CHILD_SESSION',
    relationLabel: row.relation_label,
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
  };
}

export function mapNoteRow(row: NoteRow, crossRefs: BoardCrossRefView[] = []): BoardNoteView {
  const createdAt = toIso(row.created_at) ?? new Date().toISOString();
  const todoItems = normalizeTodoRows(row.todo_items, createdAt);
  const payload = parseSourcePayload(row.source_payload);
  const style = normalizeNoteStyle(row.style) as NoteStyle;
  const rawDateKey = row.date_key?.trim() || '';
  const rawTime = row.time?.trim() || '';
  let dateKey = rawDateKey;
  let time = rawTime;
  if (!dateKey || !time) {
    const fallbackAnchor = new Date(toIso(row.occurred_at) ?? createdAt);
    const moscow = getMoscowDateAndTime(fallbackAnchor);
    if (!dateKey) dateKey = moscow.dateKey;
    if (!time) time = moscow.time;
  }
  const timeMinutes = Number.isFinite(Number(row.time_minutes))
    ? Number(row.time_minutes)
    : parseTimeToMinutes(time);
  const source: BoardNoteSource | null = row.source_note_id
    ? {
        system: 'timelines',
        noteId: row.source_note_id,
        title: typeof payload.title === 'string' ? payload.title : null,
        type: typeof payload.type === 'string' ? payload.type : null,
        url: typeof payload.url === 'string' ? payload.url : null,
      }
    : null;
  const weather = parseJsonObject(row.weather) as NoteWeatherSnapshot | null;
  const worldMoment = parseJsonObject(row.world_moment) as NoteWorldMomentSnapshot | null;
  return {
    id: row.id,
    boardId: row.board_id,
    x: Number(row.x),
    y: Number(row.y),
    zIndex: Number(row.z_index),
    width: Number(row.width),
    style,
    title: row.title ?? (typeof payload.title === 'string' ? payload.title : null),
    semanticType: normalizeNoteSemanticType(
      row.semantic_type ?? (typeof payload.type === 'string' ? payload.type : undefined),
      style,
    ) as NoteSemanticType,
    moodEmoji: row.mood_emoji ?? row.status_emoji ?? null,
    dateKey,
    time,
    timeMinutes,
    actorId: row.actor_id,
    actorName: row.actor_name,
    actorAvatar: row.actor_avatar,
    actorAccent: row.actor_accent,
    actorTitle: row.actor_title,
    subActorId: row.sub_actor_id ?? null,
    subActorName: row.sub_actor_name ?? null,
    subActorAvatar: row.sub_actor_avatar ?? null,
    workstationUser: normalizeWorkstationUser(row.workstation_user) as WorkstationUser | null,
    authorProfileId: row.author_profile_id,
    authorProfileName: row.author_profile_name,
    content: row.content ?? '',
    statusEmoji: row.status_emoji,
    accentColor: normalizeAccentColor(row.accent_color) as AccentColor,
    hasPin: Boolean(row.has_pin),
    isPinned: Boolean(row.is_pinned),
    pinnedAt: toIso(row.pinned_at),
    isFavorite: Boolean(row.is_favorite),
    favoritedAt: toIso(row.favorited_at),
    isPinnedToHero: Boolean(row.is_pinned_to_hero),
    likesCount: Math.max(0, Number(row.likes_count ?? 0)),
    likedDaysCount: Math.max(0, Number(row.liked_days_count ?? 0)),
    firstLikedAt: toIso(row.first_liked_at),
    lastLikedAt: toIso(row.last_liked_at),
    likeCadence: VALID_CADENCES.has(row.like_cadence as NoteLikeCadence)
      ? (row.like_cadence as NoteLikeCadence)
      : 'none',
    likeActorsPreview: normalizeLikeActorsPreview(row.like_actors_preview),
    reactionsSummary: normalizeReactionsSummary(row.reactions_summary),
    commentsCount: Math.max(0, Number(row.comments_count ?? 0)),
    lastCommentAt: toIso(row.last_comment_at),
    commentsPreview: normalizeCommentsPreview(row.comments_preview),
    tags: normalizeTags(row.tags),
    linkTitle: row.link_title,
    linkUrl: row.link_url,
    media: normalizeMediaRows(row.media),
    todoItems,
    todoStats: computeTodoProgress(todoItems),
    eventAt: toIso(row.event_at),
    replyToNoteId: row.reply_to_note_id ?? null,
    replyToAuthorName: row.reply_to_author_name ?? null,
    replyToTextSnippet: row.reply_to_text_snippet ?? null,
    weather,
    worldMoment,
    sharedWithGroup: Boolean(row.shared_with_group),
    crossRefs,
    externalRef: row.external_ref ?? null,
    seasonsNoteId: row.seasons_note_id,
    seasonsSyncedAt: toIso(row.seasons_synced_at),
    timelinesNoteId: row.timelines_note_id,
    timelinesSyncedAt: toIso(row.timelines_synced_at),
    origin: source ? 'TIMELINES' : 'NATIVE',
    source,
    occurredAt: toIso(row.occurred_at) ?? createdAt,
    hiddenAt: toIso(row.hidden_at),
    isEditable: source === null,
    createdAt,
    updatedAt: toIso(row.updated_at) ?? createdAt,
  };
}
