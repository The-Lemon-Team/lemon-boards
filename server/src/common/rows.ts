import {
  AccentColor,
  BoardMemberView,
  BoardNoteMedia,
  BoardNoteSource,
  BoardNoteView,
  BoardStyleConfig,
  BoardTodoItem,
  BoardView,
  NoteMediaKind,
  boardIntegrationMode,
  NoteStyle,
  ProfileType,
  WorkstationUser,
  clampBoardSize,
  computeTodoProgress,
  mediaKindFromMime,
  normalizeAccentColor,
  normalizeBoardKind,
  normalizeBoardStyle,
  normalizeNoteStyle,
  normalizePrivacy,
  normalizeTags,
  normalizeTodoPriority,
  normalizeTowerElement,
  normalizeWorkstationUser,
  parseJsonArray,
} from '@lemon/boards-sdk';

export interface BoardRow {
  id: string;
  slug: string;
  title: string;
  description: string | null;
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
  notes_count?: string | number;
  pinned_count?: string | number;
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
  actor_id: string | null;
  actor_name: string;
  actor_avatar: string | null;
  actor_accent: string | null;
  actor_title: string | null;
  workstation_user: string | null;
  author_profile_id: string | null;
  author_profile_name: string | null;
  content: string;
  status_emoji: string | null;
  accent_color: string;
  has_pin: boolean;
  is_pinned: boolean;
  pinned_at: Date | string | null;
  tags: string[];
  link_title: string | null;
  link_url: string | null;
  media: unknown;
  todo_items: unknown;
  event_at: Date | string | null;
  seasons_note_id: string | null;
  seasons_synced_at: Date | string | null;
  timelines_note_id: string | null;
  timelines_synced_at: Date | string | null;
  source_note_id: string | null;
  occurred_at: Date | string | null;
  source_synced_at: Date | string | null;
  source_payload: unknown;
  hidden_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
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

export function mapBoardRow(row: BoardRow, members: BoardMemberRow[]): BoardView {
  const size = clampBoardSize(Number(row.width), Number(row.height));
  const boardKind = normalizeBoardKind(row.board_kind);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    boardKind,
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
    seasonsEnabled: row.seasons_enabled !== false,
    timelinesEnabled: Boolean(row.timelines_enabled),
    timelinesBoardId: row.timelines_board_id,
    timelinesBoardSlug: row.timelines_board_slug,
    timelinesBoardUrl: row.timelines_board_url,
    timelinesLink: row.timelines_link,
    timelinesSyncedAt: toIso(row.timelines_synced_at),
    timelinesBackfilledAt: toIso(row.timelines_backfilled_at),
    timelinesSyncError: row.timelines_sync_error,
    integrationMode: boardIntegrationMode({
      seasonsEnabled: row.seasons_enabled !== false,
      timelinesEnabled: Boolean(row.timelines_enabled),
      boardKind,
    }),
    isArchived: Boolean(row.is_archived),
    isDefault: Boolean(row.is_default),
    notesCount: Number(row.notes_count ?? 0),
    pinnedCount: Number(row.pinned_count ?? 0),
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

export function mapNoteRow(row: NoteRow): BoardNoteView {
  const createdAt = toIso(row.created_at) ?? new Date().toISOString();
  const todoItems = normalizeTodoRows(row.todo_items, createdAt);
  const payload = parseSourcePayload(row.source_payload);
  const source: BoardNoteSource | null = row.source_note_id
    ? {
        system: 'timelines',
        noteId: row.source_note_id,
        title: typeof payload.title === 'string' ? payload.title : null,
        type: typeof payload.type === 'string' ? payload.type : null,
        url: typeof payload.url === 'string' ? payload.url : null,
      }
    : null;
  return {
    id: row.id,
    boardId: row.board_id,
    x: Number(row.x),
    y: Number(row.y),
    zIndex: Number(row.z_index),
    width: Number(row.width),
    style: normalizeNoteStyle(row.style) as NoteStyle,
    actorId: row.actor_id,
    actorName: row.actor_name,
    actorAvatar: row.actor_avatar,
    actorAccent: row.actor_accent,
    actorTitle: row.actor_title,
    workstationUser: normalizeWorkstationUser(row.workstation_user) as WorkstationUser | null,
    authorProfileId: row.author_profile_id,
    authorProfileName: row.author_profile_name,
    content: row.content ?? '',
    statusEmoji: row.status_emoji,
    accentColor: normalizeAccentColor(row.accent_color) as AccentColor,
    hasPin: Boolean(row.has_pin),
    isPinned: Boolean(row.is_pinned),
    pinnedAt: toIso(row.pinned_at),
    tags: normalizeTags(row.tags),
    linkTitle: row.link_title,
    linkUrl: row.link_url,
    media: normalizeMediaRows(row.media),
    todoItems,
    todoStats: computeTodoProgress(todoItems),
    eventAt: toIso(row.event_at),
    seasonsNoteId: row.seasons_note_id,
    seasonsSyncedAt: toIso(row.seasons_synced_at),
    timelinesNoteId: row.timelines_note_id,
    timelinesSyncedAt: toIso(row.timelines_synced_at),
    origin: source ? 'TIMELINES' : 'NATIVE',
    source,
    occurredAt: toIso(row.occurred_at),
    hiddenAt: toIso(row.hidden_at),
    isEditable: source === null,
    createdAt,
    updatedAt: toIso(row.updated_at) ?? createdAt,
  };
}
