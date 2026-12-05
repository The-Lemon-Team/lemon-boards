/**
 * Lemon Boards — shared domain contracts.
 *
 * These types are used by the NestJS API, the Angular client and the MCP executor,
 * so both sides can never drift on board geometry, privacy or note payloads.
 */

export type BoardPrivacy = 'PUBLIC' | 'PRIVATE';
/**
 * `CANVAS` is the bounded map. `TIMELINE` is a read-only diary backed by a linked
 * Lemon Universe TimeLine: the feed is the whole board, there is no map.
 */
export type BoardKind = 'CANVAS' | 'TIMELINE';
/** Where a note's content was authored: locally or in the linked TimeLine. */
export type NoteOrigin = 'NATIVE' | 'TIMELINES';
export type BoardMemberRole = 'OWNER' | 'EDITOR' | 'MEMBER' | 'AGENT' | 'VIEWER';
export type ProfileType = 'HUMAN' | 'AGENT' | 'GM';
export type WorkstationUser = 'ПК-1' | 'ПК-2' | 'ПК-3';
export type TowerElement = 'GENESIS' | 'EARTH' | 'WATER' | 'FIRE' | 'AIR';

/**
 * Board can stay standalone or project messages into one of the ecosystem feeds.
 * `TIMELINES_SEASONS` is the pass-through mode: Timelines owns the feed projection.
 */
export type BoardIntegrationMode = 'NONE' | 'SEASONS' | 'TIMELINES' | 'TIMELINES_SEASONS';

export type NoteStyle =
  | 'MESSAGE'
  | 'CLUSTER'
  | 'STICKY'
  | 'PHOTO'
  | 'AUDIO'
  | 'VIDEO'
  | 'TODO'
  | 'IDEA'
  | 'CALENDAR';
export type NoteMediaKind = 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';
export type AccentColor = 'lavender' | 'mint' | 'peach' | 'sky' | 'lemon' | 'rose';
export type TodoPriority = 'LOW' | 'MEDIUM' | 'HIGH';

export type BoardThemePreset =
  | 'pastel-day'
  | 'mint-garden'
  | 'lavender-dusk'
  | 'sunset-peach'
  | 'midnight-ink';
export type BoardPattern = 'grid' | 'dots' | 'waves' | 'stars' | 'none';
export type BoardDecoration = 'city' | 'clouds' | 'leaves' | 'sun' | 'stars' | 'none';

/** Full visual configuration of a board (stored as JSONB, editable per board). */
export interface BoardStyleConfig {
  preset: BoardThemePreset;
  /** Three-stop horizontal canvas gradient (left → right). */
  gradient: [string, string, string];
  pattern: BoardPattern;
  /** Hex accent used for primary actions and the active pin. */
  accent: string;
  /** Base tint of frosted note cards. */
  cardTint: string;
  /** Card glass opacity, 0.55 – 0.98. */
  cardOpacity: number;
  /** Dark canvases flip card ink and outline colors. */
  isDark: boolean;
  decorations: BoardDecoration[];
}

export interface BoardMemberView {
  boardId: string;
  profileId: string;
  profileName: string | null;
  profileType: ProfileType;
  role: BoardMemberRole;
  canPost: boolean;
  canPin: boolean;
  addedByProfileId: string | null;
  createdAt: string;
}

/** Link from a note back to the TimeLine entry it mirrors. */
export interface BoardNoteSource {
  system: 'timelines';
  noteId: string;
  /** TimeLine note headline (the `title` column, not the text). */
  title: string | null;
  /** `thought` | `action` — kept for the feed badge. */
  type: string | null;
  /** Browser URL of the linked TimeLine board. */
  url: string | null;
}

