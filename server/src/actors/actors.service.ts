import { Injectable, Logger } from '@nestjs/common';
import { ACTORS_SEED, ArenaActorCardDto } from '@lemon/heroes-sdk';
import { BoardActor, TowerElement, normalizeTowerElement } from '@lemon/boards-sdk';

export interface ActorSnapshot {
  actorId: string;
  actorName: string;
  actorAvatar: string | null;
  actorAccent: string | null;
  actorTitle: string | null;
}

interface LiveActor extends Omit<Partial<ArenaActorCardDto>, 'tower'> {
  id?: string;
  tower?: string | null;
}

const CACHE_TTL_MS = 60_000;

function mapActor(raw: LiveActor, fallbackId = 'actor-alexey'): BoardActor {
  const id = String(raw.id || fallbackId);
  return {
    id,
    handle: String(raw.handle || id.replace(/^actor-/, '')),
    name: String(raw.name || 'Аноним'),
    title: String(raw.title || ''),
    avatarIcon: String(raw.avatarIcon || 'alexey'),
    avatarImageUrl: raw.avatarImageUrl ? String(raw.avatarImageUrl) : null,
    accentColor: String(raw.accentColor || 'violet'),
    category: String(raw.category || 'HUMAN'),
    tower: normalizeTowerElement(raw.tower ?? null) as TowerElement | null,
    isLead: Boolean(raw.isLead),
    quote: raw.quote ? String(raw.quote) : null,
  };
}

@Injectable()
export class ActorsService {
  private readonly logger = new Logger(ActorsService.name);
  private readonly baseUrl = (process.env.LEMON_TIMELINES_API_URL || 'http://127.0.0.1:3010/api').replace(/\/+$/, '');
  private readonly heroesBaseUrl = (process.env.LEMON_HEROES_API_URL || 'http://127.0.0.1:3050/api').replace(/\/+$/, '');
  private cache: { at: number; items: BoardActor[] } | null = null;

  /** Canonical Lemon Heroes roster, enriched by live Lemon Universe actors when reachable. */
  async listActors(force = false): Promise<BoardActor[]> {
    if (!force && this.cache && Date.now() - this.cache.at < CACHE_TTL_MS) {
      return this.cache.items;
    }
    const canonical = ACTORS_SEED.map((actor) => mapActor(actor as LiveActor));
    const live = await this.fetchLiveActors();
    const merged = new Map(canonical.map((actor) => [actor.id, actor]));
    for (const actor of live) {
      const existing = merged.get(actor.id);
      merged.set(actor.id, existing ? { ...existing, ...actor } : actor);
    }
    const items = Array.from(merged.values());
    this.cache = { at: Date.now(), items };
    return items;
  }

  async findActor(idOrHandle?: string | null): Promise<BoardActor | null> {
    const key = (idOrHandle || '').trim();
    if (!key) return null;
    const match = (actors: BoardActor[]) =>
      actors.find((actor) => actor.id === key) ||
      actors.find((actor) => actor.handle === key) ||
      actors.find((actor) => actor.name.toLowerCase() === key.toLowerCase()) ||
      null;

    const cached = match(await this.listActors());
    if (cached) return cached;

    // Newly created heroes may not yet be in the 60s cache — refresh once before giving up.
    if (this.cache && Date.now() - this.cache.at > 2_000) {
      return match(await this.listActors(true));
    }
    return null;
  }

  /** Snapshot stored on the note so the board keeps rendering without live actor calls. */
  async resolveActorSnapshot(idOrHandle?: string | null): Promise<ActorSnapshot | null> {
    const actor = await this.findActor(idOrHandle);
    if (!actor) return null;
    return {
      actorId: actor.id,
      actorName: actor.name,
      actorAvatar: actor.avatarImageUrl || actor.avatarIcon || null,
      actorAccent: actor.accentColor,
      actorTitle: actor.title || null,
    };
  }

  async getStatus(): Promise<{ connected: boolean; baseUrl: string; canonical: number; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/actors`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as LiveActor[];
      return { connected: true, baseUrl: this.baseUrl, canonical: Array.isArray(data) ? data.length : 0 };
    } catch (err) {
      return {
        connected: false,
        baseUrl: this.baseUrl,
        canonical: ACTORS_SEED.length,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private async fetchLiveActors(): Promise<BoardActor[]> {
    const merged = new Map<string, BoardActor>();
    // Fetch Universe actors first, then overlay Lemon Heroes (authoritative for new heroes & Media Hub avatars).
    for (const endpoint of [`${this.baseUrl}/actors`, `${this.heroesBaseUrl}/heroes?status=ALL`]) {
      try {
        const res = await fetch(endpoint, { signal: AbortSignal.timeout(2500) });
        if (!res.ok) continue;
        const data = (await res.json()) as LiveActor[];
        if (!Array.isArray(data) || data.length === 0) continue;
        for (const raw of data) {
          if (!raw || !raw.id) continue;
          const mapped = mapActor(raw);
          const existing = merged.get(mapped.id);
          merged.set(
            mapped.id,
            existing
              ? {
                  ...existing,
                  ...mapped,
                  avatarImageUrl: mapped.avatarImageUrl || existing.avatarImageUrl,
                  avatarIcon: mapped.avatarIcon || existing.avatarIcon,
                }
              : mapped,
          );
        }
      } catch (err) {
        this.logger.debug(`Live actors unavailable at ${endpoint}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return Array.from(merged.values());
  }
}
