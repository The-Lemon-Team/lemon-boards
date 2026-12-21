import { Injectable } from '@nestjs/common';
import { CANONICAL_PREDICTOR_TOPICS, CanonicalPredictorTopicSeed } from '@lemon/boards-sdk';

/**
 * Best-effort HTTP adapter to `lemon-predictor` (:3080/api).
 * Read-only: NEVER writes quest metadata into Predictor's database or API.
 */
@Injectable()
export class QuestsPredictorBridgeService {
  private readonly apiBase = (
    process.env.LEMON_PREDICTOR_API_URL || 'http://127.0.0.1:3080/api'
  ).replace(/\/+$/, '');
  readonly webBase = (
    process.env.LEMON_PREDICTOR_WEB_URL || 'http://127.0.0.1:4280'
  ).replace(/\/+$/, '');
  private readonly timeoutMs = 2500;

  buildTopicUrl(topicId: string): string {
    return `${this.webBase}/?topic=${encodeURIComponent(topicId)}`;
  }

  async fetchTopicsWithFallback(): Promise<{
    reachable: boolean;
    topics: CanonicalPredictorTopicSeed[];
  }> {
    try {
      const res = await fetch(`${this.apiBase}/topics`, {
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!res.ok) return { reachable: false, topics: [...CANONICAL_PREDICTOR_TOPICS] };
      const data = (await res.json()) as { topics?: Array<any> };
      if (!Array.isArray(data?.topics) || data.topics.length === 0) {
        return { reachable: false, topics: [...CANONICAL_PREDICTOR_TOPICS] };
      }
      const mapped: CanonicalPredictorTopicSeed[] = data.topics.map((t) => ({
        topicId: String(t.topicId),
        title: String(t.title || t.shortTitle || t.topicId),
        shortTitle: String(t.shortTitle || t.title || t.topicId),
        emoji: String(t.emoji || '📊'),
        scheduleLabelUtc: String(t.scheduleLabelUtc || ''),
        drivePromptUrl: String(t.drivePromptUrl || ''),
      }));
      return { reachable: true, topics: mapped };
    } catch {
      return { reachable: false, topics: [...CANONICAL_PREDICTOR_TOPICS] };
    }
  }

  async fetchDayReportedTopicIds(dateKey: string): Promise<{
    reachable: boolean;
    reportedTopicIds: Set<string>;
  }> {
    try {
      const res = await fetch(
        `${this.apiBase}/feed?date=${encodeURIComponent(dateKey)}`,
        { signal: AbortSignal.timeout(this.timeoutMs) },
      );
      if (!res.ok) return { reachable: false, reportedTopicIds: new Set() };
      const data = (await res.json()) as { items?: Array<any> } | Array<any>;
      const items = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
      const set = new Set<string>();
      for (const item of items) {
        const tid = item?.topicId || item?.topic_id;
        if (typeof tid === 'string' && tid.trim()) set.add(tid.trim());
      }
      return { reachable: true, reportedTopicIds: set };
    } catch {
      return { reachable: false, reportedTopicIds: new Set() };
    }
  }
}
