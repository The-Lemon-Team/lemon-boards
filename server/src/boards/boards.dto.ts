import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsDateString,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  BOARD_LIMITS,
  BOARD_THEME_PRESETS,
  BoardAttachmentItem,
  BoardDesktopConfig,
  BoardFilterPreset,
  BoardMemberRole,
  BoardMode,
  BoardPrivacy,
  BoardSemanticKind,
  BoardThemePreset,
  NoteGeoLocation,
  NoteMediaKind,
  NoteSemanticType,
  NoteStyle,
  NoteWeatherSnapshot,
  NoteWorldMomentSnapshot,
  SimpleBoardTab,
  TimelineAppearanceConfig,
  TowerElement,
  WorkstationUser,
} from '@lemon/boards-sdk';

const PRIVACY_VALUES: BoardPrivacy[] = ['PUBLIC', 'PRIVATE'];
const BOARD_MODE_VALUES: BoardMode[] = ['SIMPLE', 'VERTICAL_TIMELINE', 'HORIZONTAL_TIMELINE', 'DIARY', 'DESKTOP', 'QUESTS', 'GLOBE'];
const SEMANTIC_KIND_VALUES: BoardSemanticKind[] = ['BOARD', 'GLOBAL_DAY', 'AGENT_SUMMARY', 'DIARY', 'TOWER'];
const SEMANTIC_TYPE_VALUES: NoteSemanticType[] = ['thought', 'proposal', 'action'];
const PRESET_VALUES: BoardThemePreset[] = [...BOARD_THEME_PRESETS];
const PATTERN_VALUES = ['grid', 'dots', 'waves', 'stars', 'none'];
const DECORATION_VALUES = ['city', 'clouds', 'leaves', 'sun', 'stars', 'none'];
const NOTE_STYLE_VALUES: NoteStyle[] = ['MESSAGE', 'CLUSTER', 'STICKY', 'PHOTO', 'AUDIO', 'VIDEO', 'TODO', 'IDEA', 'CALENDAR'];
const ACCENT_VALUES = ['lavender', 'mint', 'peach', 'sky', 'lemon', 'rose'];
const PRIORITY_VALUES = ['LOW', 'MEDIUM', 'HIGH'];
const ROLE_VALUES: BoardMemberRole[] = ['OWNER', 'EDITOR', 'MEMBER', 'AGENT', 'VIEWER'];
const TOWER_VALUES: TowerElement[] = ['GENESIS', 'EARTH', 'WATER', 'FIRE', 'AIR'];
const WORKSTATION_VALUES: WorkstationUser[] = ['ПК-1', 'ПК-2', 'ПК-3'];

export class BoardStyleDto {
  @IsOptional()
  @IsIn(PRESET_VALUES)
  preset?: BoardThemePreset;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  gradient?: string[];

  @IsOptional()
  @IsIn(PATTERN_VALUES)
  pattern?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  accent?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  cardTint?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.55)
  @Max(0.98)
  cardOpacity?: number;

  @IsOptional()
  @IsBoolean()
  isDark?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsIn(DECORATION_VALUES, { each: true })
  decorations?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  posterUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  icon?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  logoUrl?: string | null;
}

export class CreateBoardDto {
  @ApiProperty({ description: 'Board display title', minLength: 1, maxLength: 120 })
  @IsString()
  @Length(1, 120)
  title!: string;

