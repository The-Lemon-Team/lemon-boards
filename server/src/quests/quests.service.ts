import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  QuestDailyRunView,
  QuestDayBundleView,
  QuestDaySummary,
  QuestInternalEntityMatchView,
  QuestMetricReadingView,
  QuestStatus,
  QuestStepConfig,
  QuestStepRunView,
  QuestTaskLink,
  QuestTemplateView,
  RequestIdentity,
  computeHabitStats,
  computeRunProgress,
  getMoscowDateKey,
  isValidDateKey,
  shiftDateKey,
} from '@lemon/boards-sdk';
import { BoardAccessService } from '../boards/board-access.service';
import { NotesService } from '../boards/notes.service';
import {
  CreateQuestTemplateDto,
  CreateTaskFromQuestDto,
  IngestQuestMetricDto,
  LinkQuestToTaskDto,
  ToggleQuestRunDto,
  UpdateQuestStepRunDto,
  UpdateQuestTemplateDto,
} from './quests.dto';
import { QuestsPredictorBridgeService } from './quests-predictor-bridge.service';
import { QuestsRepository, RawQuestRunRow } from './quests.repository';
import { QuestsTasksBridgeService } from './quests-tasks-bridge.service';

@Injectable()
export class QuestsService {
  constructor(
    private readonly repo: QuestsRepository,
    private readonly access: BoardAccessService,
    private readonly notes: NotesService,
    private readonly tasksBridge: QuestsTasksBridgeService,
    private readonly predictorBridge: QuestsPredictorBridgeService,
  ) {}

  private normalizeDateKey(raw?: string | null): string {
    if (isValidDateKey(raw)) return raw.trim();
    return getMoscowDateKey();
  }

  private async hydrateDayBundle(
    boardId: string,
    boardSlug: string,
    dateKey: string,
    options: {
      enrichPredictor?: boolean;
      skipEnsure?: boolean;
      prefetchedTemplates?: QuestTemplateView[];
    } = {},
  ): Promise<QuestDayBundleView> {
    const templates =
      options.prefetchedTemplates ?? (await this.repo.listTemplates(boardId, false));
    const habitIds = templates.filter((t) => t.kind === 'HABIT_TREND').map((t) => t.id);
    const sinceDateKey = shiftDateKey(dateKey, -365);

    const [{ runs, stepsByRunId }, completedMap, metricsMap] = await Promise.all([
      options.skipEnsure
        ? this.repo.loadRunsAndSteps(boardId, dateKey)
        : this.repo.ensureDailyRuns(boardId, dateKey, templates),
      this.repo.getCompletedDateKeysMap(habitIds, sinceDateKey),
      this.repo.getLatestMetricsForDay(boardId, dateKey),
    ]);
    const runByTemplateId = new Map<string, RawQuestRunRow>(
      runs.map((r) => [r.template_id, r]),
    );

    let predictorReachable = false;
    let reportedTopicIds = new Set<string>();
    const hasPredictorSteps = templates.some(
      (t) =>
        t.kind === 'CHECKLIST' &&
        t.stepsConfig.some((s) => s.entityRef?.system === 'predictor'),
    );
    if (options.enrichPredictor !== false && hasPredictorSteps) {
      const pred = await this.predictorBridge.fetchDayReportedTopicIds(dateKey);
      predictorReachable = pred.reachable;
      reportedTopicIds = pred.reportedTopicIds;
    }

    const routines: QuestDailyRunView[] = [];
    const checklists: QuestDailyRunView[] = [];
    const habits: QuestDailyRunView[] = [];

    for (const tpl of templates) {
      const row = runByTemplateId.get(tpl.id);
      if (!row) continue;

      const rawSteps = stepsByRunId.get(row.id) ?? [];
      const steps: QuestStepRunView[] = rawSteps.map((s) => {
        if (s.entityRef?.system === 'predictor' && predictorReachable) {
          return {
            ...s,
            predictorReportPresent: reportedTopicIds.has(s.entityRef.entityId),
          };
        }
        return s;
      });

      const progress =
        tpl.kind === 'CHECKLIST'
          ? computeRunProgress(steps)
          : {
              total: 1,
              completed: row.status === 'DONE' || row.status === 'SKIPPED' ? 1 : 0,
              needsReview: row.status === 'NEEDS_REVIEW' ? 1 : 0,
              delegated: row.status === 'DELEGATED' ? 1 : 0,
              percent: row.status === 'DONE' || row.status === 'SKIPPED' ? 100 : 0,
            };

      let metricHint: string | null = null;
      if (tpl.metricBinding) {
        const val = metricsMap.get(tpl.metricBinding.metricKey);
        if (val !== undefined) {
          const unit = tpl.metricBinding.unit ? ` ${tpl.metricBinding.unit}` : '';
          const met =
            tpl.metricBinding.operator === '>='
              ? val >= tpl.metricBinding.threshold
              : val <= tpl.metricBinding.threshold;
          metricHint = `${val}${unit} / ${tpl.metricBinding.threshold}${unit}${met ? ' ✓' : ''}`;
        }
      }

      const hydrated: QuestDailyRunView = {
        id: row.id,
        boardId: row.board_id,
        templateId: row.template_id,
        dateKey: row.date_key,
        status: row.status,
        valueNumeric: row.value_numeric !== null ? Number(row.value_numeric) : null,
        noteText: row.note_text ?? null,
        completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
        completedBy: row.completed_by ?? null,
        taskSyncSnapshot: row.task_sync_snapshot ?? null,
        projectedNoteId: row.projected_note_id ?? null,
        template: tpl,
        steps,
        progress,
        metricHint,
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
      };

      if (tpl.kind === 'HABIT_TREND') {
        hydrated.habitStats = computeHabitStats(
          completedMap.get(tpl.id) ?? [],
          tpl.weeklyTargetDays,
          dateKey,
        );
        habits.push(hydrated);
      } else if (tpl.kind === 'CHECKLIST') {
        checklists.push(hydrated);
      } else {
        routines.push(hydrated);
      }
    }

    const routineCompleted = routines.filter((r) => r.status === 'DONE' || r.status === 'SKIPPED').length;
    const checklistStepsTotal = checklists.reduce((acc, c) => acc + c.progress.total, 0);
    const checklistStepsCompleted = checklists.reduce((acc, c) => acc + c.progress.completed, 0);
    const checklistNeedsReview = checklists.reduce((acc, c) => acc + c.progress.needsReview, 0);
    const habitCompletedToday = habits.filter((h) => h.status === 'DONE').length;

    const totalWeight = routines.length + checklistStepsTotal + habits.length;
    const doneWeight = routineCompleted + checklistStepsCompleted + habitCompletedToday;
    const summary: QuestDaySummary = {
      routineTotal: routines.length,
      routineCompleted,
      checklistStepsTotal,
      checklistStepsCompleted,
      checklistNeedsReview,
      habitTotal: habits.length,
      habitCompletedToday,
      overallPercent: totalWeight > 0 ? Math.round((doneWeight / totalWeight) * 100) : 0,
    };

    return {
      boardId,
      boardSlug,
      dateKey,
      routines,
      checklists,
      habits,
      summary,
      predictorReachable,
      tasksBridgeReachable: false,
    };
  }

