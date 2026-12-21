import { Injectable, computed, inject, signal } from '@angular/core';
import {
  CreateQuestTemplateInput,
  CreateTaskFromQuestInput,
  LinkQuestToTaskInput,
  QuestDayBundleView,
  UpdateQuestStepRunInput,
  UpdateQuestTemplateInput,
  getMoscowDateKey,
  shiftDateKey,
} from '@lemon/boards-sdk';
import { toErrorMessage } from '../core/boards-api.service';
import { ToastService } from '../core/toast.service';
import { QuestsApiService } from './quests-api.service';

@Injectable({ providedIn: 'root' })
export class QuestsBoardStore {
  private readonly api = inject(QuestsApiService);
  private readonly toast = inject(ToastService);

  private readonly cache = new Map<string, QuestDayBundleView>();
  private readonly maxCacheEntries = 30;
  private readonly inflight = new Map<string, Promise<QuestDayBundleView>>();

  readonly boardSlug = signal<string | null>(null);
  readonly dateKey = signal<string>(getMoscowDateKey());
  readonly bundle = signal<QuestDayBundleView | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  /** Incremented whenever a quest summary is published to board_notes so BoardWorkspacePage refreshes notes. */
  readonly boardNotesVersion = signal(0);

  readonly todayKey = computed(() => getMoscowDateKey());
  readonly isToday = computed(() => this.dateKey() === this.todayKey());
  readonly totalTemplates = computed(() => {
    const b = this.bundle();
    if (!b) return 0;
    return b.routines.length + b.checklists.length + b.habits.length;
  });

  private cacheKey(slug: string, dateKey: string): string {
    return `${slug}::${dateKey}`;
  }

