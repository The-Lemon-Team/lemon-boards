import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsIn, IsOptional, IsString } from 'class-validator';
import {
  ArtifactConceptTier,
  ArtifactLifecyclePhase,
  ArtifactTouchKind,
  HeroStylePolarity,
} from '@lemon/boards-sdk';

const POLARITIES = ['LIGHT', 'DARK'] as const;
const CONCEPT_TIERS = ['SURFACE', 'FEATURE', 'ARCHITECTURE', 'SYNTHESIS'] as const;
const LIFECYCLE_PHASES = [
  'FORGE',
  'RELEASE_MONUMENT',
  'MAINTENANCE',
  'ENTROPY_TAKEOVER',
  'SUPERSEDED_LEGACY',
] as const;
const TOUCH_KINDS = [
  'REFRESH',
  'TAKEOVER',
  'ENTROPY_CLAIM',
  'BLESS',
  'CONSOLIDATE',
  'REVISIT',
  'COUNTER_IMPULSE',
] as const;
const COUNTER_SOURCES = ['INTERNAL_OVERKILL', 'PREDICTOR_WORLD'] as const;

export class CreateLivingArtifactDto {
  @ApiProperty({ example: 'col-monuments-2026' })
  @IsString()
  collectionId!: string;

  @ApiPropertyOptional({ example: 'smart-botanik' })
  @IsOptional()
  @IsString()
  projectSlug?: string | null;

  @ApiProperty({ example: 'Памятник Smart Botanik' })
  @IsString()
  title!: string;

  @ApiProperty({ example: 'Первый комплексный эксперимент мониторинга растений.' })
  @IsString()
  lore!: string;

  @ApiProperty({ example: 'Собрал лендинг и IoT-контур воедино.' })
  @IsString()
  significance!: string;

  @ApiProperty({ example: 'actor-arni' })
  @IsString()
  originActorId!: string;

  @ApiPropertyOptional({ example: 'Арни' })
  @IsOptional()
  @IsString()
  originActorName?: string;

  @ApiPropertyOptional({ enum: POLARITIES, default: 'LIGHT' })
  @IsOptional()
  @IsIn(POLARITIES)
  originPolarity?: HeroStylePolarity;

  @ApiPropertyOptional({ enum: CONCEPT_TIERS, default: 'FEATURE' })
  @IsOptional()
  @IsIn(CONCEPT_TIERS)
  conceptTier?: ArtifactConceptTier;

  @ApiPropertyOptional({ enum: LIFECYCLE_PHASES, default: 'FORGE' })
  @IsOptional()
  @IsIn(LIFECYCLE_PHASES)
  lifecyclePhase?: ArtifactLifecyclePhase;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  originDate?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taskKey?: string | null;
}

export class ApplyArtifactTouchDto {
  @ApiProperty({ example: 'actor-professor' })
  @IsString()
  actorId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  actorName?: string;

  @ApiProperty({ enum: POLARITIES })
  @IsIn(POLARITIES)
  polarity!: HeroStylePolarity;

  @ApiProperty({ enum: TOUCH_KINDS })
  @IsIn(TOUCH_KINDS)
  touchKind!: ArtifactTouchKind;

  @ApiProperty({ example: 'skeptic' })
  @IsString()
  reaction!: string;

  @ApiProperty({ example: 'Урезал лишние контейнеры, повесил замок скряги.' })
  @IsString()
  comment!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taskKey?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timestamp?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customMotifToken?: string;

  @ApiPropertyOptional({ enum: CONCEPT_TIERS })
  @IsOptional()
  @IsIn(CONCEPT_TIERS)
  incomingConceptTier?: ArtifactConceptTier;

  @ApiPropertyOptional({ enum: COUNTER_SOURCES })
  @IsOptional()
  @IsIn(COUNTER_SOURCES)
  counterSource?: 'INTERNAL_OVERKILL' | 'PREDICTOR_WORLD';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  supersededByArtifactId?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  referenceSeeds?: string[];
}

export class HarvestSubArtifactDto {
  @ApiProperty({ example: 'Smart Botanik ESP32 Pump Branch' })
  @IsString()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lore?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  significance?: string;

  @ApiProperty({ example: 'actor-hades' })
  @IsString()
  initiatorActorId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  initiatorActorName?: string;

  @ApiPropertyOptional({ enum: POLARITIES, default: 'LIGHT' })
  @IsOptional()
  @IsIn(POLARITIES)
  initiatorPolarity?: HeroStylePolarity;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class SynthesizeMetaArtifactDto {
  @ApiProperty({ type: [String], description: 'At least 2 source artifact IDs to merge' })
  @IsArray()
  @IsString({ each: true })
  sourceArtifactIds!: string[];

  @ApiProperty({ example: 'col-synthesis' })
  @IsString()
  collectionId!: string;

  @ApiProperty({ example: 'Единый контур Quick Feedback & Mini-Vercel' })
  @IsString()
  title!: string;

  @ApiProperty()
  @IsString()
  lore!: string;

  @ApiProperty()
  @IsString()
  significance!: string;

  @ApiProperty({ example: 'actor-hades' })
  @IsString()
  synthesizerActorId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  synthesizerActorName?: string;

  @ApiPropertyOptional({ enum: POLARITIES, default: 'LIGHT' })
  @IsOptional()
  @IsIn(POLARITIES)
  synthesizerPolarity?: HeroStylePolarity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  projectSlug?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}