  @ApiPropertyOptional({ description: 'URL slug (kebab-case latin)', minLength: 2, maxLength: 48 })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: 'slug must be kebab-case latin' })
  @Length(2, 48)
  slug?: string;

  @ApiPropertyOptional({ description: 'Board description', maxLength: 600 })
  @IsOptional()
  @IsString()
  @MaxLength(600)
  description?: string;

  @ApiPropertyOptional({ enum: BOARD_MODE_VALUES, description: 'Board view mode' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  folderId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(32)
  @IsString({ each: true })
  folderIds?: string[];

  @IsOptional()
  @IsIn(BOARD_MODE_VALUES)
  boardMode?: BoardMode;

  @ApiPropertyOptional({ enum: SEMANTIC_KIND_VALUES, description: 'Board semantic kind' })
  @IsOptional()
  @IsIn(SEMANTIC_KIND_VALUES)
  semanticKind?: BoardSemanticKind;

  @ApiPropertyOptional({ type: [String], description: 'Hashtags (up to 12)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  hashtags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  vibeId?: string;

  @IsOptional()
  timelineAppearance?: TimelineAppearanceConfig;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  filterPresets?: BoardFilterPreset[];

  @IsOptional()
  @IsObject()
  desktopConfig?: BoardDesktopConfig;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(16)
  simpleBoards?: SimpleBoardTab[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  attachments?: BoardAttachmentItem[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  flowId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(BOARD_LIMITS.minWidth)
  @Max(BOARD_LIMITS.maxWidth)
  width?: number;

  @IsOptional()
  @IsInt()
  @Min(BOARD_LIMITS.minHeight)
  @Max(BOARD_LIMITS.maxHeight)
  height?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => BoardStyleDto)
  style?: BoardStyleDto;

  @ApiPropertyOptional({ enum: PRIVACY_VALUES, description: 'Board privacy' })
  @IsOptional()
  @IsIn(PRIVACY_VALUES)
  privacy?: BoardPrivacy;

  @ApiPropertyOptional({ description: 'Allow AI agents to post notes', default: true })
  @IsOptional()
  @IsBoolean()
  allowAgents?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  defaultActorId?: string | null;

  @IsOptional()
  @IsIn(TOWER_VALUES)
  towerElement?: TowerElement | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  seasonsStreamSlug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  seasonsFeedSlug?: string;

  @IsOptional()
  @IsBoolean()
  seasonsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  timelinesEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  timelinesBoardSlug?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  timelinesBoardId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  timelinesBoardUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;
}

export class UpdateBoardDto {
  @IsOptional()
  @IsString()
  @Length(1, 120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  description?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  folderId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(32)
  @IsString({ each: true })
  folderIds?: string[];

  @IsOptional()
  @IsIn(BOARD_MODE_VALUES)
  boardMode?: BoardMode;

  @IsOptional()
  @IsIn(SEMANTIC_KIND_VALUES)
  semanticKind?: BoardSemanticKind;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  hashtags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  vibeId?: string;

  @IsOptional()
  timelineAppearance?: TimelineAppearanceConfig;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  filterPresets?: BoardFilterPreset[];

  @IsOptional()
  @IsObject()
  desktopConfig?: BoardDesktopConfig;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(16)
  simpleBoards?: SimpleBoardTab[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  attachments?: BoardAttachmentItem[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  flowId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(BOARD_LIMITS.minWidth)
  @Max(BOARD_LIMITS.maxWidth)
  width?: number;

  @IsOptional()
  @IsInt()
  @Min(BOARD_LIMITS.minHeight)
  @Max(BOARD_LIMITS.maxHeight)
  height?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => BoardStyleDto)
  style?: BoardStyleDto;

  @ApiPropertyOptional({ enum: PRIVACY_VALUES, description: 'Board privacy' })
  @IsOptional()
  @IsIn(PRIVACY_VALUES)
  privacy?: BoardPrivacy;

  @ApiPropertyOptional({ description: 'Allow AI agents to post notes', default: true })
  @IsOptional()
  @IsBoolean()
  allowAgents?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  defaultActorId?: string | null;

  @IsOptional()
  @IsIn(TOWER_VALUES)
  towerElement?: TowerElement | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  seasonsStreamSlug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  seasonsFeedSlug?: string;

  @IsOptional()
  @IsBoolean()
  seasonsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  timelinesEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  timelinesBoardSlug?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  timelinesBoardId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  timelinesBoardUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;
}

export class FavoriteBoardDto {
  @IsOptional()
  @IsBoolean()
  favorite?: boolean;
}

export class AssignBoardFolderDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  folderId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(32)
  @IsString({ each: true })
  folderIds?: string[];
}

export class CreateBoardFolderDto {
  @IsString()
  @Length(1, 80)
  name!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: 'slug must be kebab-case latin' })
  @Length(2, 48)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  icon?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  color?: string;

  @IsOptional()
  @IsInt()
  @Min(-1000)
  @Max(10000)
  sortOrder?: number;
}

export class UpdateBoardFolderDto {
  @IsOptional()
  @IsString()
  @Length(1, 80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  icon?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  color?: string;

  @IsOptional()
  @IsInt()
  @Min(-1000)
  @Max(10000)
  sortOrder?: number;
}

export class CreateBoardFromTimelinesDto {
  @IsString()
  @Length(1, 500)
  link!: string;

  @IsOptional()
  @IsString()
  @Length(1, 120)
  title?: string;
}

export class BoardMemberDto {
  @IsString()
  @Length(1, 80)
  profileId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  profileName?: string;

  @IsOptional()
  @IsIn(['HUMAN', 'AGENT', 'GM'])
  profileType?: 'HUMAN' | 'AGENT' | 'GM';

  @IsOptional()
  @IsIn(ROLE_VALUES)
  role?: BoardMemberRole;

  @IsOptional()
  @IsBoolean()
  canPost?: boolean;

  @IsOptional()
  @IsBoolean()
  canPin?: boolean;
}

export class NoteMediaDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsOptional()
  @IsString()
  mediaAssetId?: string | null;

  @IsString()
  @MaxLength(2048)
  url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  thumbnailUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  filename?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  mimeType?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sizeBytes?: number | null;

  @IsOptional()
  @IsIn(['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'])
  kind?: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';

  @IsOptional()
  @IsNumber()
  @Min(0)
  durationSeconds?: number | null;

  @IsOptional()
  @IsNumber()
  width?: number | null;

  @IsOptional()
  @IsNumber()
  height?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  caption?: string | null;
}

export class TodoItemDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  @Length(1, 240)
  title!: string;

  @IsOptional()
  @IsBoolean()
  completed?: boolean;

  @IsOptional()
  @IsIn(PRIORITY_VALUES)
  priority?: 'LOW' | 'MEDIUM' | 'HIGH';
}

export class NoteGeoDto {
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat!: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  lon!: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  country?: string | null;
}

export class CreateNoteDto {
  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @IsNumber()
  @Min(-100000)
  @Max(100000)
  x?: number;

  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @IsNumber()
  @Min(-100000)
  @Max(100000)
  y?: number;

  @ApiPropertyOptional({ description: 'Optional note title', maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string | null;

  @ApiPropertyOptional({ description: 'Markdown note content', maxLength: 8000 })
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  content?: string;

  @ApiPropertyOptional({ enum: NOTE_STYLE_VALUES })
  @IsOptional()
  @IsIn(NOTE_STYLE_VALUES)
  style?: NoteStyle;

  @ApiPropertyOptional({ enum: SEMANTIC_TYPE_VALUES })
  @IsOptional()
  @IsIn(SEMANTIC_TYPE_VALUES)
  semanticType?: NoteSemanticType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(16)
  moodEmoji?: string | null;

  @ApiPropertyOptional({ example: '2026-12-14' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateKey?: string | null;

  @ApiPropertyOptional({ example: '12:30' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  time?: string | null;

  @ApiPropertyOptional({ enum: ACCENT_VALUES })
  @IsOptional()
  @IsIn(ACCENT_VALUES)
  accentColor?: 'lavender' | 'mint' | 'peach' | 'sky' | 'lemon' | 'rose';

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional({ description: 'Canonical actorId (e.g. actor-antigravity-agent)' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  actorId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  actorName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  actorAvatar?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  actorAccent?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  actorTitle?: string | null;

  @IsOptional()
  @IsIn(WORKSTATION_VALUES)
  workstationUser?: WorkstationUser | null;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  statusEmoji?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  linkTitle?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  linkUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  hasPin?: boolean;

  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;

  @IsOptional()
  @IsBoolean()
  isPinnedToHero?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  subActorId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  subActorName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  subActorAvatar?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  replyToNoteId?: string | null;

  @IsOptional()
  weather?: NoteWeatherSnapshot | null;

  @IsOptional()
  worldMoment?: NoteWorldMomentSnapshot | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => NoteGeoDto)
  geo?: NoteGeoLocation | null;

  @IsOptional()
  @IsBoolean()
  sharedWithGroup?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  externalRef?: string | null;

  @IsOptional()
  @IsDateString()
  eventAt?: string | null;

  @IsOptional()
  @IsInt()
  @Min(220)
  @Max(420)
  width?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => NoteMediaDto)
  media?: NoteMediaDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => TodoItemDto)
  todoItems?: TodoItemDto[];
}

export class UpdateNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  content?: string;

  @IsOptional()
  @IsIn(NOTE_STYLE_VALUES)
  style?: NoteStyle;

  @IsOptional()
  @IsIn(SEMANTIC_TYPE_VALUES)
  semanticType?: NoteSemanticType;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  moodEmoji?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateKey?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  time?: string | null;

  @IsOptional()
  @IsIn(ACCENT_VALUES)
  accentColor?: 'lavender' | 'mint' | 'peach' | 'sky' | 'lemon' | 'rose';

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(16)
  statusEmoji?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  linkTitle?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  linkUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  hasPin?: boolean;

  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;

  @IsOptional()
  @IsBoolean()
  isPinnedToHero?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  subActorId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  subActorName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  subActorAvatar?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  replyToNoteId?: string | null;

  @IsOptional()
  weather?: NoteWeatherSnapshot | null;

  @IsOptional()
  worldMoment?: NoteWorldMomentSnapshot | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => NoteGeoDto)
  geo?: NoteGeoLocation | null;

  @IsOptional()
  @IsBoolean()
  sharedWithGroup?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  externalRef?: string | null;

  @IsOptional()
  @IsDateString()
  eventAt?: string | null;

  @IsOptional()
  @IsInt()
  @Min(220)
  @Max(420)
  width?: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  actorId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => NoteMediaDto)
  media?: NoteMediaDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => TodoItemDto)
  todoItems?: TodoItemDto[];
}

export class MoveNoteDto {
  @IsNumber()
  @Min(-100000)
  @Max(100000)
  x!: number;

  @IsNumber()
  @Min(-100000)
  @Max(100000)
  y!: number;

  @IsOptional()
  @IsBoolean()
  bringToFront?: boolean;
}

export class ToggleTodoDto {
  @IsOptional()
  @IsBoolean()
  completed?: boolean;
}

export class PinNoteDto {
  @IsOptional()
  @IsBoolean()
  pinned?: boolean;
}

export class FavoriteNoteDto {
  @IsOptional()
  @IsBoolean()
  favorite?: boolean;
}

export class CreateNoteLikeDto {
  @ApiProperty({ description: 'Character actorId liking the note (e.g. actor-ginny)' })
  @IsString()
  @Length(1, 80)
  actorId!: string;

  @ApiPropertyOptional({ description: 'Optional comment or wish explaining why the note was liked' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  noteText?: string | null;

  @ApiPropertyOptional({ description: 'Optional Simple Board id where the like originated' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  simpleBoardId?: string | null;

  @ApiPropertyOptional({ example: '2026-12-18', description: 'Optional YYYY-MM-DD date key (Moscow time)' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateKey?: string | null;

  @ApiPropertyOptional({ example: '🔥', description: 'Reaction emoji (default ❤️; supports any preset or custom emoji)' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  reactionEmoji?: string | null;
}

export class CreateNoteCommentDto {
  @ApiProperty({ description: 'Character actorId authoring the comment (e.g. actor-ginny)' })
  @IsString()
  @Length(1, 80)
  actorId!: string;

  @ApiProperty({ description: 'Comment text content (1..2000 chars)' })
  @IsString()
  @Length(1, 2000)
  content!: string;

  @ApiPropertyOptional({ example: '🔥', description: 'Optional emotion emoji attached to the comment' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  emotionEmoji?: string | null;

  @ApiPropertyOptional({ description: 'Optional parent comment ID (replies are flattened to 1 level)' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  parentCommentId?: string | null;
}

export class UpdateNoteCommentDto {
  @ApiPropertyOptional({ description: 'Updated comment text (1..2000 chars)' })
  @IsOptional()
  @IsString()
  @Length(1, 2000)
  content?: string;

  @ApiPropertyOptional({ description: 'Updated emotion emoji (pass null or empty string to clear)' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  emotionEmoji?: string | null;

  @ApiPropertyOptional({ description: 'Updated author character actorId' })
  @IsOptional()
  @IsString()
  @Length(1, 80)
  actorId?: string;
}

export class ToggleCommentReactionDto {
  @ApiProperty({ description: 'Character actorId reacting to the comment' })
  @IsString()
  @Length(1, 80)
  actorId!: string;

  @ApiPropertyOptional({ example: '👍', description: 'Reaction emoji (default ❤️)' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  reactionEmoji?: string;

  @ApiPropertyOptional({ enum: ['add', 'toggle'], description: 'add = repeatable reaction with counter; toggle = legacy toggle' })
  @IsOptional()
  @IsIn(['add', 'toggle'])
  mode?: 'add' | 'toggle';
}

export class HiddenNoteDto {
  @IsOptional()
  @IsBoolean()
  hidden?: boolean;
}

export class CreateCrossLinkDto {
  @IsString()
  @Length(1, 120)
  sourceNoteId!: string;

  @IsString()
  @Length(1, 120)
  targetNoteId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  relationType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  relationLabel?: string;
}

export class TransferNoteDto {
  @IsIn(['move', 'copy'])
  mode!: 'move' | 'copy';

  @IsOptional()
  @IsString()
  @MaxLength(120)
  targetBoardSlug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  targetSimpleBoardId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  sourceSimpleBoardId?: string | null;

  @IsOptional()
  @IsBoolean()
  linkParent?: boolean;

  @IsOptional()
  @IsNumber()
  x?: number;

  @IsOptional()
  @IsNumber()
  y?: number;
}

export class CreateBoardAttachmentDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  mediaAssetId?: string | null;

  @IsString()
  @Length(1, 1024)
  url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1024)
  thumbnailUrl?: string | null;

  @IsString()
  @Length(1, 240)
  filename!: string;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  mimeType?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sizeBytes?: number | null;

  @IsOptional()
  @IsIn(['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'])
  kind?: NoteMediaKind;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(48)
  category?: string | null;

  @IsOptional()
  @IsBoolean()
  pinned?: boolean;
}

export class UpdateBoardAttachmentDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(48)
  category?: string | null;

  @IsOptional()
  @IsBoolean()
  pinned?: boolean;
}

export class AgentSummaryDto {
  @IsString()
  @Length(1, 120)
  boardId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsString()
  @Length(1, 8000)
  text!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  actorId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  anchorBoardId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  anchorLabel?: string;
}
