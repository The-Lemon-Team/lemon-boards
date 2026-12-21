import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  BoardActor,
  BoardCommentReactionsSummaryView,
  BoardCrossRefView,
  BoardFolderView,
  BoardLikesAnalyticsView,
  BoardListFilters,
  BoardMemberInput,
  BoardMemberView,
  BoardNoteCommentsResponse,
  BoardNoteCommentView,
  BoardNoteFilters,
  BoardNoteLikeEventView,
  BoardNoteLikesSummaryView,
  BoardNoteMedia,
  BoardNoteSort,
  BoardNoteView,
  BoardView,
  CreateBoardAttachmentInput,
  CreateBoardFolderInput,
  CreateBoardFromTimelinesInput,
  CreateBoardInput,
  CreateNoteCommentInput,
  CreateNoteInput,
  CreateNoteLikeInput,
  GlobalTopLikedNoteView,
  MoveNoteInput,
  NoteLikeCadence,
  TimelinesSyncReport,
  ToggleCommentReactionInput,
  TransferNoteInput,
  TransferNoteResult,
  UpdateBoardAttachmentInput,
  UpdateBoardFolderInput,
  UpdateBoardInput,
  UpdateNoteCommentInput,
  UpdateNoteInput,
} from '@lemon/boards-sdk';

export interface UploadedMedia extends BoardNoteMedia {
  source: 'MEDIA_HUB' | 'LOCAL_FALLBACK';
}

export interface BoardNotePage {
  notes: BoardNoteView[];
  total: number;
  hasMore: boolean;
  etag?: string | null;
  notModified?: boolean;
}

export interface BoardSeasonsStatus {
  connected: boolean;
  enabled?: boolean;
  disabled?: boolean;
  deprecated?: boolean;
  baseUrl: string;
  webUrl?: string;
  streamSlug: string;
  feedSlug?: string;
  lastSyncedAt?: string | null;
  boardSlug?: string;
  error?: string;
}

export interface BoardTimelinesStatus {
  connected: boolean;
  enabled?: boolean;
  baseUrl: string;
  webUrl?: string;
  boardId: string | null;
  boardSlug: string | null;
  url: string | null;
  error?: string;
}

export interface BoardIntegrations {
  mode: 'NONE' | 'SEASONS' | 'TIMELINES' | 'TIMELINES_SEASONS';
  seasons: BoardSeasonsStatus;
  timelines: BoardTimelinesStatus;
}

export interface BoardSummary {
  total: number;
  pinned: number;
  withMedia: number;
  todo: { total: number; completed: number; pending: number; percent: number };
}

export function toErrorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    const payload = err.error as { message?: unknown; error?: unknown } | null;
    if (typeof payload?.message === 'string') return payload.message;
    if (Array.isArray(payload?.message)) return payload.message.map(String).join('; ');
    if (typeof payload?.error === 'string') return payload.error;
    if (err.status === 0) return 'API недоступен. Проверьте, что lemon-boards-api запущен на :3060.';
    return `Ошибка API ${err.status}`;
  }
  return err instanceof Error ? err.message : String(err);
}