  async getDayBundle(
    boardSlug: string,
    identity: RequestIdentity,
    rawDateKey?: string,
    options?: { checkTasksHealth?: boolean },
  ): Promise<QuestDayBundleView> {
    const board = await this.access.requireBoard(boardSlug, identity, 'view', { light: true });
    const dateKey = this.normalizeDateKey(rawDateKey);
    const bundle = await this.hydrateDayBundle(board.row.id, board.row.slug, dateKey);
    if (options?.checkTasksHealth) {
      bundle.tasksBridgeReachable = await this.tasksBridge.checkHealth();
    }
    return bundle;
  }

  async listTemplates(boardSlug: string, identity: RequestIdentity): Promise<QuestTemplateView[]> {
    const board = await this.access.requireBoard(boardSlug, identity, 'view', { light: true });
    return this.repo.listTemplates(board.row.id, false);
  }

  async createTemplate(
    boardSlug: string,
    dto: CreateQuestTemplateDto,
    identity: RequestIdentity,
  ): Promise<QuestTemplateView> {
    const board = await this.access.requireBoard(boardSlug, identity, 'post', { light: true });
    const existing = await this.repo.listTemplates(board.row.id, true);
    return this.repo.createTemplate({
      boardId: board.row.id,
      kind: dto.kind,
      title: dto.title,
      description: dto.description ?? null,
      icon: dto.icon,
      accentColor: dto.accentColor,
      sortOrder: dto.sortOrder ?? existing.length,
      daySlot: dto.daySlot,
      scheduledTime: dto.scheduledTime ?? null,
      weeklyTargetDays: dto.weeklyTargetDays,
      defaultExecutionMode: dto.defaultExecutionMode,
      stepsConfig: dto.stepsConfig ?? [],
      taskLink: dto.taskLink ?? null,
      entityRef: dto.entityRef ?? null,
      metricBinding: dto.metricBinding ?? null,
    });
  }

