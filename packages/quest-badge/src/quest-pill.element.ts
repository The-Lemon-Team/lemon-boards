export interface QuestPillMatch {
  boardId: string;
  boardSlug: string;
  boardTitle: string;
  templateId: string;
  questTitle: string;
  questKind: 'ROUTINE' | 'CHECKLIST' | 'HABIT_TREND';
  runId: string;
  dateKey: string;
  stepId: string | null;
  stepTitle: string | null;
  status: 'OPEN' | 'IN_PROGRESS' | 'DELEGATED' | 'NEEDS_REVIEW' | 'DONE' | 'SKIPPED';
  executionMode: 'MANUAL' | 'ASSISTED' | 'DELEGATED';
  progress: {
    total: number;
    completed: number;
    needsReview: number;
    delegated: number;
    percent: number;
  };
  openUrlPath: string;
}

export interface FetchQuestMatchesOptions {
  enabled: boolean;
  system: string;
  entityId: string;
  dateKey?: string;
  apiBase: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/** Pure fetch helper used by <lemon-internal-quest-pill> and unit tests. */
export async function fetchInternalQuestMatches(
  opts: FetchQuestMatchesOptions,
): Promise<QuestPillMatch[]> {
  if (!opts.enabled || !opts.system || !opts.entityId || !opts.apiBase) {
    return [];
  }
  const fetchFn = opts.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : null);
  if (!fetchFn) return [];

