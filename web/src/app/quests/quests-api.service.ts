import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  CreateQuestTemplateInput,
  CreateTaskFromQuestInput,
  LinkQuestToTaskInput,
  QuestDayBundleView,
  QuestTemplateView,
  ToggleQuestRunInput,
  UpdateQuestStepRunInput,
  UpdateQuestTemplateInput,
} from '@lemon/boards-sdk';

export interface TasksBridgeBoardSummary {
  id: string;
  slug: string;
  title: string;
  keyPrefix: string;
  tasksCount: number;
}

export interface TasksBridgeTodoSummary {
  id: string;
  title: string;
  completed: boolean;
  itemStatus?: string;
}

export interface TasksBridgeTaskSummary {
  id: string;
  boardId: string;
  key: string;
  title: string;
  status: string;
  priority: string;
  todoItems: TasksBridgeTodoSummary[];
}

@Injectable({ providedIn: 'root' })
export class QuestsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api';

  getDayBundle(
    slug: string,
    dateKey?: string,
    checkTasks = false,
  ): Promise<QuestDayBundleView> {
    let params = new HttpParams();
    if (dateKey) params = params.set('date', dateKey);
    if (checkTasks) params = params.set('checkTasks', 'true');
    return firstValueFrom(
      this.http.get<QuestDayBundleView>(`${this.base}/boards/${encodeURIComponent(slug)}/quests/day`, {
        params,
      }),
    );
  }

  createTemplate(slug: string, input: CreateQuestTemplateInput): Promise<QuestTemplateView> {
    return firstValueFrom(
      this.http.post<QuestTemplateView>(
        `${this.base}/boards/${encodeURIComponent(slug)}/quests/templates`,
        input,
      ),
    );
  }

  updateTemplate(
    slug: string,
    templateId: string,
    patch: UpdateQuestTemplateInput,
  ): Promise<QuestTemplateView> {
    return firstValueFrom(
      this.http.patch<QuestTemplateView>(
        `${this.base}/boards/${encodeURIComponent(slug)}/quests/templates/${encodeURIComponent(templateId)}`,
        patch,
      ),
    );
  }

  deleteTemplate(slug: string, templateId: string): Promise<{ deleted: boolean; id: string }> {
    return firstValueFrom(
      this.http.delete<{ deleted: boolean; id: string }>(
        `${this.base}/boards/${encodeURIComponent(slug)}/quests/templates/${encodeURIComponent(templateId)}`,
      ),
    );
  }

  applyStarterPreset(
    slug: string,
    dateKey?: string,
  ): Promise<{ createdCount: number; bundle: QuestDayBundleView }> {
    let params = new HttpParams();
    if (dateKey) params = params.set('date', dateKey);
    return firstValueFrom(
      this.http.post<{ createdCount: number; bundle: QuestDayBundleView }>(
        `${this.base}/boards/${encodeURIComponent(slug)}/quests/preset/starter`,
        {},
        { params },
      ),
    );
  }

  toggleDailyRun(
    slug: string,
    templateId: string,
    input: ToggleQuestRunInput,
  ): Promise<QuestDayBundleView> {
    return firstValueFrom(
      this.http.patch<QuestDayBundleView>(
        `${this.base}/boards/${encodeURIComponent(slug)}/quests/runs/${encodeURIComponent(templateId)}/toggle`,
        input,
      ),
    );
  }

  updateStepRun(
    slug: string,
    runId: string,
    stepId: string,
    input: UpdateQuestStepRunInput,
  ): Promise<QuestDayBundleView> {
    return firstValueFrom(
      this.http.patch<QuestDayBundleView>(
        `${this.base}/boards/${encodeURIComponent(slug)}/quests/runs/${encodeURIComponent(runId)}/steps/${encodeURIComponent(stepId)}`,
        input,
      ),
    );
  }

  linkToTask(slug: string, input: LinkQuestToTaskInput): Promise<QuestDayBundleView> {
    return firstValueFrom(
      this.http.post<QuestDayBundleView>(
        `${this.base}/boards/${encodeURIComponent(slug)}/quests/tasks/link`,
        input,
      ),
    );
  }

  createAndLinkTask(
    slug: string,
    input: CreateTaskFromQuestInput,
  ): Promise<{ task: TasksBridgeTaskSummary | null; reachable: boolean; bundle: QuestDayBundleView }> {
    return firstValueFrom(
      this.http.post<{ task: TasksBridgeTaskSummary | null; reachable: boolean; bundle: QuestDayBundleView }>(
        `${this.base}/boards/${encodeURIComponent(slug)}/quests/tasks/create`,
        input,
      ),
    );
  }

  syncBoardTasks(
    slug: string,
    dateKey?: string,
  ): Promise<{ reachable: boolean; updatedLinks: number; bundle: QuestDayBundleView }> {
    let params = new HttpParams();
    if (dateKey) params = params.set('date', dateKey);
    return firstValueFrom(
      this.http.post<{ reachable: boolean; updatedLinks: number; bundle: QuestDayBundleView }>(
        `${this.base}/boards/${encodeURIComponent(slug)}/quests/tasks/sync`,
        {},
        { params },
      ),
    );
  }

  publishRunToNote(
    slug: string,
    runId: string,
  ): Promise<{ noteId: string; bundle: QuestDayBundleView }> {
    return firstValueFrom(
      this.http.post<{ noteId: string; bundle: QuestDayBundleView }>(
        `${this.base}/boards/${encodeURIComponent(slug)}/quests/runs/${encodeURIComponent(runId)}/publish-note`,
        {},
      ),
    );
  }

  listTasksBoards(): Promise<{ reachable: boolean; boards: TasksBridgeBoardSummary[] }> {
    return firstValueFrom(
      this.http.get<{ reachable: boolean; boards: TasksBridgeBoardSummary[] }>(
        `${this.base}/quests/tasks-bridge/boards`,
      ),
    );
  }

  searchTasks(
    search?: string,
    boardId?: string,
  ): Promise<{ reachable: boolean; tasks: TasksBridgeTaskSummary[] }> {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    if (boardId) params = params.set('boardId', boardId);
    return firstValueFrom(
      this.http.get<{ reachable: boolean; tasks: TasksBridgeTaskSummary[] }>(
        `${this.base}/quests/tasks-bridge/search`,
        { params },
      ),
    );
  }
}
