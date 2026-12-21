/**
 * Lemon Boards — shared domain contracts.
 *
 * These types are used by the NestJS API, the Angular client and the MCP executor,
 * so both sides can never drift on board geometry, privacy or note payloads.
 */

export type BoardPrivacy = 'PUBLIC' | 'PRIVATE';
/**
 * `CANVAS` is a native read-write board (which can be displayed in `SIMPLE`, `VERTICAL_TIMELINE`,
 * or `HORIZONTAL_TIMELINE` mode). `TIMELINE` is reserved for legacy pull-only external diary
 * mirrors created from a TimeLine URL.
 */
export type BoardKind = 'CANVAS' | 'TIMELINE';
/** Unified presentation & interaction mode of a Lemon Board. */
export type BoardMode =
  | 'SIMPLE'
  | 'VERTICAL_TIMELINE'
  | 'HORIZONTAL_TIMELINE'
  | 'DIARY'
  | 'DESKTOP'
  | 'QUESTS'
  | 'GLOBE';

export type BoardDesktopWidgetKind =
  | 'ALL_NOTES_STACK'
  | 'COLLECTION_STACK'
  | 'FILTER_STACK'
  | 'MANUAL_STACK'
  | 'MEDIA_GALLERY'
  | 'WEATHER_SATELLITE'
  | 'TOP_LIKED_STACK'
  | 'TRASH'
  | 'FILES_BOARD'
  | 'QUEST_ROUTINE'
  | 'QUEST_CHECKLIST'
  | 'QUEST_HABIT_TREND';

export interface BoardAttachmentItem {
  id: string;
  mediaAssetId: string | null;
  url: string;
  thumbnailUrl: string | null;
  filename: string;
  mimeType: string | null;
  sizeBytes: number | null;
  kind: NoteMediaKind;
  title: string | null;
  description: string | null;
  category: string | null;
  pinned: boolean;
  addedByProfileId: string | null;
  addedByProfileName: string | null;
  createdAt: string;
}

export interface CreateBoardAttachmentInput {
  id?: string;
  mediaAssetId?: string | null;
  url: string;
  thumbnailUrl?: string | null;
  filename: string;
  mimeType?: string | null;
  sizeBytes?: number | null;
  kind?: NoteMediaKind;
  title?: string | null;
  description?: string | null;
  category?: string | null;
  pinned?: boolean;
}

export interface UpdateBoardAttachmentInput {
  title?: string | null;
  description?: string | null;
  category?: string | null;
  pinned?: boolean;
}

export type NoteLikeCadence = 'none' | 'once' | 'daily' | 'weekly' | 'persistent' | 'recurring';
export type BoardNoteSort =
  | 'canvas'
  | 'recent'
  | 'chronological'
  | 'likes'
  | 'likes_recent'
  | 'liked_days'
  | 'persistent';

export interface BoardFilterPresetCriteria {
  tag?: string | null;
  tags?: string[] | null;
  excludeTags?: string[] | null;
  actorId?: string | null;
  style?: NoteStyle | null;
  pinnedOnly?: boolean;
  favoriteOnly?: boolean;
  search?: string | null;
  minLikes?: number | null;
  likeCadence?: NoteLikeCadence | null;
  likedByActorId?: string | null;
  reactionEmoji?: string | null;
  sort?: BoardNoteSort | null;
}

export interface BoardFilterPreset {
  id: string;
  name: string;
  icon: string;
  criteria: BoardFilterPresetCriteria;
}

export interface BoardDesktopWidget {
  id: string;
  kind: BoardDesktopWidgetKind;
  title: string;
  x: number;
  y: number;
  width: number;
  height?: number | null;
  presetId?: string | null;
  collectionId?: string | null;
  criteria?: BoardFilterPresetCriteria | null;
  noteIds?: string[] | null;
  questTemplateIds?: string[] | null;
  hideStacked?: boolean;
  location?: string | null;
}

export interface BoardDesktopConfig {
  hideNotes: boolean;
  pinnedNoteIds: string[];
  widgets: BoardDesktopWidget[];
}

export interface SimpleBoardPlacement {
  x: number;
  y: number;
}

export interface SimpleBoardTab {
  id: string;
  title: string;
  icon: string;
  pinnedNoteIds: string[];
  placements: Record<string, SimpleBoardPlacement>;
  widgets: BoardDesktopWidget[];
}
/** Semantic category of a board (compatible with TimeLines board taxonomy). */
export type BoardSemanticKind = 'BOARD' | 'GLOBAL_DAY' | 'AGENT_SUMMARY' | 'DIARY' | 'TOWER';
/** Semantic entry type used in timeline modes (compatible with TimeLines `CloudItemType`). */
export type NoteSemanticType = 'thought' | 'proposal' | 'action';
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
  | 'midnight-ink'
  | 'cyberpunk-neon'
  | 'deep-cosmos';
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
  /** Optional custom or default cover poster URL shown in directory cards and previews. */
  posterUrl?: string | null;
  /** Optional custom logo emoji / short symbol shown in board lists and headers. */
  icon?: string | null;
  /** Optional custom logo image URL shown in board lists, headers and switchers. */
  logoUrl?: string | null;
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

