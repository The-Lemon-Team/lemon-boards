import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import {
  QuestDaySlot,
  QuestEntityRef,
  QuestExecutionMode,
  QuestKind,
  QuestMetricBinding,
  QuestStatus,
  QuestStepConfig,
  QuestTaskLink,
} from '@lemon/boards-sdk';

const QUEST_KINDS: QuestKind[] = ['ROUTINE', 'CHECKLIST', 'HABIT_TREND'];
const QUEST_DAY_SLOTS: QuestDaySlot[] = ['MORNING', 'DAY', 'EVENING', 'ANYTIME'];
const QUEST_EXEC_MODES: QuestExecutionMode[] = ['MANUAL', 'ASSISTED', 'DELEGATED'];
const QUEST_STATUSES: QuestStatus[] = [
  'OPEN',
  'IN_PROGRESS',
  'DELEGATED',
  'NEEDS_REVIEW',
  'DONE',
  'SKIPPED',
];

export class CreateQuestTemplateDto {
  @ApiProperty({ enum: QUEST_KINDS })
  @IsIn(QUEST_KINDS)
  kind!: QuestKind;

  @ApiProperty()
  @IsString()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional({ enum: QUEST_DAY_SLOTS })
  @IsOptional()
  @IsIn(QUEST_DAY_SLOTS)
  daySlot?: QuestDaySlot;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduledTime?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  weeklyTargetDays?: number;

  @ApiPropertyOptional({ enum: QUEST_EXEC_MODES })
  @IsOptional()
  @IsIn(QUEST_EXEC_MODES)
  defaultExecutionMode?: QuestExecutionMode;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  stepsConfig?: QuestStepConfig[];

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  taskLink?: QuestTaskLink | null;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  entityRef?: QuestEntityRef | null;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  metricBinding?: QuestMetricBinding | null;
}

export class UpdateQuestTemplateDto {
  @ApiPropertyOptional({ enum: QUEST_KINDS })
  @IsOptional()
  @IsIn(QUEST_KINDS)
  kind?: QuestKind;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;

  @ApiPropertyOptional({ enum: QUEST_DAY_SLOTS })
  @IsOptional()
  @IsIn(QUEST_DAY_SLOTS)
  daySlot?: QuestDaySlot;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduledTime?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  weeklyTargetDays?: number;

  @ApiPropertyOptional({ enum: QUEST_EXEC_MODES })
  @IsOptional()
  @IsIn(QUEST_EXEC_MODES)
  defaultExecutionMode?: QuestExecutionMode;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  stepsConfig?: QuestStepConfig[];

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  taskLink?: QuestTaskLink | null;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  entityRef?: QuestEntityRef | null;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  metricBinding?: QuestMetricBinding | null;
}

export class ToggleQuestRunDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dateKey?: string;

  @ApiPropertyOptional({ enum: QUEST_STATUSES })
  @IsOptional()
  @IsIn(QUEST_STATUSES)
  status?: QuestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  valueNumeric?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  noteText?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  completedBy?: string | null;
}

export class UpdateQuestStepRunDto {
  @ApiPropertyOptional({ enum: QUEST_STATUSES })
  @IsOptional()
  @IsIn(QUEST_STATUSES)
  status?: QuestStatus;

  @ApiPropertyOptional({ enum: QUEST_EXEC_MODES })
  @IsOptional()
  @IsIn(QUEST_EXEC_MODES)
  executionMode?: QuestExecutionMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  artifactNote?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  confirmedBy?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  externalUrl?: string | null;
}

export class LinkQuestToTaskDto {
  @ApiProperty()
  @IsString()
  templateId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  stepId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dateKey?: string | null;

  @ApiProperty()
  @IsString()
  taskId!: string;

  @ApiProperty()
  @IsString()
  taskKey!: string;

  @ApiProperty()
  @IsString()
  boardId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  todoId?: string | null;

  @ApiProperty()
  @IsString()
  title!: string;
}

export class CreateTaskFromQuestDto {
  @ApiProperty()
  @IsString()
  templateId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  stepId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dateKey?: string | null;

  @ApiProperty()
  @IsString()
  tasksBoardId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  existingTaskId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  includeStepsAsTodos?: boolean;
}

export class IngestQuestMetricDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dateKey?: string;

  @ApiProperty()
  @IsString()
  source!: string;

  @ApiProperty()
  @IsString()
  metricKey!: string;

  @ApiProperty()
  @IsNumber()
  value!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  unit?: string | null;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}