export interface BoardView {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  boardKind: BoardKind;
  width: number;
  height: number;
  style: BoardStyleConfig;
  privacy: BoardPrivacy;
  allowAgents: boolean;
  ownerProfileId: string;
  ownerProfileName: string | null;
  defaultActorId: string | null;
  towerElement: TowerElement | null;
  seasonsStreamSlug: string;
  seasonsFeedSlug: string;
  /** When false, notes are not projected into Lemon Seasons. */
  seasonsEnabled: boolean;
  /** When true, the board is mirrored to a Lemon Universe TimeLine board. */
  timelinesEnabled: boolean;
  timelinesBoardId: string | null;
  timelinesBoardSlug: string | null;
  timelinesBoardUrl: string | null;
  /** Link the user pasted when creating a `TIMELINE` board. */
  timelinesLink: string | null;
  /** Last successful pull from the linked TimeLine. */
  timelinesSyncedAt: string | null;
  /** Set once the full history has been pulled; later syncs only refresh the recent window. */
  timelinesBackfilledAt: string | null;
  /** Last pull error, shown as a badge; the feed keeps working on the snapshot. */
  timelinesSyncError: string | null;
  /** Derived mode used by the UI and integration panel. */
  integrationMode: BoardIntegrationMode;
  isArchived: boolean;
  isDefault: boolean;
  notesCount: number;
  pinnedCount: number;
  members: BoardMemberView[];
  createdAt: string;
  updatedAt: string;
}

export interface BoardActor {
  id: string;
  handle: string;
  name: string;
  title: string;
  avatarIcon: string;
  avatarImageUrl: string | null;
  accentColor: string;
  category: string;
  tower: TowerElement | null;
  isLead: boolean;
  quote: string | null;
}

export interface BoardNoteMedia {
  id: string;
  mediaAssetId: string | null;
  url: string;
  thumbnailUrl: string | null;
  filename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  kind: NoteMediaKind;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  caption: string | null;
}

export interface BoardTodoItem {
  id: string;
  title: string;
  completed: boolean;
  priority: TodoPriority;
  createdAt: string;
  completedAt: string | null;
}

export interface BoardTodoStats {
  total: number;
  completed: number;
  pending: number;
  percent: number;
}

export interface BoardNoteView {
  id: string;
  boardId: string;
  x: number;
  y: number;
  zIndex: number;
  width: number;
  style: NoteStyle;
  actorId: string | null;
  actorName: string;
  actorAvatar: string | null;
  actorAccent: string | null;
  actorTitle: string | null;
  workstationUser: WorkstationUser | null;
  authorProfileId: string | null;
  authorProfileName: string | null;
  content: string;
  statusEmoji: string | null;
  accentColor: AccentColor;
  hasPin: boolean;
  isPinned: boolean;
  pinnedAt: string | null;
  tags: string[];
  linkTitle: string | null;
  linkUrl: string | null;
  media: BoardNoteMedia[];
  todoItems: BoardTodoItem[];
  todoStats: BoardTodoStats;
  /** Optional calendar event date (ISO) for CALENDAR notes. */
  eventAt: string | null;
  seasonsNoteId: string | null;
  seasonsSyncedAt: string | null;
  /** Mirrored TimeLines note id when the board has a TimeLines integration. */
  timelinesNoteId: string | null;
  timelinesSyncedAt: string | null;
  origin: NoteOrigin;
  /** Present only for mirrored TimeLine entries. */
  source: BoardNoteSource | null;
  /** When the entry happened (mirrored `dateKey + time`, Moscow time). */
  occurredAt: string | null;
  /** Locally hidden from the diary; the row is kept for restore. */
  hiddenAt: string | null;
  /** Content is authored locally; a mirrored note is read-only. */
  isEditable: boolean;
  createdAt: string;
  updatedAt: string;
}

/* ─────────────────────────── Input contracts ─────────────────────────── */

export interface CreateBoardInput {
  title: string;
  slug?: string;
  description?: string;
  width?: number;
  height?: number;
  style?: Partial<BoardStyleConfig>;
  privacy?: BoardPrivacy;
  allowAgents?: boolean;
  defaultActorId?: string | null;
  towerElement?: TowerElement | null;
  seasonsStreamSlug?: string;
  seasonsFeedSlug?: string;
  seasonsEnabled?: boolean;
  timelinesEnabled?: boolean;
  /** Optional pre-registered TimeLine board (slug or board id); the API can ensure one automatically. */
  timelinesBoardSlug?: string | null;
  timelinesBoardId?: string | null;
  timelinesBoardUrl?: string | null;
  isDefault?: boolean;
}