  const cleanBase = opts.apiBase.replace(/\/+$/, '');
  const params = new URLSearchParams({
    system: opts.system,
    entityId: opts.entityId,
  });
  if (opts.dateKey) params.set('date', opts.dateKey);

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer =
      controller && opts.timeoutMs !== 0
        ? setTimeout(() => controller.abort(), opts.timeoutMs ?? 2500)
        : null;
    try {
      const res = await fetchFn(`${cleanBase}/quests/internal/by-entity?${params.toString()}`, {
        signal: controller?.signal,
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { matches?: QuestPillMatch[] };
      return Array.isArray(data?.matches) ? data.matches : [];
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    return [];
  }
}

export const LEMON_QUEST_PILL_TAG = 'lemon-internal-quest-pill';

const STYLES = `
  :host {
    display: inline-block;
    font-family: Inter, system-ui, -apple-system, sans-serif;
  }
  :host([hidden]) {
    display: none;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    border-radius: 9999px;
    border: 1px dashed rgba(124, 58, 237, 0.38);
    background: rgba(237, 233, 254, 0.72);
    color: #4c1d95;
    padding: 3px 9px;
    font-size: 11px;
    font-weight: 600;
    line-height: 1.3;
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    max-width: 100%;
  }
  @media (prefers-color-scheme: dark) {
    .pill {
      border-color: rgba(196, 181, 253, 0.4);
      background: rgba(76, 29, 149, 0.28);
      color: #ede9fe;
    }
  }
  .pill--done {
    border-color: rgba(16, 185, 129, 0.45);
    background: rgba(220, 252, 231, 0.78);
    color: #065f46;
  }
  .lock {
    font-size: 10px;
    opacity: 0.75;
  }
  .link {
    color: inherit;
    text-decoration: none;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 240px;
  }
  .link:hover {
    text-decoration: underline;
  }
  .count {
    font-family: ui-monospace, SFMono-Regular, monospace;
    font-size: 10px;
    opacity: 0.8;
  }
  .btn {
    border: 1px solid rgba(16, 185, 129, 0.45);
    background: rgba(16, 185, 129, 0.16);
    color: inherit;
    border-radius: 9999px;
    padding: 1px 7px;
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;
    line-height: 1.4;
  }
  .btn:hover {
    background: rgba(16, 185, 129, 0.28);
  }
  .btn:disabled {
    opacity: 0.55;
    cursor: default;
  }
`;

export function createLemonInternalQuestPillClass(): typeof HTMLElement {
  return class LemonInternalQuestPillElement extends HTMLElement {
    static get observedAttributes(): string[] {
      return [
        'enabled',
        'system',
        'entity-id',
        'date-key',
        'api-base',
        'boards-web-base',
        'allow-quick-confirm',
      ];
    }

    private root: ShadowRoot;
    private match: QuestPillMatch | null = null;
    private confirming = false;
    private fetchSeq = 0;

    constructor() {
      super();
      this.root = this.attachShadow({ mode: 'open' });
      this.hidden = true;
    }

    connectedCallback(): void {
      void this.refresh();
    }

    attributeChangedCallback(): void {
      if (this.isConnected) {
        void this.refresh();
      }
    }

    private get isEnabled(): boolean {
      return this.getAttribute('enabled') === 'true';
    }

    private get apiBase(): string {
      return (this.getAttribute('api-base') || 'http://127.0.0.1:3060/api').replace(/\/+$/, '');
    }

    private get boardsWebBase(): string {
      return (this.getAttribute('boards-web-base') || 'http://127.0.0.1:4260').replace(/\/+$/, '');
    }

    async refresh(): Promise<void> {
      const seq = ++this.fetchSeq;
      if (!this.isEnabled) {
        this.match = null;
        this.render();
        return;
      }
      const system = this.getAttribute('system') || '';
      const entityId = this.getAttribute('entity-id') || '';
      const dateKey = this.getAttribute('date-key') || undefined;
      const matches = await fetchInternalQuestMatches({
        enabled: true,
        system,
        entityId,
        dateKey,
        apiBase: this.apiBase,
      });
      if (seq !== this.fetchSeq) return;
      this.match = matches[0] ?? null;
      this.render();
    }

    private async handleConfirm(ev: Event): Promise<void> {
      ev.preventDefault();
      ev.stopPropagation();
      if (!this.match || !this.match.stepId || this.confirming) return;
      this.confirming = true;
      this.render();
      try {
        const res = await fetch(
          `${this.apiBase}/quests/internal/runs/${encodeURIComponent(this.match.runId)}/steps/${encodeURIComponent(this.match.stepId)}/confirm`,
          { method: 'POST' },
        );
        if (res.ok) {
          this.match = (await res.json()) as QuestPillMatch;
        }
      } catch {
        // silent fail for internal overlay
      } finally {
        this.confirming = false;
        this.render();
      }
    }

    private render(): void {
      if (!this.isEnabled || !this.match) {
        this.hidden = true;
        this.root.innerHTML = '';
        return;
      }
      const m = this.match;
      const isDone = m.status === 'DONE';
      const allowConfirm = this.getAttribute('allow-quick-confirm') !== 'false';
      const href = `${this.boardsWebBase}${m.openUrlPath}`;

      this.hidden = false;
      this.root.innerHTML = '';
      const style = document.createElement('style');
      style.textContent = STYLES;
      this.root.appendChild(style);

      const pill = document.createElement('div');
      pill.className = `pill${isDone ? ' pill--done' : ''}`;
      pill.addEventListener('click', (e) => e.stopPropagation());

      const lock = document.createElement('span');
      lock.className = 'lock';
      lock.title = 'Внутренняя привязка Lemon Quest (скрыта в публичной версии)';
      lock.textContent = '🔒';
      pill.appendChild(lock);

      const link = document.createElement('a');
      link.className = 'link';
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = `🍋 ${m.questTitle}`;
      link.addEventListener('click', (e) => e.stopPropagation());
      pill.appendChild(link);

      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = `${m.progress.completed}/${m.progress.total}`;
      pill.appendChild(count);

      if (m.stepId && allowConfirm && !isDone) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn';
        btn.disabled = this.confirming;
        btn.textContent = this.confirming ? '…' : m.status === 'NEEDS_REVIEW' ? '✓ Принять' : '✓ Готово';
        btn.addEventListener('click', (e) => void this.handleConfirm(e));
        pill.appendChild(btn);
      } else if (isDone) {
        const done = document.createElement('span');
        done.className = 'count';
        done.textContent = '✓';
        pill.appendChild(done);
      }

      this.root.appendChild(pill);
    }
  };
}

/** Idempotently registers `<lemon-internal-quest-pill>` in the browser CustomElementRegistry. */
export function registerLemonQuestPill(): void {
  if (typeof window === 'undefined' || typeof customElements === 'undefined') return;
  if (!customElements.get(LEMON_QUEST_PILL_TAG)) {
    customElements.define(LEMON_QUEST_PILL_TAG, createLemonInternalQuestPillClass());
  }
}
