import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import {
  QuestDailyRunView,
  QuestExecutionMode,
  QuestStatus,
  QuestStepRunView,
} from '@lemon/boards-sdk';

export interface QuestStepPatchEvent {
  runId: string;
  stepId: string;
  status?: QuestStatus;
  executionMode?: QuestExecutionMode;
}

export interface QuestLinkRequestEvent {
  templateId: string;
  templateTitle: string;
  stepId?: string | null;
  stepTitle?: string | null;
}

@Component({
  selector: 'app-quest-checklist-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quest-checklist-widget.component.html',
})
export class QuestChecklistWidgetComponent {
  readonly runs = input<QuestDailyRunView[]>([]);
  readonly canPost = input(true);
  readonly busy = input(false);

  readonly stepPatch = output<QuestStepPatchEvent>();
  readonly linkRequest = output<QuestLinkRequestEvent>();
  readonly publishNote = output<string>();
  readonly editTemplate = output<string>();

  private readonly collapsedIds = signal<Set<string>>(new Set());

  isExpanded(runId: string): boolean {
    return !this.collapsedIds().has(runId);
  }

  toggleExpand(runId: string): void {
    this.collapsedIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(runId)) next.delete(runId);
      else next.add(runId);
      return next;
    });
  }

  modeIcon(mode: QuestExecutionMode): string {
    if (mode === 'DELEGATED') return '🤖';
    if (mode === 'ASSISTED') return '🤝';
    return '👤';
  }

  modeLabel(mode: QuestExecutionMode): string {
    if (mode === 'DELEGATED') return 'AI-агент';
    if (mode === 'ASSISTED') return 'С ассистентом';
    return 'Вручную';
  }

  toggleStepDone(runId: string, step: QuestStepRunView): void {
    const nextStatus: QuestStatus = step.status === 'DONE' ? 'OPEN' : 'DONE';
    this.stepPatch.emit({ runId, stepId: step.stepId, status: nextStatus });
  }

  cycleExecutionMode(runId: string, step: QuestStepRunView): void {
    const nextMode: QuestExecutionMode =
      step.executionMode === 'MANUAL'
        ? 'ASSISTED'
        : step.executionMode === 'ASSISTED'
          ? 'DELEGATED'
          : 'MANUAL';
    const nextStatus: QuestStatus | undefined =
      nextMode === 'DELEGATED' && step.status === 'OPEN'
        ? 'DELEGATED'
        : nextMode !== 'DELEGATED' && step.status === 'DELEGATED'
          ? 'OPEN'
          : undefined;
    this.stepPatch.emit({
      runId,
      stepId: step.stepId,
      executionMode: nextMode,
      ...(nextStatus ? { status: nextStatus } : {}),
    });
  }
}
