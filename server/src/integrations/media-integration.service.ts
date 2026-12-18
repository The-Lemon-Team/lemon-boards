import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { MediaLifecycleAxon } from '@lemon/media-hub-neurons';
import { BoardNoteMedia, NoteMediaKind, mediaKindFromMime } from '@lemon/boards-sdk';

export interface UploadedBinaryFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export interface MediaUploadResult extends BoardNoteMedia {
  source: 'MEDIA_HUB' | 'LOCAL_FALLBACK';
}

@Injectable()
export class MediaIntegrationService implements OnModuleDestroy {
  private readonly logger = new Logger(MediaIntegrationService.name);
  public readonly mediaHubUrl: string;
  private readonly mediaAxon: MediaLifecycleAxon;
  private readonly localDir: string;
  private authPromise: Promise<void> | null = null;

  constructor() {
    this.mediaHubUrl = (process.env.LEMON_MEDIA_HUB_URL || 'http://127.0.0.1:3005').replace(/\/+$/, '');
    this.localDir = path.resolve(process.env.LEMON_BOARDS_MEDIA_DIR || 'uploads/media');
    this.mediaAxon = new MediaLifecycleAxon({
      baseUrl: this.mediaHubUrl,
      token: process.env.LEMON_MEDIA_HUB_TOKEN?.trim() || undefined,
      apiKey: process.env.LEMON_MEDIA_HUB_API_KEY?.trim() || undefined,
      folderPath: 'boards',
      autoConnectSse: false,
    });
  }

  onModuleDestroy(): void {
    this.mediaAxon.stop();
  }

  get localMediaDir(): string {
    return this.localDir;
  }

  async getStatus(): Promise<{ connected: boolean; mediaHubUrl: string }> {
    try {
      await this.mediaAxon.apiClient.health();
      return { connected: true, mediaHubUrl: this.mediaHubUrl };
    } catch {
      return { connected: false, mediaHubUrl: this.mediaHubUrl };
    }
  }

  getLocalMediaPath(filename: string): string {
    return path.join(this.localDir, path.basename(filename));
  }

  async uploadAttachment(
    file: UploadedBinaryFile,
    opts?: { folderPath?: string; caption?: string; tags?: string[] },
  ): Promise<MediaUploadResult> {
    const folderPath = opts?.folderPath?.trim() || 'boards';
    const kind = mediaKindFromMime(file.mimetype) as NoteMediaKind;
    const caption = opts?.caption?.trim() || null;

    try {
      await this.ensureAuth();
      const ingested = await this.mediaAxon.addMedia({
        file: file.buffer,
        filename: file.originalname || 'attachment',
        mimeType: file.mimetype || 'application/octet-stream',
        folderPath,
        title: opts?.caption,
        description: opts?.caption,
        tags: opts?.tags || ['lemon-boards'],
        visibility: 'PUBLIC',
        waitForReady: false,
      });
      const assetId = ingested.asset.id;
      const url = `/api/media/${assetId}/file`;
      const rawThumb = ingested.asset.thumbnailUrl ? String(ingested.asset.thumbnailUrl).trim() : '';
      const thumbnailUrl =
        kind === 'IMAGE' || rawThumb
          ? `/api/media/${assetId}/file/thumb`
          : null;
      return {
        id: `media-${assetId}`,
        mediaAssetId: assetId,
        url,
        thumbnailUrl,
        filename: ingested.asset.filename || file.originalname,
        mimeType: ingested.asset.mimeType || file.mimetype,
        sizeBytes: ingested.asset.sizeBytes || file.size,
        kind,
        durationSeconds: null,
        width: null,
        height: null,
        caption,
        source: 'MEDIA_HUB',
      };
    } catch (err) {
      this.logger.warn(
        `Media Hub offline, saving local fallback (${err instanceof Error ? err.message : String(err)})`,
      );
      await fs.mkdir(this.localDir, { recursive: true });
      const ext = path.extname(file.originalname || '') || '.bin';
      const safeName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;
      await fs.writeFile(path.join(this.localDir, safeName), file.buffer);
      const url = `/api/media/local/${safeName}`;
      return {
        id: `local-${safeName}`,
        mediaAssetId: null,
        url,
        thumbnailUrl: kind === 'IMAGE' ? url : null,
        filename: file.originalname || safeName,
        mimeType: file.mimetype || 'application/octet-stream',
        sizeBytes: file.size || file.buffer.byteLength,
        kind,
        durationSeconds: null,
        width: null,
        height: null,
        caption,
        source: 'LOCAL_FALLBACK',
      };
    }
  }

