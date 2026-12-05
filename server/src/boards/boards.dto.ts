import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { BoardMemberRole, BoardPrivacy, BoardThemePreset, NoteStyle, TowerElement, WorkstationUser } from '@lemon/boards-sdk';

const PRIVACY_VALUES: BoardPrivacy[] = ['PUBLIC', 'PRIVATE'];
const PRESET_VALUES: BoardThemePreset[] = ['pastel-day', 'mint-garden', 'lavender-dusk', 'sunset-peach', 'midnight-ink'];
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
}

export class CreateBoardDto {
  @IsString()
  @Length(1, 120)
  title!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: 'slug must be kebab-case latin' })
  @Length(2, 48)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(720)
  @Max(4096)
  width?: number;

  @IsOptional()
  @IsInt()
  @Min(480)
  @Max(2400)
  height?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => BoardStyleDto)
  style?: BoardStyleDto;

  @IsOptional()
  @IsIn(PRIVACY_VALUES)
  privacy?: BoardPrivacy;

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
  @IsInt()
  @Min(720)
  @Max(4096)
  width?: number;

  @IsOptional()
  @IsInt()
  @Min(480)
  @Max(2400)
  height?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => BoardStyleDto)
  style?: BoardStyleDto;

  @IsOptional()
  @IsIn(PRIVACY_VALUES)
  privacy?: BoardPrivacy;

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

export class CreateNoteDto {
  @IsNumber()
  @Min(-100000)
  @Max(100000)
  x!: number;

  @IsNumber()
  @Min(-100000)
  @Max(100000)
  y!: number;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  content?: string;

  @IsOptional()
  @IsIn(NOTE_STYLE_VALUES)
  style?: NoteStyle;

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
  @MaxLength(8000)
  content?: string;

  @IsOptional()
  @IsIn(NOTE_STYLE_VALUES)
  style?: NoteStyle;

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

export class HiddenNoteDto {
  @IsOptional()
  @IsBoolean()
  hidden?: boolean;
}