export interface NoteWeatherSnapshot {
  condition: string;
  label: string;
  icon: string;
  temperatureC: number;
  locationName: string;
  capturedAt?: string;
}

export interface NoteWorldMomentSnapshot {
  id: string;
  title: string;
  summary?: string;
  icon?: string;
  hashtags?: string[];
  bestMomentRankLabel?: string;
  capturedAt?: string;
}

/** Geographic point attached to a note for Globe / map views. */
export interface NoteGeoLocation {
  lat: number;
  lon: number;
  label?: string | null;
  country?: string | null;
}

export interface BoardCrossRefView {
  id: string;
  sourceBoardId: string;
  sourceNoteId: string;
  targetBoardId: string;
  targetBoardSlug?: string | null;
  targetBoardTitle?: string | null;
  targetNoteId: string;
  targetTime?: string | null;
  targetDateKey?: string | null;
  targetSnippet?: string | null;
  relationType: string;
  relationLabel: string | null;
  createdAt: string;
}

export interface TimelineAppearanceConfig {
  landscapeId?: string;
  nowIndicatorMode?: 'beam' | 'orb';
  cardDensity?: 'compact' | 'normal';
  screenSize?: 'standard' | 'large' | 'ultra';
  weatherLocation?: string | null;
  dayTimeThemeEnabled?: boolean;
  dayTimeTransition?: 'smooth' | 'instant';
}