  private putCache(key: string, value: QuestDayBundleView): void {
    if (this.cache.has(key)) this.cache.delete(key);
    this.cache.set(key, value);
    while (this.cache.size > this.maxCacheEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
  }

  private invalidateBoardCache(slug: string): void {
    const prefix = `${slug}::`;
    for (const k of Array.from(this.cache.keys())) {
      if (k.startsWith(prefix)) this.cache.delete(k);
    }
  }

  async ensureLoaded(slug: string, dateKey?: string, force = false): Promise<QuestDayBundleView | null> {
    if (!slug) return null;
    const dk = dateKey || this.dateKey() || getMoscowDateKey();
    const key = this.cacheKey(slug, dk);
    this.boardSlug.set(slug);
    this.dateKey.set(dk);

    if (!force && this.cache.has(key)) {
      const cached = this.cache.get(key)!;
      this.bundle.set(cached);
      this.error.set(null);
      return cached;
    }

    const existing = this.inflight.get(key);
    if (existing) return existing;

    this.loading.set(true);
    this.error.set(null);
    const promise = this.api
      .getDayBundle(slug, dk, true)
      .then((res) => {
        this.putCache(key, res);
        if (this.boardSlug() === slug && this.dateKey() === dk) {
          this.bundle.set(res);
        }
        return res;
      })
      .catch((err) => {
        const msg = toErrorMessage(err);
        if (this.boardSlug() === slug && this.dateKey() === dk) {
          this.error.set(msg);
        }
        throw err;
      })
      .finally(() => {
        this.inflight.delete(key);
        if (this.boardSlug() === slug && this.dateKey() === dk) {
          this.loading.set(false);
        }
      });

    this.inflight.set(key, promise);
    try {
      return await promise;
    } catch {
      return null;
    }
  }

  private setBundle(next: QuestDayBundleView): void {
    this.putCache(this.cacheKey(next.boardSlug, next.dateKey), next);
    if (!this.boardSlug() || this.boardSlug() === next.boardSlug) {
      this.boardSlug.set(next.boardSlug);
      if (this.dateKey() === next.dateKey) {
        this.bundle.set(next);
      }
    }
  }

  async shiftDay(deltaDays: number): Promise<void> {
    const slug = this.boardSlug();
    if (!slug) return;
    await this.ensureLoaded(slug, shiftDateKey(this.dateKey(), deltaDays));
  }

  async goToday(): Promise<void> {
    const slug = this.boardSlug();
    if (!slug) return;
    await this.ensureLoaded(slug, getMoscowDateKey());
  }

  async applyStarterPreset(slug: string, dateKey?: string): Promise<void> {
    this.busy.set(true);
    try {
      const dk = dateKey || this.dateKey();
      const res = await this.api.applyStarterPreset(slug, dk);
      this.invalidateBoardCache(slug);
      this.boardSlug.set(slug);
      this.dateKey.set(res.bundle.dateKey);
      this.setBundle(res.bundle);
      if (res.createdCount > 0) {
        this.toast.show(`Добавлено стартовых квестов: ${res.createdCount}`, 'success');
      } else {
        this.toast.show('Стартовый набор уже добавлен на доску', 'info');
      }
    } catch (err) {
      this.toast.show(toErrorMessage(err), 'error');
    } finally {
      this.busy.set(false);
    }
  }

  async toggleRoutineOrHabit(slug: string, templateId: string, dateKey?: string): Promise<void> {
    const activeDate = this.dateKey();
    const targetDate = dateKey || activeDate;
    this.busy.set(true);
    try {
      const toggledBundle = await this.api.toggleDailyRun(slug, templateId, { dateKey: targetDate });
      // Toggling any day changes rolling 7d/30d & weekly streak stats across adjacent dates
      this.invalidateBoardCache(slug);
      this.boardSlug.set(slug);
      if (targetDate === activeDate) {
        this.setBundle(toggledBundle);
      } else {
        this.putCache(this.cacheKey(slug, targetDate), toggledBundle);
        const activeFresh = await this.api.getDayBundle(slug, activeDate, false);
        this.setBundle(activeFresh);
      }
    } catch (err) {
      this.toast.show(toErrorMessage(err), 'error');
    } finally {
      this.busy.set(false);
    }
  }

  async updateStep(
    slug: string,
    runId: string,
    stepId: string,
    input: UpdateQuestStepRunInput,
  ): Promise<void> {
    this.busy.set(true);
    try {
      const next = await this.api.updateStepRun(slug, runId, stepId, input);
      this.invalidateBoardCache(slug);
      this.setBundle(next);
    } catch (err) {
      this.toast.show(toErrorMessage(err), 'error');
    } finally {
      this.busy.set(false);
    }
  }

  async createTemplate(slug: string, input: CreateQuestTemplateInput): Promise<boolean> {
    this.busy.set(true);
    try {
      await this.api.createTemplate(slug, input);
      this.invalidateBoardCache(slug);
      const dk = this.dateKey();
      const fresh = await this.api.getDayBundle(slug, dk, false);
      this.boardSlug.set(slug);
      this.setBundle(fresh);
      this.toast.show('Квест создан', 'success');
      return true;
    } catch (err) {
      this.toast.show(toErrorMessage(err), 'error');
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  async updateTemplate(
    slug: string,
    templateId: string,
    patch: UpdateQuestTemplateInput,
  ): Promise<boolean> {
    this.busy.set(true);
    try {
      await this.api.updateTemplate(slug, templateId, patch);
      this.invalidateBoardCache(slug);
      const fresh = await this.api.getDayBundle(slug, this.dateKey(), false);
      this.boardSlug.set(slug);
      this.setBundle(fresh);
      this.toast.show('Квест обновлён', 'success');
      return true;
    } catch (err) {
      this.toast.show(toErrorMessage(err), 'error');
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  async deleteTemplate(slug: string, templateId: string): Promise<void> {
    this.busy.set(true);
    try {
      await this.api.deleteTemplate(slug, templateId);
      this.invalidateBoardCache(slug);
      const fresh = await this.api.getDayBundle(slug, this.dateKey(), false);
      this.boardSlug.set(slug);
      this.setBundle(fresh);
      this.toast.show('Квест удалён', 'info');
    } catch (err) {
      this.toast.show(toErrorMessage(err), 'error');
    } finally {
      this.busy.set(false);
    }
  }

  async linkToTask(slug: string, input: LinkQuestToTaskInput): Promise<boolean> {
    this.busy.set(true);
    try {
      const next = await this.api.linkToTask(slug, input);
      this.invalidateBoardCache(slug);
      this.setBundle(next);
      this.toast.show(`Связано с ${input.taskKey}`, 'success');
      return true;
    } catch (err) {
      this.toast.show(toErrorMessage(err), 'error');
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  async createAndLinkTask(slug: string, input: CreateTaskFromQuestInput): Promise<boolean> {
    this.busy.set(true);
    try {
      const res = await this.api.createAndLinkTask(slug, input);
      this.invalidateBoardCache(slug);
      this.setBundle(res.bundle);
      if (!res.reachable || !res.task) {
        this.toast.show('Lemon Tasks сейчас недоступен', 'error');
        return false;
      }
      this.toast.show(`Связано с ${res.task.key}`, 'success');
      return true;
    } catch (err) {
      this.toast.show(toErrorMessage(err), 'error');
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  async syncTasks(slug: string, dateKey?: string): Promise<void> {
    this.busy.set(true);
    try {
      const res = await this.api.syncBoardTasks(slug, dateKey || this.dateKey());
      this.invalidateBoardCache(slug);
      this.setBundle(res.bundle);
      if (res.reachable) {
        this.toast.show(`Синхронизировано связей: ${res.updatedLinks}`, 'success');
      } else {
        this.toast.show('Lemon Tasks оффлайн — работаем автономно', 'info');
      }
    } catch (err) {
      this.toast.show(toErrorMessage(err), 'error');
    } finally {
      this.busy.set(false);
    }
  }

  async publishRunToNote(slug: string, runId: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const res = await this.api.publishRunToNote(slug, runId);
      this.invalidateBoardCache(slug);
      this.setBundle(res.bundle);
      this.boardNotesVersion.update((v) => v + 1);
      this.toast.show('Сводка квеста опубликована на доску', 'success');
    } catch (err) {
      this.toast.show(toErrorMessage(err), 'error');
    } finally {
      this.busy.set(false);
    }
  }
}