export type UpdateBoardInput = Partial<CreateBoardInput> & {
  isArchived?: boolean;
};

/** Create a `TIMELINE` board from a pasted TimeLine link/ref and backfill its history. */
export interface CreateBoardFromTimelinesInput {
  link: string;
  title?: string;
}

/** Result of a pull from the linked TimeLine (backfill or incremental sync). */
export interface TimelinesSyncReport {
  boardSlug: string;
  sourceBoardSlug: string | null;
  imported: number;
  updated: number;
  skipped: number;
  /** False when the TimeLine was unreachable; the local snapshot stays intact. */
  synced: boolean;
  backfill: boolean;
  error?: string;
}

export interface BoardMemberInput {
  profileId: string;
  profileName?: string;
  profileType?: ProfileType;
  role?: BoardMemberRole;
  canPost?: boolean;
  canPin?: boolean;
}

export interface CreateNoteMediaInput {
  id?: string;
  mediaAssetId?: string | null;
  url: string;
  thumbnailUrl?: string | null;
  filename?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  kind?: NoteMediaKind;
  durationSeconds?: number | null;
  width?: number | null;
  height?: number | null;
  caption?: string | null;
}

export interface CreateTodoItemInput {
  id?: string;
  title: string;
  completed?: boolean;
  priority?: TodoPriority;
}

export interface CreateNoteInput {
  x: number;
  y: number;
  content?: string;
  style?: NoteStyle;
  accentColor?: AccentColor;
  tags?: string[];
  actorId?: string | null;
  actorName?: string | null;
  actorAvatar?: string | null;
  actorAccent?: string | null;
  actorTitle?: string | null;
  workstationUser?: WorkstationUser | string | null;
  statusEmoji?: string | null;
  linkTitle?: string | null;
  linkUrl?: string | null;
  hasPin?: boolean;
  isPinned?: boolean;
  width?: number;
  /** ISO date/time for CALENDAR notes. */
  eventAt?: string | null;
  media?: CreateNoteMediaInput[];
  todoItems?: CreateTodoItemInput[];
}

export interface UpdateNoteInput {
  content?: string;
  style?: NoteStyle;
  accentColor?: AccentColor;
  tags?: string[];
  statusEmoji?: string | null;
  linkTitle?: string | null;
  linkUrl?: string | null;
  hasPin?: boolean;
  isPinned?: boolean;
  width?: number;
  /** ISO date/time for CALENDAR notes. */
  eventAt?: string | null;
  media?: CreateNoteMediaInput[];
  todoItems?: CreateTodoItemInput[];
  actorId?: string | null;
}

export interface MoveNoteInput {
  x: number;
  y: number;
  bringToFront?: boolean;
}

export interface BoardNoteFilters {
  tag?: string;
  actorId?: string;
  style?: NoteStyle;
  pinnedOnly?: boolean;
  search?: string;
  workstationUser?: WorkstationUser;
  /** Include locally hidden diary entries (they are kept for restore). */
  includeHidden?: boolean;
}

export interface DeckSeasonsSyncStatus {
  connected: boolean;
  baseUrl: string;
  streamSlug: string;
  feedSlug?: string;
  lastSyncedAt?: string | null;
  error?: string;
}

export interface SeasonsSyncResult {
  synced: boolean;
  noteId: string | null;
  feedSlug: string;
  error?: string;
}

/* ─────────────────────── Identity & guardrails ─────────────────────── */

/** Resolved caller of an API/MCP request (headers → context). */
export interface RequestIdentity {
  profileId: string;
  profileName: string;
  profileType: ProfileType;
  workstationUser: WorkstationUser | null;
  isMcp: boolean;
  isTokenAuth: boolean;
  isAdmin: boolean;
}

export interface BoardAccessContext {
  isAdmin?: boolean;
  isAgent?: boolean;
  isMcp?: boolean;
  isTokenAuth?: boolean;
}

export interface BoardPrivacySubject {
  id: string;
  privacy: BoardPrivacy;
  allowAgents?: boolean;
  ownerProfileId?: string | null;
}

export interface BoardMemberPermission {
  boardId: string;
  profileId: string;
  role: BoardMemberRole;
  canPost: boolean;
  canPin?: boolean;
}
