import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  BoardMemberPermission,
  BoardMemberRole,
  BoardPrivacy,
  BoardView,
  RequestIdentity,
  canManageBoardMembers,
  canPinNotes,
  canPostToBoard,
  canViewBoard,
  isAgentAccessBlocked,
} from '@lemon/boards-sdk';
import { BoardMemberRow, BoardRow, NoteRow, mapBoardRow } from '../common/rows';
import { toAccessContext } from '../common/request-context';
import { DatabaseService } from '../database/database.service';
import { BoardsRepository } from './boards.repository';

export type BoardAccessMode = 'view' | 'post' | 'pin' | 'manage';

export interface BoardContext {
  row: BoardRow;
  members: BoardMemberRow[];
  view: BoardView;
}

export interface NoteContext extends BoardContext {
  note: NoteRow;
}

const AGENT_DENIED =
  'Доступ AI-агентов, MCP и API-токенов к этой доске отключён владельцем (allowAgents = false).';
const DENIED = 'Недостаточно прав для этого действия на доске.';

function toPermission(row: BoardMemberRow): BoardMemberPermission {
  return {
    boardId: row.board_id,
    profileId: row.profile_id,
    role: row.role as BoardMemberRole,
    canPost: Boolean(row.can_post),
    canPin: Boolean(row.can_pin),
  };
}

function toPrivacySubject(row: BoardRow) {
  return {
    id: row.id,
    privacy: row.privacy as BoardPrivacy,
    allowAgents: Boolean(row.allow_agents),
    ownerProfileId: row.owner_profile_id,
  };
}

@Injectable()
export class BoardAccessService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repo: BoardsRepository,
  ) {}

  async requireBoard(
    slugOrId: string,
    identity: RequestIdentity,
    mode: BoardAccessMode = 'view',
    options: { light?: boolean } = {},
  ): Promise<BoardContext> {
    this.db.ensureAvailable();
    const light = Boolean(options.light);
    const row =
      (await this.repo.findBoardBySlug(slugOrId, identity.profileId, light)) ??
      (await this.repo.findBoardById(slugOrId, identity.profileId, light));
    if (!row) throw new NotFoundException(`Доска '${slugOrId}' не найдена`);
    const members = await this.repo.loadMembers(row.id);
    this.assertAccess(row, members, identity, mode);
    return { row, members, view: mapBoardRow(row, members) };
  }

  async requireNote(
    noteId: string,
    identity: RequestIdentity,
    mode: BoardAccessMode = 'post',
    options: { includeDeleted?: boolean; light?: boolean } = {},
  ): Promise<NoteContext> {
    this.db.ensureAvailable();
    const note = await this.repo.findNoteById(noteId, { includeDeleted: options.includeDeleted });
    if (!note) throw new NotFoundException(`Заметка '${noteId}' не найдена`);
    const row = await this.repo.findBoardById(note.board_id, identity.profileId, Boolean(options.light));
    if (!row) throw new NotFoundException('Доска заметки не найдена');
    const members = await this.repo.loadMembers(row.id);
    this.assertAccess(row, members, identity, mode);
    return { row, members, view: mapBoardRow(row, members), note };
  }

  canView(row: BoardRow, members: BoardMemberRow[], identity: RequestIdentity): boolean {
    return canViewBoard(
      toPrivacySubject(row),
      identity.profileId,
      members.map(toPermission),
      toAccessContext(identity),
    );
  }

  assertAccess(row: BoardRow, members: BoardMemberRow[], identity: RequestIdentity, mode: BoardAccessMode): void {
    const board = toPrivacySubject(row);
    const permissions = members.map(toPermission);
    const ctx = toAccessContext(identity);

    const allowed =
      mode === 'view'
        ? canViewBoard(board, identity.profileId, permissions, ctx)
        : mode === 'post'
          ? canPostToBoard(board, identity.profileId, permissions, ctx)
          : mode === 'pin'
            ? canPinNotes(board, identity.profileId, permissions, ctx)
            : canManageBoardMembers(board, identity.profileId, permissions, ctx);

    if (allowed) return;
    if (isAgentAccessBlocked(board, ctx)) throw new ForbiddenException(AGENT_DENIED);
    throw new ForbiddenException(DENIED);
  }
}