  async updateTemplate(
    boardSlug: string,
    templateId: string,
    dto: UpdateQuestTemplateDto,
    identity: RequestIdentity,
  ): Promise<QuestTemplateView> {
    const board = await this.access.requireBoard(boardSlug, identity, 'post', { light: true });
    const existing = await this.repo.findTemplateById(templateId);
    if (!existing || existing.boardId !== board.row.id) {
      throw new NotFoundException(`Шаблон квеста '${templateId}' не найден`);
    }
    const updated = await this.repo.updateTemplate(templateId, dto);
    if (!updated) throw new NotFoundException(`Шаблон квеста '${templateId}' не найден`);
    return updated;
  }

  async deleteTemplate(
    boardSlug: string,
    templateId: string,
    identity: RequestIdentity,
  ): Promise<{ deleted: boolean; id: string }> {
    const board = await this.access.requireBoard(boardSlug, identity, 'post', { light: true });
    const existing = await this.repo.findTemplateById(templateId);
    if (!existing || existing.boardId !== board.row.id) {
      throw new NotFoundException(`Шаблон квеста '${templateId}' не найден`);
    }
    const deleted = await this.repo.deleteTemplate(templateId);
    return { deleted, id: templateId };
  }

  /** Idempotently seeds the starter quests (daily schedule, Predictor 1..11, coding & reading habits). */
  async applyStarterPreset(
    boardSlug: string,
    identity: RequestIdentity,
    rawDateKey?: string,
  ): Promise<{ createdCount: number; bundle: QuestDayBundleView }> {
    const board = await this.access.requireBoard(boardSlug, identity, 'post', { light: true });
    const existing = await this.repo.listTemplates(board.row.id, true);
    const existingTitles = new Set(existing.map((t) => `${t.kind}:${t.title.toLowerCase()}`));
    let nextOrder = existing.length;
    const toCreate: Array<{
      boardId: string;
      kind: QuestTemplateView['kind'];
      title: string;
      sortOrder: number;
    } & Omit<CreateQuestTemplateDto, 'kind' | 'title'>> = [];

    const queueIfMissing = (
      kind: QuestTemplateView['kind'],
      title: string,
      extra: Omit<CreateQuestTemplateDto, 'kind' | 'title'>,
    ) => {
      const key = `${kind}:${title.toLowerCase()}`;
      if (existingTitles.has(key)) return;
      toCreate.push({
        boardId: board.row.id,
        kind,
        title,
        sortOrder: nextOrder++,
        ...extra,
      });
      existingTitles.add(key);
    };

    // 1. Daily routine items (manual toggle, grouped by slot)
    queueIfMissing('ROUTINE', 'Почистить зубы', { icon: '🪥', daySlot: 'MORNING', accentColor: 'sky' });
    queueIfMissing('ROUTINE', 'Позавтракать', { icon: '🍳', daySlot: 'MORNING', accentColor: 'lemon' });
    queueIfMissing('ROUTINE', 'Пообедать', { icon: '🥗', daySlot: 'DAY', accentColor: 'mint' });
    queueIfMissing('ROUTINE', 'Погулять', {
      icon: '🚶',
      daySlot: 'DAY',
      accentColor: 'mint',
      metricBinding: {
        source: 'miband',
        metricKey: 'steps',
        operator: '>=',
        threshold: 6000,
        unit: 'шагов',
        mode: 'SUGGEST',
      },
    });
    queueIfMissing('ROUTINE', 'Поужинать', { icon: '🍲', daySlot: 'EVENING', accentColor: 'peach' });
    queueIfMissing('ROUTINE', 'Сходить в душ', { icon: '🚿', daySlot: 'EVENING', accentColor: 'lavender' });

    // 2. Live checklist: Predictor 1..11 topics (live from :3080 or canonical offline fallback)
    if (!existingTitles.has('CHECKLIST:собрать аналитику predictor')) {
      const { topics } = await this.predictorBridge.fetchTopicsWithFallback();
      const stepsConfig: QuestStepConfig[] = topics.map((t, idx) => ({
        id: t.topicId,
        title: t.title,
        emoji: t.emoji,
        scheduleLabel: t.scheduleLabelUtc || null,
        externalUrl: this.predictorBridge.buildTopicUrl(t.topicId),
        promptUrl: t.drivePromptUrl || null,
        executionMode: 'MANUAL',
        entityRef: {
          system: 'predictor',
          entityType: 'topic',
          entityId: t.topicId,
          label: t.shortTitle,
          url: this.predictorBridge.buildTopicUrl(t.topicId),
        },
        sortOrder: idx,
      }));

      queueIfMissing('CHECKLIST', 'Собрать аналитику Predictor', {
        icon: '📊',
        accentColor: 'lavender',
        description: 'Пройтись по 11 топикам Predictor и подтвердить сбор ежедневной аналитики (позже — делегировать AI-агентам).',
        daySlot: 'DAY',
        defaultExecutionMode: 'MANUAL',
        stepsConfig,
        entityRef: {
          system: 'predictor',
          entityType: 'catalog',
          entityId: 'daily_analytics',
          label: 'Predictor 1..11',
          url: this.predictorBridge.webBase,
        },
      });
    }

    // 3. Soft-streak trend habits
    queueIfMissing('HABIT_TREND', 'Программирование', {
      icon: '💻',
      accentColor: 'sky',
      weeklyTargetDays: 5,
      description: 'Мягкий тренд: 5 дней в неделю, без жёсткого обнуления.',
    });
    queueIfMissing('HABIT_TREND', 'Чтение книг', {
      icon: '📚',
      accentColor: 'peach',
      weeklyTargetDays: 4,
      description: 'Мягкий тренд: 4 дня в неделю.',
    });

    const created = await this.repo.createTemplatesBatch(toCreate);
    const activeTemplates = [
      ...existing.filter((t) => !t.isArchived),
      ...created,
    ].sort((a, b) => a.sortOrder - b.sortOrder);

    const dateKey = this.normalizeDateKey(rawDateKey);
    const bundle = await this.hydrateDayBundle(board.row.id, board.row.slug, dateKey, {
      prefetchedTemplates: activeTemplates,
    });
    return { createdCount: created.length, bundle };
  }

