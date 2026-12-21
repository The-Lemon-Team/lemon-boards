import { Injectable, Logger } from '@nestjs/common';
import { QuestStatus, QuestTaskLink } from '@lemon/boards-sdk';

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

/**
 * Best-effort HTTP bridge to `lemon-tasks` (:3030/api).
 * Never throws when `lemon-tasks` is offline — quests remain 100% autonomous.
 */
@Injectable()
export class QuestsTasksBridgeService {
  private readonly logger = new Logger(QuestsTasksBridgeService.name);
  private readonly baseUrl = (process.env.LEMON_TASKS_API_URL || 'http://127.0.0.1:3030/api').replace(
    /\/+$/,
    '',
  );
  private readonly timeoutMs = 3000;

  private async requestJson<T>(path: string, init?: RequestInit): Promise<T | null> {
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        headers: {
          'Content-Type': 'application/json',
          ...(init?.headers ?? {}),
        },
        signal: AbortSignal.timeout(this.timeoutMs),
        ...init,
      });
      if (!res.ok) {
        this.logger.warn(`lemon-tasks HTTP ${res.status} on ${path}`);
        return null;
      }
      return (await res.json()) as T;
    } catch {
      return null;
    }
  }

  async checkHealth(): Promise<boolean> {
    const res = await this.requestJson<{ ok?: boolean; status?: string }>('/health');
    return res !== null;
  }

  async listBoards(): Promise<{ reachable: boolean; boards: TasksBridgeBoardSummary[] }> {
    const data = await this.requestJson<TasksBridgeBoardSummary[]>('/boards');
    if (!Array.isArray(data)) return { reachable: false, boards: [] };
    return { reachable: true, boards: data };
  }

  async searchTasks(
    search?: string,
    boardId?: string,
  ): Promise<{ reachable: boolean; tasks: TasksBridgeTaskSummary[] }> {
    const params = new URLSearchParams();
    if (boardId?.trim()) params.set('boardId', boardId.trim());
    if (search?.trim()) params.set('search', search.trim());
    const qs = params.toString();
    const data = await this.requestJson<TasksBridgeTaskSummary[]>(`/tasks${qs ? `?${qs}` : ''}`);
    if (!Array.isArray(data)) return { reachable: false, tasks: [] };
    return { reachable: true, tasks: data.slice(0, 40) };
  }

  async getTask(taskId: string): Promise<TasksBridgeTaskSummary | null> {
    return this.requestJson<TasksBridgeTaskSummary>(`/tasks/${encodeURIComponent(taskId)}`);
  }

  async createTaskForQuest(input: {
    boardId: string;
    title: string;
    description?: string;
    questRef: Record<string, unknown>;
    todoItems?: Array<{ id?: string; title: string; itemStatus?: string; questRef?: Record<string, unknown> }>;
  }): Promise<TasksBridgeTaskSummary | null> {
    return this.requestJson<TasksBridgeTaskSummary>('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        boardId: input.boardId,
        title: input.title,
        description: input.description,
        tags: ['quest'],
        questRef: input.questRef,
        ...(input.todoItems && input.todoItems.length > 0 ? { todoItems: input.todoItems } : {}),
      }),
    });
  }

  async appendTodoToTask(
    taskId: string,
    todo: { title: string; itemStatus?: string; questRef?: Record<string, unknown> },
  ): Promise<{ task: TasksBridgeTaskSummary; todoId: string } | null> {
    const task = await this.getTask(taskId);
    if (!task) return null;
    const todoId = `todo-quest-${Date.now()}`;
    const nextTodos = [
      ...(task.todoItems ?? []),
      {
        id: todoId,
        title: todo.title,
        completed: todo.itemStatus === 'DONE',
        itemStatus: todo.itemStatus ?? 'OPEN',
        ...(todo.questRef ? { questRef: todo.questRef } : {}),
      },
    ];
    const updated = await this.requestJson<TasksBridgeTaskSummary>(
      `/tasks/${encodeURIComponent(task.id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ todoItems: nextTodos }),
      },
    );
    if (!updated) return null;
    return { task: updated, todoId };
  }

  async attachQuestRefToTaskOrTodo(
    link: QuestTaskLink,
    questRef: Record<string, unknown>,
  ): Promise<boolean> {
    if (link.todoId) {
      const res = await this.requestJson(
        `/tasks/${encodeURIComponent(link.taskId)}/todos/${encodeURIComponent(link.todoId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ questRef }),
        },
      );
      return res !== null;
    }
    const res = await this.requestJson(`/tasks/${encodeURIComponent(link.taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ questRef }),
    });
    return res !== null;
  }

  async pushQuestStatusToTask(link: QuestTaskLink, status: QuestStatus): Promise<boolean> {
    if (link.todoId) {
      const res = await this.requestJson(
        `/tasks/${encodeURIComponent(link.taskId)}/todos/${encodeURIComponent(link.todoId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            itemStatus: status,
            completedBy: 'lemon-boards-quests',
          }),
        },
      );
      return res !== null;
    }
    return false;
  }

  async fetchTaskStatuses(
    taskIds: string[],
  ): Promise<{ reachable: boolean; byId: Map<string, TasksBridgeTaskSummary> }> {
    const unique = Array.from(new Set(taskIds.filter(Boolean)));
    const byId = new Map<string, TasksBridgeTaskSummary>();
    if (unique.length === 0) {
      return { reachable: await this.checkHealth(), byId };
    }
    let anySuccess = false;
    await Promise.all(
      unique.map(async (id) => {
        const task = await this.getTask(id);
        if (task) {
          anySuccess = true;
          byId.set(task.id, task);
        }
      }),
    );
    return { reachable: anySuccess, byId };
  }
}