@Injectable({ providedIn: 'root' })
export class BoardsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api';

  listBoards(includeArchivedOrFilters: boolean | BoardListFilters = false): Promise<BoardView[]> {
    const opts: BoardListFilters =
      typeof includeArchivedOrFilters === 'boolean'
        ? { includeArchived: includeArchivedOrFilters }
        : includeArchivedOrFilters;
    let params = new HttpParams().set('includeArchived', String(Boolean(opts.includeArchived)));
    if (opts.favoriteOnly) params = params.set('favorite', 'true');
    if (opts.folderId !== undefined) {
      params = params.set('folderId', opts.folderId === null ? '__none__' : opts.folderId);
    }
    return this.request<BoardView[]>('GET', '/boards', undefined, params);
  }

  favoriteBoard(slug: string, favorite?: boolean): Promise<BoardView> {
    return this.request<BoardView>('PATCH', `/boards/${encodeURIComponent(slug)}/favorite`, { favorite });
  }

  setBoardFolder(slug: string, folderId: string | null): Promise<BoardView> {
    return this.request<BoardView>('PATCH', `/boards/${encodeURIComponent(slug)}/folder`, { folderId });
  }

  setBoardFolders(slug: string, folderIds: string[]): Promise<BoardView> {
    return this.request<BoardView>('PATCH', `/boards/${encodeURIComponent(slug)}/folder`, { folderIds });
  }

  listFolders(): Promise<BoardFolderView[]> {
    return this.request<BoardFolderView[]>('GET', '/board-folders');
  }

  createFolder(input: CreateBoardFolderInput): Promise<BoardFolderView> {
    return this.request<BoardFolderView>('POST', '/board-folders', input);
  }

  updateFolder(id: string, patch: UpdateBoardFolderInput): Promise<BoardFolderView> {
    return this.request<BoardFolderView>('PATCH', `/board-folders/${encodeURIComponent(id)}`, patch);
  }

  deleteFolder(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>('DELETE', `/board-folders/${encodeURIComponent(id)}`);
  }

  getBoard(slug: string): Promise<BoardView> {
    return this.request<BoardView>('GET', `/boards/${encodeURIComponent(slug)}`);
  }

  createBoard(input: CreateBoardInput): Promise<BoardView> {
    return this.request<BoardView>('POST', '/boards', input);
  }

  /** Creates a read-only `TIMELINE` board from a pasted TimeLine link and backfills it. */
  createBoardFromTimelines(
    input: CreateBoardFromTimelinesInput,
  ): Promise<{ board: BoardView; report: TimelinesSyncReport }> {
    return this.request('POST', '/boards/from-timelines', input);
  }

  syncTimelines(slug: string, full = false): Promise<{ board: BoardView; report: TimelinesSyncReport }> {
    const query = full ? '?full=true' : '';
    return this.request('POST', `/boards/${encodeURIComponent(slug)}/timelines/sync${query}`, {});
  }

  updateBoard(slug: string, patch: UpdateBoardInput): Promise<BoardView> {
    return this.request<BoardView>('PATCH', `/boards/${encodeURIComponent(slug)}`, patch);
  }

  archiveBoard(slug: string): Promise<BoardView> {
    return this.request<BoardView>('DELETE', `/boards/${encodeURIComponent(slug)}`);
  }

  addMember(slug: string, member: BoardMemberInput): Promise<BoardMemberView> {
    return this.request<BoardMemberView>('POST', `/boards/${encodeURIComponent(slug)}/members`, member);
  }

  removeMember(slug: string, profileId: string): Promise<{ removed: boolean }> {
    return this.request<{ removed: boolean }>(
      'DELETE',
      `/boards/${encodeURIComponent(slug)}/members/${encodeURIComponent(profileId)}`,
    );
  }

  addBoardAttachment(slug: string, input: CreateBoardAttachmentInput): Promise<BoardView> {
    return this.request<BoardView>('POST', `/boards/${encodeURIComponent(slug)}/attachments`, input);
  }

  updateBoardAttachment(
    slug: string,
    attachmentId: string,
    patch: UpdateBoardAttachmentInput,
  ): Promise<BoardView> {
    return this.request<BoardView>(
      'PATCH',
      `/boards/${encodeURIComponent(slug)}/attachments/${encodeURIComponent(attachmentId)}`,
      patch,
    );
  }

  removeBoardAttachment(slug: string, attachmentId: string): Promise<BoardView> {
    return this.request<BoardView>(
      'DELETE',
      `/boards/${encodeURIComponent(slug)}/attachments/${encodeURIComponent(attachmentId)}`,
    );
  }

  listNotes(slug: string, filters: BoardNoteFilters = {}): Promise<BoardNoteView[]> {
    const params = this.buildNoteParams(filters);
    return this.request<BoardNoteView[]>('GET', `/boards/${encodeURIComponent(slug)}/notes`, undefined, params);
  }

  async listNotesPage(
    slug: string,
    filters: BoardNoteFilters = {},
    opts?: { ifNoneMatch?: string | null },
  ): Promise<BoardNotePage> {
    const params = this.buildNoteParams(filters);
    const url = `${this.base}/boards/${encodeURIComponent(slug)}/notes`;
    const headers = opts?.ifNoneMatch ? new HttpHeaders({ 'If-None-Match': opts.ifNoneMatch }) : undefined;
    try {
      const response = await firstValueFrom(
        this.http.get<BoardNoteView[]>(url, { params, headers, observe: 'response' }),
      );
      const notes = response.body ?? [];
      const rawTotal = response.headers.get('X-Total-Count');
      const total = rawTotal !== null && Number.isFinite(Number(rawTotal)) ? Number(rawTotal) : notes.length;
      const rawHasMore = response.headers.get('X-Has-More');
      const hasMore = rawHasMore !== null ? rawHasMore === 'true' : notes.length < total;
      const etag = response.headers.get('ETag');
      return { notes, total, hasMore, etag, notModified: false };
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 304) {
        return {
          notes: [],
          total: -1,
          hasMore: false,
          etag: err.headers?.get('ETag') ?? opts?.ifNoneMatch ?? null,
          notModified: true,
        };
      }
      throw new Error(toErrorMessage(err));
    }
  }

  private buildNoteParams(filters: BoardNoteFilters): HttpParams {
    let params = new HttpParams();
    if (filters.tag) params = params.set('tag', filters.tag);
    if (filters.actorId) params = params.set('actorId', filters.actorId);
    if (filters.style) params = params.set('style', filters.style);
    if (filters.pinnedOnly) params = params.set('pinned', 'true');
    if (filters.favoriteOnly) params = params.set('favorite', 'true');
    if (filters.dateKey) params = params.set('dateKey', filters.dateKey);
    if (filters.fromDate) params = params.set('fromDate', filters.fromDate);
    if (filters.toDate) params = params.set('toDate', filters.toDate);
    if (filters.search) params = params.set('search', filters.search);
    if (filters.workstationUser) params = params.set('workstationUser', filters.workstationUser);
    if (filters.simpleBoardId) params = params.set('simpleBoardId', filters.simpleBoardId);
    if (filters.minLikes && filters.minLikes > 0) params = params.set('minLikes', String(filters.minLikes));
    if (filters.likeCadence) params = params.set('likeCadence', filters.likeCadence);
    if (filters.likedByActorId) params = params.set('likedByActorId', filters.likedByActorId);
    if (filters.likedFromDate) params = params.set('likedFromDate', filters.likedFromDate);
    if (filters.likedToDate) params = params.set('likedToDate', filters.likedToDate);
    if (filters.reactionEmoji) params = params.set('reactionEmoji', filters.reactionEmoji);
    if (filters.includeHidden) params = params.set('includeHidden', 'true');
    if (filters.limit && filters.limit > 0) params = params.set('limit', String(filters.limit));
    if (filters.offset && filters.offset > 0) params = params.set('offset', String(filters.offset));
    if (filters.sort) params = params.set('sort', filters.sort);
    return params;
  }

  createNote(slug: string, input: CreateNoteInput): Promise<BoardNoteView> {
    return this.request<BoardNoteView>('POST', `/boards/${encodeURIComponent(slug)}/notes`, input);
  }

  updateNote(noteId: string, patch: UpdateNoteInput): Promise<BoardNoteView> {
    return this.request<BoardNoteView>('PATCH', `/notes/${encodeURIComponent(noteId)}`, patch);
  }

  moveNote(noteId: string, input: MoveNoteInput): Promise<{ id: string; x: number; y: number; zIndex: number; updatedAt: string }> {
    return this.request('PATCH', `/notes/${encodeURIComponent(noteId)}/position`, input);
  }

  transferNote(noteId: string, input: TransferNoteInput): Promise<TransferNoteResult> {
    return this.request<TransferNoteResult>('POST', `/notes/${encodeURIComponent(noteId)}/transfer`, input);
  }

  pinNote(noteId: string, pinned?: boolean): Promise<BoardNoteView> {
    return this.request<BoardNoteView>('PATCH', `/notes/${encodeURIComponent(noteId)}/pin`, { pinned });
  }

  favoriteNote(noteId: string, favorite?: boolean): Promise<BoardNoteView> {
    return this.request<BoardNoteView>('PATCH', `/notes/${encodeURIComponent(noteId)}/favorite`, { favorite });
  }

  addNoteLike(
    noteId: string,
    input: CreateNoteLikeInput,
  ): Promise<{ like: BoardNoteLikeEventView; note: BoardNoteView; summary: BoardNoteLikesSummaryView }> {
    return this.request('POST', `/notes/${encodeURIComponent(noteId)}/likes`, input);
  }

  getNoteLikes(noteId: string): Promise<BoardNoteLikesSummaryView> {
    return this.request<BoardNoteLikesSummaryView>('GET', `/notes/${encodeURIComponent(noteId)}/likes`);
  }

  removeNoteLike(
    noteId: string,
    likeId: string,
  ): Promise<{ deleted: boolean; likeId: string; note: BoardNoteView; summary: BoardNoteLikesSummaryView }> {
    return this.request('DELETE', `/notes/${encodeURIComponent(noteId)}/likes/${encodeURIComponent(likeId)}`);
  }

  getTopLikedNotes(query: {
    minLikes?: number;
    cadence?: NoteLikeCadence;
    actorId?: string;
    fromDate?: string;
    toDate?: string;
    reactionEmoji?: string;
    search?: string;
    sort?: BoardNoteSort;
    limit?: number;
  } = {}): Promise<GlobalTopLikedNoteView[]> {
    let params = new HttpParams();
    if (query.minLikes) params = params.set('minLikes', String(query.minLikes));
    if (query.cadence && query.cadence !== 'none') params = params.set('cadence', query.cadence);
    if (query.actorId) params = params.set('actorId', query.actorId);
    if (query.fromDate) params = params.set('fromDate', query.fromDate);
    if (query.toDate) params = params.set('toDate', query.toDate);
    if (query.reactionEmoji) params = params.set('reactionEmoji', query.reactionEmoji);
    if (query.search) params = params.set('search', query.search);
    if (query.sort) params = params.set('sort', query.sort);
    if (query.limit) params = params.set('limit', String(query.limit));
    return this.request<GlobalTopLikedNoteView[]>('GET', '/notes/top-liked', undefined, params);
  }

  getBoardLikesAnalytics(
    slug: string,
    query: {
      simpleBoardId?: string;
      actorId?: string;
      fromDate?: string;
      toDate?: string;
      cadence?: NoteLikeCadence;
      reactionEmoji?: string;
      sort?: BoardNoteSort;
      limit?: number;
    } = {},
  ): Promise<BoardLikesAnalyticsView> {
    let params = new HttpParams();
    if (query.simpleBoardId) params = params.set('simpleBoardId', query.simpleBoardId);
    if (query.actorId) params = params.set('actorId', query.actorId);
    if (query.fromDate) params = params.set('fromDate', query.fromDate);
    if (query.toDate) params = params.set('toDate', query.toDate);
    if (query.cadence && query.cadence !== 'none') params = params.set('cadence', query.cadence);
    if (query.reactionEmoji) params = params.set('reactionEmoji', query.reactionEmoji);
    if (query.sort) params = params.set('sort', query.sort);
    if (query.limit) params = params.set('limit', String(query.limit));
    return this.request<BoardLikesAnalyticsView>(
      'GET',
      `/boards/${encodeURIComponent(slug)}/likes/analytics`,
      undefined,
      params,
    );
  }

  createCrossLink(input: {
    sourceNoteId: string;
    targetNoteId: string;
    relationType?: string;
    relationLabel?: string;
  }): Promise<BoardCrossRefView> {
    return this.request<BoardCrossRefView>('POST', '/boards/cross-links', input);
  }

  deleteCrossLink(id: string): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>('DELETE', `/boards/cross-links/${encodeURIComponent(id)}`);
  }

  listNoteComments(noteId: string): Promise<BoardNoteCommentsResponse> {
    return this.request<BoardNoteCommentsResponse>('GET', `/notes/${encodeURIComponent(noteId)}/comments`);
  }

  addNoteComment(
    noteId: string,
    input: CreateNoteCommentInput,
  ): Promise<{ comment: BoardNoteCommentView; note: BoardNoteView; emotionsSummary: Array<{ emoji: string; count: number }> }> {
    return this.request('POST', `/notes/${encodeURIComponent(noteId)}/comments`, input);
  }

  updateNoteComment(
    noteId: string,
    commentId: string,
    input: UpdateNoteCommentInput,
  ): Promise<{ comment: BoardNoteCommentView; note: BoardNoteView; emotionsSummary: Array<{ emoji: string; count: number }> }> {
    return this.request(
      'PATCH',
      `/notes/${encodeURIComponent(noteId)}/comments/${encodeURIComponent(commentId)}`,
      input,
    );
  }

  deleteNoteComment(
    noteId: string,
    commentId: string,
  ): Promise<{ deleted: boolean; commentId: string; note: BoardNoteView; emotionsSummary: Array<{ emoji: string; count: number }> }> {
    return this.request(
      'DELETE',
      `/notes/${encodeURIComponent(noteId)}/comments/${encodeURIComponent(commentId)}`,
    );
  }

  toggleCommentReaction(
    noteId: string,
    commentId: string,
    input: ToggleCommentReactionInput,
  ): Promise<{
    reacted: boolean;
    reactionId: string | null;
    summary: BoardCommentReactionsSummaryView;
    comment: BoardNoteCommentView;
    note: BoardNoteView;
  }> {
    return this.request(
      'POST',
      `/notes/${encodeURIComponent(noteId)}/comments/${encodeURIComponent(commentId)}/reactions`,
      input,
    );
  }

  listCommentReactions(noteId: string, commentId: string): Promise<BoardCommentReactionsSummaryView> {
    return this.request(
      'GET',
      `/notes/${encodeURIComponent(noteId)}/comments/${encodeURIComponent(commentId)}/reactions`,
    );
  }

  removeCommentReaction(
    noteId: string,
    commentId: string,
    reactionId: string,
  ): Promise<{
    deleted: boolean;
    reactionId: string;
    summary: BoardCommentReactionsSummaryView;
    comment: BoardNoteCommentView;
    note: BoardNoteView;
  }> {
    return this.request(
      'DELETE',
      `/notes/${encodeURIComponent(noteId)}/comments/${encodeURIComponent(commentId)}/reactions/${encodeURIComponent(reactionId)}`,
    );
  }

  toggleTodo(noteId: string, todoId: string, completed?: boolean): Promise<BoardNoteView> {
    return this.request<BoardNoteView>(
      'PATCH',
      `/notes/${encodeURIComponent(noteId)}/todo/${encodeURIComponent(todoId)}`,
      { completed },
    );
  }

  deleteNote(
    noteId: string,
  ): Promise<{ deleted: boolean; hidden?: boolean; seasonsDeleted: boolean; timelinesDeleted: boolean }> {
    return this.request(
      'DELETE',
      `/notes/${encodeURIComponent(noteId)}`,
    );
  }

  restoreDeletedNote(noteId: string): Promise<BoardNoteView> {
    return this.request<BoardNoteView>('POST', `/notes/${encodeURIComponent(noteId)}/restore`, {});
  }

  /** Hide or restore a mirrored TimeLine entry (it is never deleted locally). */
  setNoteHidden(noteId: string, hidden: boolean): Promise<BoardNoteView> {
    return this.request<BoardNoteView>('PATCH', `/notes/${encodeURIComponent(noteId)}/hidden`, { hidden });
  }

  getSummary(slug: string): Promise<BoardSummary> {
    return this.request<BoardSummary>('GET', `/boards/${encodeURIComponent(slug)}/summary`);
  }

  getSeasonsStatus(slug: string): Promise<BoardSeasonsStatus> {
    return this.request<BoardSeasonsStatus>('GET', `/boards/${encodeURIComponent(slug)}/seasons`);
  }

  getIntegrations(slug: string): Promise<BoardIntegrations> {
    return this.request<BoardIntegrations>('GET', `/boards/${encodeURIComponent(slug)}/integrations`);
  }

  syncSeasons(
    slug: string,
  ): Promise<{ synced: number; failed: number; feedSlug: string; mode?: string; disabled?: boolean }> {
    return this.request('POST', `/boards/${encodeURIComponent(slug)}/seasons/sync`, {});
  }

  listActors(): Promise<BoardActor[]> {
    return this.request<BoardActor[]>('GET', '/actors');
  }

  async uploadMedia(file: File, caption?: string): Promise<UploadedMedia> {
    const form = new FormData();
    form.append('file', file);
    form.append('folderPath', 'boards');
    if (caption?.trim()) form.append('caption', caption.trim());
    return this.request<UploadedMedia>('POST', '/media/upload', form);
  }

  mediaLibrary(): Promise<{ connected: boolean; items: unknown[] }> {
    return this.request('GET', '/media/library');
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
    params?: HttpParams,
  ): Promise<T> {
    const url = `${this.base}${path}`;
    const options = params ? { params } : {};
    try {
      const response =
        method === 'GET'
          ? this.http.get<T>(url, options)
          : method === 'DELETE'
            ? this.http.delete<T>(url, options)
            : method === 'POST'
              ? this.http.post<T>(url, body ?? {}, options)
              : this.http.patch<T>(url, body ?? {}, options);
      return await firstValueFrom(response);
    } catch (err) {
      throw new Error(toErrorMessage(err));
    }
  }
}