  async toggleDailyRun(
    boardSlug: string,
    templateId: string,
    dto: ToggleQuestRunDto,
    identity: RequestIdentity,
  ): Promise<QuestDayBundleView> {
    const board = await this.access.requireBoard(boardSlug, identity, 'post', { light: true });
    const tpl = await this.repo.findTemplateById(templateId);
    if (!tpl || tpl.boardId !== board.row.id) {
      throw new NotFoundException(`Шаблон квеста '${templateId}' не найден`);
    }
    const dateKey = this.normalizeDateKey(dto.dateKey);
    const run = await this.repo.findOrCreateSingleRun(board.row.id, tpl.id, dateKey);
    if (!run) throw new BadRequestException('Не удалось создать дневной прогон квеста');

    const nextStatus: QuestStatus = dto.status ?? (run.status === 'DONE' ? 'OPEN' : 'DONE');
    const now = new Date().toISOString();
    await this.repo.updateRun(
      run.id,
      {
        status: nextStatus,
        valueNumeric: dto.valueNumeric,
        noteText: dto.noteText,
        completedAt: nextStatus === 'DONE' ? now : null,
        completedBy: nextStatus === 'DONE' ? dto.completedBy || identity.profileName || identity.profileId : null,
      },
      run,
    );

    return this.hydrateDayBundle(board.row.id, board.row.slug, dateKey, { enrichPredictor: false });
  }

  async updateStepRun(
    boardSlug: string,
    runId: string,
    stepId: string,
    dto: UpdateQuestStepRunDto,
    identity: RequestIdentity,
  ): Promise<QuestDayBundleView> {
    const board = await this.access.requireBoard(boardSlug, identity, 'post', { light: true });
    const [run, existingStep] = await Promise.all([
      this.repo.findRunById(runId),
      this.repo.findStepRun(runId, stepId),
    ]);
    if (!run || run.board_id !== board.row.id) {
      throw new NotFoundException(`Дневной прогон '${runId}' не найден`);
    }
    if (!existingStep) {
      throw new NotFoundException(`Шаг '${stepId}' не найден в прогоне '${runId}'`);
    }

    const now = new Date().toISOString();
    const nextStatus: QuestStatus = dto.status ?? existingStep.status;
    const confirmedAt =
      nextStatus === 'DONE' ? existingStep.confirmedAt || now : dto.status ? null : existingStep.confirmedAt;
    const confirmedBy =
      nextStatus === 'DONE'
        ? dto.confirmedBy || identity.profileName || identity.profileId
        : dto.status
          ? null
          : existingStep.confirmedBy;

    const updatedStep = await this.repo.updateStepRun(
      runId,
      stepId,
      {
        status: nextStatus,
        executionMode: dto.executionMode,
        artifactNote: dto.artifactNote,
        confirmedAt,
        confirmedBy,
        externalUrl: dto.externalUrl,
      },
      existingStep,
    );

    // Recompute parent checklist run status automatically
    const allSteps = await this.repo.listStepsForRun(runId);
    const prog = computeRunProgress(allSteps);
    const parentStatus: QuestStatus =
      prog.total > 0 && prog.completed === prog.total
        ? 'DONE'
        : prog.needsReview > 0
          ? 'NEEDS_REVIEW'
          : prog.completed > 0 || prog.delegated > 0
            ? 'IN_PROGRESS'
            : 'OPEN';
    await this.repo.updateRun(
      runId,
      {
        status: parentStatus,
        completedAt: parentStatus === 'DONE' ? now : null,
        completedBy: parentStatus === 'DONE' ? confirmedBy : null,
      },
      run,
    );

    // Best-effort push status to linked lemon-tasks todoItem
    if (updatedStep?.taskLink && dto.status) {
      void this.tasksBridge.pushQuestStatusToTask(updatedStep.taskLink, nextStatus);
    }

    return this.hydrateDayBundle(board.row.id, board.row.slug, run.date_key, {
      enrichPredictor: false,
      skipEnsure: true,
    });
  }