  async writeLocalFile(filename: string, buffer: Buffer): Promise<string> {
    await fs.mkdir(this.localDir, { recursive: true });
    const safeName = path.basename(filename);
    await fs.writeFile(path.join(this.localDir, safeName), buffer);
    return `/api/media/local/${safeName}`;
  }

  /** Media Hub admin login (Basic credentials from env) → bearer token for uploads/proxy. */
  private async ensureAuth(): Promise<void> {
    const username = process.env.LEMON_MEDIA_HUB_USERNAME?.trim();
    const password = process.env.LEMON_MEDIA_HUB_PASSWORD?.trim();
    if (!username || !password) return;
    if (!this.authPromise) {
      this.authPromise = this.mediaAxon.apiClient
        .loginAdmin(username, password)
        .then(() => undefined)
        .catch((err) => {
          this.authPromise = null;
          throw err;
        });
    }
    await this.authPromise;
  }

  async fetchProxyFile(
    assetId: string,
    query: { variant?: string; range?: string },
  ): Promise<{ upstream: globalThis.Response; fellBack: boolean } | null> {
    const cleanId = encodeURIComponent(assetId);
    const qs = query.variant ? `/${encodeURIComponent(query.variant)}` : '';
    const primaryUrl = `${this.mediaHubUrl}/api/media/${cleanId}/file${qs}`;
    const fallbackUrl = query.variant ? `${this.mediaHubUrl}/api/media/${cleanId}/file` : null;

    // Best-effort auth: public Media Hub assets should still stream even if admin login fails.
    try {
      await this.ensureAuth();
    } catch {
      this.authPromise = null;
    }

    const requestUpstream = async (targetUrl: string): Promise<globalThis.Response> => {
      const buildHeaders = (): Record<string, string> => {
        const headers: Record<string, string> = { ...this.mediaAxon.apiClient.getAuthHeaders() };
        if (query.range) headers.Range = query.range;
        return headers;
      };
      let upstream = await fetch(targetUrl, {
        headers: buildHeaders(),
        signal: AbortSignal.timeout(15_000),
      });
      if (upstream.status === 401 && this.hasAdminCredentials()) {
        this.authPromise = null;
        try {
          await this.ensureAuth();
          upstream = await fetch(targetUrl, {
            headers: buildHeaders(),
            signal: AbortSignal.timeout(15_000),
          });
        } catch {
          this.authPromise = null;
        }
      }
      return upstream;
    };

    try {
      let fellBack = false;
      let upstream = await requestUpstream(primaryUrl);
      if (!upstream.ok && fallbackUrl) {
        fellBack = true;
        upstream = await requestUpstream(fallbackUrl);
      }
      if (!upstream.ok) return null;
      return { upstream, fellBack };
    } catch {
      return null;
    }
  }

  private hasAdminCredentials(): boolean {
    return Boolean(
      process.env.LEMON_MEDIA_HUB_USERNAME?.trim() && process.env.LEMON_MEDIA_HUB_PASSWORD?.trim(),
    );
  }

  async listLibraryAssets(folderPath?: string): Promise<{ connected: boolean; items: unknown[] }> {
    try {
      await this.ensureAuth();
      const res = await this.mediaAxon.apiClient.listAssets({ folderPath: folderPath || 'boards', limit: 40 });
      return { connected: true, items: res.items || [] };
    } catch {
      return { connected: false, items: [] };
    }
  }
}