export interface BoardFolderView {
  id: string;
  slug: string;
  name: string;
  icon: string;
  color: string;
  sortOrder: number;
  ownerProfileId: string | null;
  boardsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBoardFolderInput {
  name: string;
  slug?: string;
  icon?: string;
  color?: string;
  sortOrder?: number;
}

export interface UpdateBoardFolderInput {
  name?: string;
  icon?: string;
  color?: string;
  sortOrder?: number;
}

export interface BoardFolderRef {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export interface BoardView {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  folderId: string | null;
  folderIds: string[];
  folders?: BoardFolderRef[];
  folderName?: string | null;
  folderIcon?: string | null;
  folderColor?: string | null;
  boardKind: BoardKind;
  boardMode: BoardMode;
  semanticKind: BoardSemanticKind;
  hashtags: string[];
  vibeId: string;
  timelineAppearance: TimelineAppearanceConfig;
  filterPresets: BoardFilterPreset[];
  desktopConfig: BoardDesktopConfig;
  simpleBoards: SimpleBoardTab[];
  attachments: BoardAttachmentItem[];
  flowId: string | null;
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
  isFavorite: boolean;
  favoritedAt: string | null;
  notesCount: number;
  pinnedCount: number;
  favoriteCount: number;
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

export interface NoteLikeActorSnapshot {
  name: string;
  avatar?: string | null;
  avatarUrl?: string | null;
  accent?: string | null;
  title?: string | null;
}

export interface NoteLikeActorPreview {
  actorId: string;
  actorName: string;
  actorAvatar: string | null;
  actorAccent: string | null;
  count: number;
}

export interface NoteReactionSummary {
  emoji: string;
  count: number;
  actors: NoteLikeActorPreview[];
}

export interface BoardNoteLikeEventView {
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
  seasonsLikeId: string | null;
  createdAt: string;
}

export interface BoardNoteLikeActorSummary {
  actorId: string;
  actorMeta: NoteLikeActorSnapshot;
  totalLikes: number;
  likedDaysCount: number;
  firstLikedAt: string | null;
  lastLikedAt: string | null;
  cadence: NoteLikeCadence;
  dailyCounts: Array<{ dateKey: string; count: number }>;
}

export interface BoardNoteLikeDaySummary {
  dateKey: string;
  totalLikes: number;
  actors: Array<{
    actorId: string;
    actorName: string;
    actorAvatar: string | null;
    actorAccent: string | null;
    count: number;
  }>;
}

export interface BoardNoteLikesSummaryView {
  noteId: string;
  likesCount: number;
  likedDaysCount: number;
  firstLikedAt: string | null;
  lastLikedAt: string | null;
  spanDays: number;
  cadence: NoteLikeCadence;
  byReaction: Array<{ emoji: string; count: number }>;
  byActor: BoardNoteLikeActorSummary[];
  byDay: BoardNoteLikeDaySummary[];
  items: BoardNoteLikeEventView[];
}

export interface CreateNoteLikeInput {
  actorId: string;
  reactionEmoji?: string | null;
  noteText?: string | null;
  simpleBoardId?: string | null;
  dateKey?: string | null;
}

export interface BoardLikesAnalyticsView {
  boardId: string;
  boardSlug: string;
  simpleBoardId: string | null;
  totalLikes: number;
  uniqueNotesLiked: number;
  byCadence: Record<Exclude<NoteLikeCadence, 'none'>, number>;
  byReaction: Array<{ emoji: string; count: number }>;
  topNotes: BoardNoteView[];
  byActor: BoardNoteLikeActorSummary[];
  byDay: BoardNoteLikeDaySummary[];
}

/* ─────────────────────────── Comments & emotions ─────────────────────────── */

export interface BoardNoteCommentReactionSummary {
  emoji: string;
  count: number;
  actors: NoteLikeActorPreview[];
}

export interface BoardNoteCommentPreview {
  id: string;
  actorId: string;
  actorName: string;
  actorAvatar: string | null;
  actorAccent: string | null;
  emotionEmoji: string | null;
  contentSnippet: string;
  createdAt: string;
}

export interface BoardNoteCommentView {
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
  reactionsSummary: BoardNoteCommentReactionSummary[];
  reactionsCount: number;
  createdAt: string;
  updatedAt: string;
  isEdited: boolean;
}

export interface CreateNoteCommentInput {
  actorId: string;
  content: string;
  emotionEmoji?: string | null;
  parentCommentId?: string | null;
}

export interface UpdateNoteCommentInput {
  content?: string;
  emotionEmoji?: string | null;
  actorId?: string;
}

export interface ToggleCommentReactionInput {
  actorId: string;
  reactionEmoji?: string;
  /** 'add' appends a repeatable reaction (supports counters from any actor); 'toggle' toggles per actor+emoji. */
  mode?: 'add' | 'toggle';
}

export interface BoardCommentReactionEventView {
  id: string;
  commentId: string;
  noteId: string;
  boardId: string;
  actorId: string;
  actorMeta: NoteLikeActorSnapshot;
  profileId: string;
  reactionEmoji: string;
  createdAt: string;
}

export interface BoardCommentReactionsSummaryView {
  commentId: string;
  reactionsCount: number;
  byReaction: Array<{ emoji: string; count: number }>;
  byActor: Array<{
    actorId: string;
    actorMeta: NoteLikeActorSnapshot;
    totalReactions: number;
  }>;
  items: BoardCommentReactionEventView[];
}

export interface BoardNoteCommentsResponse {
  noteId: string;
  commentsCount: number;
  comments: BoardNoteCommentView[];
  emotionsSummary: Array<{ emoji: string; count: number }>;
}

export interface GlobalTopLikedNoteView extends BoardNoteView {
  boardSlug: string;
  boardTitle: string;
  simpleBoardsMeta?: Array<{ id: string; title: string; icon: string }>;
}

export interface BoardNoteView {
  id: string;
  boardId: string;
  x: number;
  y: number;
  zIndex: number;
  width: number;
  style: NoteStyle;
  title: string | null;
  semanticType: NoteSemanticType;
  moodEmoji: string | null;
  dateKey: string;
  time: string;
  timeMinutes: number;
  actorId: string | null;
  actorName: string;
  actorAvatar: string | null;
  actorAccent: string | null;
  actorTitle: string | null;
  subActorId: string | null;
  subActorName: string | null;
  subActorAvatar: string | null;
  workstationUser: WorkstationUser | null;
  authorProfileId: string | null;
  authorProfileName: string | null;
  content: string;
  statusEmoji: string | null;
  accentColor: AccentColor;
  hasPin: boolean;
  isPinned: boolean;
  pinnedAt: string | null;
  isFavorite: boolean;
  favoritedAt: string | null;
  isPinnedToHero: boolean;
  likesCount: number;
  likedDaysCount: number;
  firstLikedAt: string | null;
  lastLikedAt: string | null;
  likeCadence: NoteLikeCadence;
  likeActorsPreview: NoteLikeActorPreview[];
  reactionsSummary: NoteReactionSummary[];
  commentsCount: number;
  lastCommentAt: string | null;
  commentsPreview: BoardNoteCommentPreview[];
  tags: string[];
  linkTitle: string | null;
  linkUrl: string | null;
  media: BoardNoteMedia[];
  todoItems: BoardTodoItem[];
  todoStats: BoardTodoStats;
  /** Optional calendar event date (ISO) for CALENDAR notes. */
  eventAt: string | null;
  replyToNoteId: string | null;
  replyToAuthorName: string | null;
  replyToTextSnippet: string | null;
  weather: NoteWeatherSnapshot | null;
  worldMoment: NoteWorldMomentSnapshot | null;
  geo: NoteGeoLocation | null;
  sharedWithGroup: boolean;
  crossRefs: BoardCrossRefView[];
  externalRef: string | null;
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
  folderId?: string | null;
  folderIds?: string[];
  boardMode?: BoardMode;
  semanticKind?: BoardSemanticKind;
  hashtags?: string[];
  vibeId?: string;
  timelineAppearance?: TimelineAppearanceConfig;
  filterPresets?: BoardFilterPreset[];
  desktopConfig?: BoardDesktopConfig;
  simpleBoards?: SimpleBoardTab[];
  attachments?: BoardAttachmentItem[];
  flowId?: string | null;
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
  isFavorite?: boolean;
}

export interface BoardListFilters {
  includeArchived?: boolean;
  favoriteOnly?: boolean;
  folderId?: string | null;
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
  x?: number;
  y?: number;
  content?: string;
  title?: string | null;
  style?: NoteStyle;
  semanticType?: NoteSemanticType;
  moodEmoji?: string | null;
  dateKey?: string | null;
  time?: string | null;
  accentColor?: AccentColor;
  tags?: string[];
  actorId?: string | null;
  actorName?: string | null;
  actorAvatar?: string | null;
  actorAccent?: string | null;
  actorTitle?: string | null;
  subActorId?: string | null;
  subActorName?: string | null;
  subActorAvatar?: string | null;
  workstationUser?: WorkstationUser | string | null;
  statusEmoji?: string | null;
  linkTitle?: string | null;
  linkUrl?: string | null;
  hasPin?: boolean;
  isPinned?: boolean;
  isFavorite?: boolean;
  isPinnedToHero?: boolean;
  width?: number;
  /** ISO date/time for CALENDAR notes. */
  eventAt?: string | null;
  replyToNoteId?: string | null;
  weather?: NoteWeatherSnapshot | null;
  worldMoment?: NoteWorldMomentSnapshot | null;
  geo?: NoteGeoLocation | null;
  sharedWithGroup?: boolean;
  externalRef?: string | null;
  media?: CreateNoteMediaInput[];
  todoItems?: CreateTodoItemInput[];
}

export interface UpdateNoteInput {
  content?: string;
  title?: string | null;
  style?: NoteStyle;
  semanticType?: NoteSemanticType;
  moodEmoji?: string | null;
  dateKey?: string | null;
  time?: string | null;
  accentColor?: AccentColor;
  tags?: string[];
  statusEmoji?: string | null;
  linkTitle?: string | null;
  linkUrl?: string | null;
  hasPin?: boolean;
  isPinned?: boolean;
  isFavorite?: boolean;
  isPinnedToHero?: boolean;
  width?: number;
  /** ISO date/time for CALENDAR notes. */
  eventAt?: string | null;
  weather?: NoteWeatherSnapshot | null;
  worldMoment?: NoteWorldMomentSnapshot | null;
  geo?: NoteGeoLocation | null;
  sharedWithGroup?: boolean;
  media?: CreateNoteMediaInput[];
  todoItems?: CreateTodoItemInput[];
  actorId?: string | null;
  subActorId?: string | null;
}

export interface MoveNoteInput {
  x: number;
  y: number;
  bringToFront?: boolean;
}

export type NoteTransferMode = 'move' | 'copy';

export interface TransferNoteInput {
  mode: NoteTransferMode;
  targetBoardSlug?: string;
  targetSimpleBoardId?: string | null;
  sourceSimpleBoardId?: string | null;
  linkParent?: boolean;
  x?: number;
  y?: number;
}

export interface TransferNoteResult {
  mode: NoteTransferMode;
  note: BoardNoteView;
  sourceNoteId: string;
  sourceBoardId: string;
  sourceBoardSlug: string;
  targetBoardId: string;
  targetBoardSlug: string;
  targetSimpleBoardId: string | null;
  removedFromSource: boolean;
  parentLinkCreated: boolean;
}

export interface BoardNoteFilters {
  tag?: string;
  actorId?: string;
  style?: NoteStyle;
  pinnedOnly?: boolean;
  favoriteOnly?: boolean;
  dateKey?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  workstationUser?: WorkstationUser;
  simpleBoardId?: string;
  minLikes?: number;
  likeCadence?: NoteLikeCadence;
  likedByActorId?: string;
  reactionEmoji?: string;
  likedFromDate?: string;
  likedToDate?: string;
  /** Include locally hidden diary entries (they are kept for restore). */
  includeHidden?: boolean;
  /** Optional pagination limit & offset + sort mode for infinite scrolling. */
  limit?: number;
  offset?: number;
  sort?: BoardNoteSort;
}

export interface DeckSeasonsSyncStatus {
  connected: boolean;
  enabled?: boolean;
  disabled?: boolean;
  deprecated?: boolean;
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
  disabled?: boolean;
  skipped?: boolean;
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