  async linkToTask(
    boardSlug: string,
    dto: LinkQuestToTaskDto,
    identity: RequestIdentity,
  ): Promise<QuestDayBundleView> {
    const board = await this.access.requireBoard(boardSlug, identity, 'post', { light: true });
    const tpl = await this.repo.findTemplateById(dto.templateId);
    if (!tpl || tpl.boardId !== board.row.id) {
      throw new NotFoundException(`Шаблон квеста '${dto.templateId}' не найден`);
    }
    const dateKey = this.normalizeDateKey(dto.dateKey);
    const link: QuestTaskLink = {
      taskId: dto.taskId,
      taskKey: dto.taskKey,
      boardId: dto.boardId,
      todoId: dto.todoId ?? null,
      title: dto.title,
      syncedAt: new Date().toISOString(),
    };

    const questRefPayload = {
      boardSlug: board.row.slug,
      questId: tpl.id,
      questTitle: tpl.title,
      questKind: tpl.kind,
      ...(dto.stepId ? { stepId: dto.stepId } : {}),
      runDateKey: dateKey,
    };

    if (dto.stepId) {
      const nextSteps = tpl.stepsConfig.map((s) =>
        s.id === dto.stepId ? { ...s, taskLink: link } : s,
      );
      await this.repo.updateTemplate(tpl.id, { stepsConfig: nextSteps });
      const { runs } = await this.repo.ensureDailyRuns(board.row.id, dateKey, [
        { ...tpl, stepsConfig: nextSteps },
      ]);
      const run = runs.find((r) => r.template_id === tpl.id);
      if (run) {
        await this.repo.updateStepRun(run.id, dto.stepId, { taskLink: link });
      }
      const stepMeta = tpl.stepsConfig.find((s) => s.id === dto.stepId);
      if (stepMeta) (questRefPayload as any).stepTitle = stepMeta.title;
    } else {
      await this.repo.updateTemplate(tpl.id, { taskLink: link });
    }

    // Best-effort mirror questRef into lemon-tasks (never blocks local save)
    void this.tasksBridge.attachQuestRefToTaskOrTodo(link, questRefPayload);

    return this.hydrateDayBundle(board.row.id, board.row.slug, dateKey, { enrichPredictor: false });
  }

  async createAndLinkTask(
    boardSlug: string,
    dto: CreateTaskFromQuestDto,
    identity: RequestIdentity,
  ): Promise<{ task: any | null; reachable: boolean; bundle: QuestDayBundleView }> {
    const board = await this.access.requireBoard(boardSlug, identity, 'post', { light: true });
    const tpl = await this.repo.findTemplateById(dto.templateId);
    if (!tpl || tpl.boardId !== board.row.id) {
      throw new NotFoundException(`Шаблон квеста '${dto.templateId}' не найден`);
    }
    const dateKey = this.normalizeDateKey(dto.dateKey);
    const stepMeta = dto.stepId ? tpl.stepsConfig.find((s) => s.id === dto.stepId) : null;
    const title = (dto.title || stepMeta?.title || tpl.title).trim();
    const questRef = {
      boardSlug: board.row.slug,
      questId: tpl.id,
      questTitle: tpl.title,
      questKind: tpl.kind,
      ...(stepMeta ? { stepId: stepMeta.id, stepTitle: stepMeta.title } : {}),
      runDateKey: dateKey,
    };

    if (dto.existingTaskId?.trim()) {
      const appended = await this.tasksBridge.appendTodoToTask(dto.existingTaskId.trim(), {
        title,
        questRef,
      });
      if (!appended) {
        return {
          task: null,
          reachable: false,
          bundle: await this.hydrateDayBundle(board.row.id, board.row.slug, dateKey, {
            enrichPredictor: false,
          }),
        };
      }
      const bundle = await this.linkToTask(
        boardSlug,
        {
          templateId: tpl.id,
          stepId: dto.stepId ?? null,
          dateKey,
          taskId: appended.task.id,
          taskKey: appended.task.key,
          boardId: appended.task.boardId,
          todoId: appended.todoId,
          title: appended.task.title,
        },
        identity,
      );
      return { task: appended.task, reachable: true, bundle };
    }

    const todoItems =
      dto.includeStepsAsTodos && !dto.stepId && tpl.stepsConfig.length > 0
        ? tpl.stepsConfig.map((s) => ({
            id: `todo-${s.id}`,
            title: s.title,
            itemStatus: 'OPEN',
            questRef: {
              ...questRef,
              stepId: s.id,
              stepTitle: s.title,
            },
          }))
        : undefined;

    const created = await this.tasksBridge.createTaskForQuest({
      boardId: dto.tasksBoardId,
      title,
      description: dto.description || tpl.description || `Квест из Lemon Boards (${board.row.slug})`,
      questRef,
      todoItems,
    });
    if (!created) {
      return {
        task: null,
        reachable: false,
        bundle: await this.hydrateDayBundle(board.row.id, board.row.slug, dateKey, {
          enrichPredictor: false,
        }),
      };
    }

    const bundle = await this.linkToTask(
      boardSlug,
      {
        templateId: tpl.id,
        stepId: dto.stepId ?? null,
        dateKey,
        taskId: created.id,
        taskKey: created.key,
        boardId: created.boardId,
        todoId: null,
        title: created.title,
      },
      identity,
    );
    return { task: created, reachable: true, bundle };
  }

  async syncBoardTasks(
    boardSlug: string,
    identity: RequestIdentity,
    rawDateKey?: string,
  ): Promise<{ reachable: boolean; updatedLinks: number; bundle: QuestDayBundleView }> {
    const board = await this.access.requireBoard(boardSlug, identity, 'post', { light: true });
    const dateKey = this.normalizeDateKey(rawDateKey);
    const templates = await this.repo.listTemplates(board.row.id, false);
    const { runs, stepsByRunId } = await this.repo.ensureDailyRuns(board.row.id, dateKey, templates);

    const taskIds: string[] = [];
    for (const tpl of templates) {
      if (tpl.taskLink?.taskId) taskIds.push(tpl.taskLink.taskId);
      for (const s of tpl.stepsConfig) {
        if (s.taskLink?.taskId) taskIds.push(s.taskLink.taskId);
      }
    }
    const { reachable, byId } = await this.tasksBridge.fetchTaskStatuses(taskIds);
    let updatedLinks = 0;

    if (reachable) {
      const now = new Date().toISOString();
      for (const tpl of templates) {
        let tplChanged = false;
        let nextTplLink = tpl.taskLink;
        if (tpl.taskLink && byId.has(tpl.taskLink.taskId)) {
          const remote = byId.get(tpl.taskLink.taskId)!;
          const todo = tpl.taskLink.todoId
            ? remote.todoItems.find((t) => t.id === tpl.taskLink!.todoId)
            : null;
          nextTplLink = {
            ...tpl.taskLink,
            taskKey: remote.key,
            title: remote.title,
            cachedStatus: remote.status,
            cachedTodoStatus: todo?.itemStatus ?? (todo ? (todo.completed ? 'DONE' : 'OPEN') : null),
            syncedAt: now,
          };
          tplChanged = true;
          updatedLinks += 1;
        }

        const nextSteps = tpl.stepsConfig.map((s) => {
          if (!s.taskLink || !byId.has(s.taskLink.taskId)) return s;
          const remote = byId.get(s.taskLink.taskId)!;
          const todo = s.taskLink.todoId
            ? remote.todoItems.find((t) => t.id === s.taskLink!.todoId)
            : null;
          tplChanged = true;
          updatedLinks += 1;
          return {
            ...s,
            taskLink: {
              ...s.taskLink,
              taskKey: remote.key,
              title: remote.title,
              cachedStatus: remote.status,
              cachedTodoStatus: todo?.itemStatus ?? (todo ? (todo.completed ? 'DONE' : 'OPEN') : null),
              syncedAt: now,
            },
          };
        });

        if (tplChanged) {
          await this.repo.updateTemplate(tpl.id, { taskLink: nextTplLink, stepsConfig: nextSteps });
          const run = runs.find((r) => r.template_id === tpl.id);
          if (run) {
            for (const stepRow of stepsByRunId.get(run.id) ?? []) {
              const updatedCfg = nextSteps.find((ns) => ns.id === stepRow.stepId);
              if (updatedCfg?.taskLink) {
                await this.repo.updateStepRun(run.id, stepRow.stepId, {
                  taskLink: updatedCfg.taskLink,
                });
              }
            }
          }
        }
      }
    }

    const bundle = await this.hydrateDayBundle(board.row.id, board.row.slug, dateKey, {
      enrichPredictor: false,
    });
    bundle.tasksBridgeReachable = reachable;
    return { reachable, updatedLinks, bundle };
  }

  /** Optional projection of a daily quest run summary into a clean `board_notes` card. */
  async publishRunToBoardNote(
    boardSlug: string,
    runId: string,
    identity: RequestIdentity,
  ): Promise<{ noteId: string; bundle: QuestDayBundleView }> {
    const board = await this.access.requireBoard(boardSlug, identity, 'post', { light: true });
    const run = await this.repo.findRunById(runId);
    if (!run || run.board_id !== board.row.id) {
      throw new NotFoundException(`Дневной прогон '${runId}' не найден`);
    }
    const [tpl, steps] = await Promise.all([
      this.repo.findTemplateById(run.template_id),
      this.repo.listStepsForRun(runId),
    ]);
    if (!tpl) throw new NotFoundException('Шаблон квеста не найден');
    const prog = computeRunProgress(steps);
    const lines = [
      `${tpl.icon} **${tpl.title}** (${run.date_key})`,
      tpl.kind === 'CHECKLIST'
        ? `Прогресс: ${prog.completed}/${prog.total} (${prog.percent}%)`
        : `Статус: ${run.status === 'DONE' ? 'Выполнено' : run.status}`,
      ...steps
        .filter((s) => s.status === 'DONE' || s.status === 'NEEDS_REVIEW')
        .slice(0, 12)
        .map((s) => `- ${s.status === 'DONE' ? '✅' : '👀'} ${s.emoji ?? ''} ${s.title}`),
    ];

    const noteTitle = `${tpl.icon} ${tpl.title} · ${run.date_key}`;
    const noteContent = lines.join('\n');

    let noteId: string | null = null;
    if (run.projected_note_id) {
      try {
        const updated = await this.notes.updateNote(
          run.projected_note_id,
          {
            title: noteTitle,
            content: noteContent,
          },
          identity,
        );
        noteId = updated.id;
      } catch {
        // Old projected note was deleted or unreachable — recreate cleanly below
        noteId = null;
      }
    }

    if (!noteId) {
      const created = await this.notes.createNote(
        boardSlug,
        {
          title: noteTitle,
          content: noteContent,
          style: tpl.kind === 'CHECKLIST' ? 'TODO' : 'STICKY',
          accentColor: (tpl.accentColor as any) || 'lavender',
          tags: ['quest', tpl.kind.toLowerCase()],
          dateKey: run.date_key,
        },
        identity,
      );
      noteId = created.id;
      await this.repo.updateRun(runId, { projectedNoteId: noteId }, run);
    }

    const bundle = await this.hydrateDayBundle(board.row.id, board.row.slug, run.date_key, {
      enrichPredictor: false,
      skipEnsure: true,
    });
    return { noteId, bundle };
  }

  async ingestMetric(
    boardSlug: string,
    dto: IngestQuestMetricDto,
    identity: RequestIdentity,
  ): Promise<{ reading: QuestMetricReadingView; matchedTemplateIds: string[]; autoCompletedIds: string[] }> {
    const board = await this.access.requireBoard(boardSlug, identity, 'post', { light: true });
    const dateKey = this.normalizeDateKey(dto.dateKey);
    const reading = await this.repo.recordMetric({
      boardId: board.row.id,
      dateKey,
      source: dto.source,
      metricKey: dto.metricKey,
      value: dto.value,
      unit: dto.unit ?? null,
      payload: dto.payload ?? {},
    });

    const templates = await this.repo.listTemplates(board.row.id, false);
    const matching = templates.filter(
      (t) =>
        t.metricBinding &&
        t.metricBinding.metricKey === dto.metricKey &&
        (t.metricBinding.source === dto.source || dto.source === 'manual'),
    );
    const autoCompletedIds: string[] = [];
    if (matching.length > 0) {
      const { runs } = await this.repo.ensureDailyRuns(board.row.id, dateKey, matching);
      for (const tpl of matching) {
        const b = tpl.metricBinding!;
        const met = b.operator === '>=' ? dto.value >= b.threshold : dto.value <= b.threshold;
        const run = runs.find((r) => r.template_id === tpl.id);
        if (!run) continue;
        await this.repo.updateRun(run.id, { valueNumeric: dto.value });
        if (met && b.mode === 'AUTO_COMPLETE' && run.status !== 'DONE') {
          await this.repo.updateRun(run.id, {
            status: 'DONE',
            completedAt: new Date().toISOString(),
            completedBy: `metric:${dto.source}:${dto.metricKey}`,
          });
          autoCompletedIds.push(tpl.id);
        }
      }
    }

    return {
      reading,
      matchedTemplateIds: matching.map((t) => t.id),
      autoCompletedIds,
    };
  }

  /**
   * Internal lookup used by `<lemon-internal-quest-pill>`.
   * Respects board privacy and `allowAgents` guardrails.
   */
  async resolveInternalByEntity(
    system: string,
    entityId: string,
    rawDateKey: string | undefined,
    identity: RequestIdentity,
  ): Promise<{ dateKey: string; matches: QuestInternalEntityMatchView[] }> {
    const cleanSystem = system.trim();
    const cleanEntityId = entityId.trim();
    const dateKey = this.normalizeDateKey(rawDateKey);
    if (!cleanSystem || !cleanEntityId) return { dateKey, matches: [] };

    const candidates = await this.repo.findTemplatesMatchingEntity(cleanSystem, cleanEntityId);
    const matches: QuestInternalEntityMatchView[] = [];

    for (const c of candidates) {
      // Skip boards the caller cannot view
      try {
        await this.access.requireBoard(c.template.boardId, identity, 'view', { light: true });
      } catch {
        continue;
      }
      const { runs, stepsByRunId } = await this.repo.ensureDailyRuns(
        c.template.boardId,
        dateKey,
        [c.template],
      );
      const run = runs.find((r) => r.template_id === c.template.id);
      if (!run) continue;
      const steps = stepsByRunId.get(run.id) ?? [];
      const progress =
        c.template.kind === 'CHECKLIST'
          ? computeRunProgress(steps)
          : {
              total: 1,
              completed: run.status === 'DONE' || run.status === 'SKIPPED' ? 1 : 0,
              needsReview: run.status === 'NEEDS_REVIEW' ? 1 : 0,
              delegated: run.status === 'DELEGATED' ? 1 : 0,
              percent: run.status === 'DONE' || run.status === 'SKIPPED' ? 100 : 0,
            };
      const stepRun = c.stepConfig ? steps.find((s) => s.stepId === c.stepConfig!.id) : null;
      matches.push({
        boardId: c.template.boardId,
        boardSlug: c.boardSlug,
        boardTitle: c.boardTitle,
        templateId: c.template.id,
        questTitle: c.template.title,
        questKind: c.template.kind,
        runId: run.id,
        dateKey,
        stepId: stepRun?.stepId ?? null,
        stepTitle: stepRun?.title ?? null,
        status: stepRun?.status ?? run.status,
        executionMode: stepRun?.executionMode ?? c.template.defaultExecutionMode,
        progress,
        openUrlPath: `/boards/${encodeURIComponent(c.boardSlug)}?mode=quests&date=${encodeURIComponent(dateKey)}`,
      });
    }

    return { dateKey, matches };
  }

  async quickConfirmInternalStep(
    runId: string,
    stepId: string,
    identity: RequestIdentity,
  ): Promise<QuestInternalEntityMatchView> {
    const run = await this.repo.findRunById(runId);
    if (!run) throw new NotFoundException(`Прогон '${runId}' не найден`);
    const board = await this.access.requireBoard(run.board_id, identity, 'post', { light: true });
    const bundle = await this.updateStepRun(
      board.row.slug,
      runId,
      stepId,
      { status: 'DONE', confirmedBy: identity.profileName || identity.profileId },
      identity,
    );
    const parent = [...bundle.checklists, ...bundle.routines, ...bundle.habits].find(
      (r) => r.id === runId,
    );
    const step = parent?.steps.find((s) => s.stepId === stepId);
    if (!parent || !step) throw new NotFoundException(`Шаг '${stepId}' не найден`);
    return {
      boardId: board.row.id,
      boardSlug: board.row.slug,
      boardTitle: board.row.title,
      templateId: parent.templateId,
      questTitle: parent.template.title,
      questKind: parent.template.kind,
      runId: parent.id,
      dateKey: parent.dateKey,
      stepId: step.stepId,
      stepTitle: step.title,
      status: step.status,
      executionMode: step.executionMode,
      progress: parent.progress,
      openUrlPath: `/boards/${encodeURIComponent(board.row.slug)}?mode=quests&date=${encodeURIComponent(parent.dateKey)}`,
    };
  }
}
