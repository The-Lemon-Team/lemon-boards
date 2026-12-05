import { BadRequestException, Injectable } from '@nestjs/common';
import {
  BoardNoteFilters,
  BoardStyleConfig,
  CreateBoardInput,
  CreateNoteInput,
  NoteStyle,
  RequestIdentity,
  UpdateNoteInput,
  normalizeWorkstationUser,
} from '@lemon/boards-sdk';
import { ActorsService } from '../actors/actors.service';
import { BoardsService } from '../boards/boards.service';
import { NotesService } from '../boards/notes.service';

export const BOARDS_MCP_TOOLS = [
  {
    name: 'boards_list_boards',
    description: 'List Lemon Boards visible to the MCP caller (privacy and allowAgents aware).',
    inputSchema: {
      type: 'object',
      properties: { includeArchived: { type: 'boolean' } },
    },
  },
  {
    name: 'boards_get_board',
    description: 'Get a board by slug with members, counters and Seasons binding.',
    inputSchema: { type: 'object', properties: { slug: { type: 'string' } }, required: ['slug'] },
  },
  {
    name: 'boards_create_board',
    description:
      'Create a bounded board. Supports style preset, privacy and allowAgents. MCP agents cannot create agent-blocked boards.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        slug: { type: 'string' },
        description: { type: 'string' },
        privacy: { type: 'string', enum: ['PUBLIC', 'PRIVATE'] },
        allowAgents: { type: 'boolean' },
        stylePreset: { type: 'string' },
        width: { type: 'number' },
        height: { type: 'number' },
        defaultActorId: { type: 'string' },
      },
      required: ['title'],
    },
  },
  {
    name: 'boards_update_board',
    description:
      'Update board title, description, style preset, privacy, allowAgents, Seasons feed or TimeLines mirror.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        privacy: { type: 'string', enum: ['PUBLIC', 'PRIVATE'] },
        allowAgents: { type: 'boolean' },
        stylePreset: { type: 'string' },
        seasonsFeedSlug: { type: 'string' },
        seasonsEnabled: { type: 'boolean' },
        timelinesEnabled: { type: 'boolean' },
        timelinesBoardSlug: { type: 'string' },
        isArchived: { type: 'boolean' },
      },
      required: ['slug'],
    },
  },
  {
    name: 'boards_manage_members',
    description: 'Add or remove a board member (private contour). Requires manage rights.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        action: { type: 'string', enum: ['add', 'remove'] },
        profileId: { type: 'string' },
        profileName: { type: 'string' },
        profileType: { type: 'string', enum: ['HUMAN', 'AGENT', 'GM'] },
        role: { type: 'string', enum: ['OWNER', 'EDITOR', 'MEMBER', 'AGENT', 'VIEWER'] },
      },
      required: ['slug', 'action', 'profileId'],
    },
  },
  {
    name: 'boards_list_notes',
    description: 'List notes with tag, actor, style, pinned and text filters.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        tag: { type: 'string' },
        actorId: { type: 'string' },
        style: { type: 'string' },
        pinned: { type: 'boolean' },
        search: { type: 'string' },
        workstationUser: { type: 'string' },
      },
      required: ['slug'],
    },
  },
  {
    name: 'boards_post_note',
    description:
      'Create a note at an (x, y) anchor. Supports characters, ПК-1/ПК-2/ПК-3 attribution, media, todo lists and pinning.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        content: { type: 'string' },
        style: { type: 'string' },
        accentColor: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        actorId: { type: 'string' },
        workstationUser: { type: 'string' },
        statusEmoji: { type: 'string' },
        linkTitle: { type: 'string' },
        linkUrl: { type: 'string' },
        isPinned: { type: 'boolean' },
        media: { type: 'array', items: { type: 'object' } },
        todoItems: { type: 'array', items: { type: 'object' } },
      },
      required: ['slug', 'x', 'y'],
    },
  },
  {
    name: 'boards_patch_note',
    description: 'Patch note content, tags, media, todo list or pin flag.',
    inputSchema: {
      type: 'object',
      properties: {
        noteId: { type: 'string' },
        content: { type: 'string' },
        style: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        isPinned: { type: 'boolean' },
        media: { type: 'array', items: { type: 'object' } },
        todoItems: { type: 'array', items: { type: 'object' } },
      },
      required: ['noteId'],
    },
  },
  {
    name: 'boards_move_note',
    description: 'Move a note inside the bounded canvas (server clamps coordinates).',
    inputSchema: {
      type: 'object',
      properties: {
        noteId: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        bringToFront: { type: 'boolean' },
      },
      required: ['noteId', 'x', 'y'],
    },
  },
  {
    name: 'boards_pin_note',
    description: 'Pin or unpin a note on the board.',
    inputSchema: {
      type: 'object',
      properties: { noteId: { type: 'string' }, pinned: { type: 'boolean' } },
      required: ['noteId'],
    },
  },
  {
    name: 'boards_toggle_todo',
    description: 'Toggle a todo item in a note and return recomputed progress.',
    inputSchema: {
      type: 'object',
      properties: {
        noteId: { type: 'string' },
        todoId: { type: 'string' },
        completed: { type: 'boolean' },
      },
      required: ['noteId', 'todoId'],
    },
  },
  {
    name: 'boards_delete_note',
    description: 'Delete a note and its Lemon Seasons projection.',
    inputSchema: { type: 'object', properties: { noteId: { type: 'string' } }, required: ['noteId'] },
  },
  {
    name: 'boards_sync_seasons',
    description: 'Project every board note into the bound Lemon Seasons feed.',
    inputSchema: { type: 'object', properties: { slug: { type: 'string' } }, required: ['slug'] },
  },
  {
    name: 'boards_list_actors',
    description: 'List canonical Lemon Heroes characters usable as note authors.',
    inputSchema: { type: 'object', properties: {} },
  },
];

@Injectable()
export class BoardsMcpExecutor {
  constructor(
    private readonly boards: BoardsService,
    private readonly notes: NotesService,
    private readonly actors: ActorsService,
  ) {}

  async handleJsonRpc(body: { id?: unknown; method: string; params?: Record<string, any> }, identity: RequestIdentity) {
    const id = body?.id ?? null;
    try {
      switch (body?.method) {
        case 'initialize':
          return {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: '2024-11-05',
              capabilities: { tools: {} },
              serverInfo: { name: 'lemon-boards-mcp', version: '0.1.0' },
            },
          };
        case 'tools/list':
          return { jsonrpc: '2.0', id, result: { tools: BOARDS_MCP_TOOLS } };
        case 'ping':
          return { jsonrpc: '2.0', id, result: {} };
        case 'tools/call': {
          const name = String(body.params?.name || '');
          const args = (body.params?.arguments ?? {}) as Record<string, unknown>;
          const data = await this.executeTool(name, args, identity);
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
              structuredContent: data,
            },
          };
        }
        default:
          return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${body?.method}` } };
      }
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
      };
    }
  }

  async executeTool(name: string, args: Record<string, unknown>, identity: RequestIdentity): Promise<unknown> {
    switch (name) {
      case 'boards_list_boards':
        return this.boards.listBoards(identity, Boolean(args.includeArchived));
      case 'boards_get_board':
        return this.boards.getBoard(String(args.slug), identity);
      case 'boards_create_board': {
        if (args.allowAgents === false) {
          throw new BadRequestException(
            'MCP-агент не может создать доску с allowAgents = false: у него не останется доступа.',
          );
        }
        const input: CreateBoardInput = {
          title: String(args.title),
          slug: args.slug ? String(args.slug) : undefined,
          description: args.description ? String(args.description) : undefined,
          privacy: args.privacy as CreateBoardInput['privacy'],
          allowAgents: args.allowAgents !== false,
          width: Number(args.width) || undefined,
          height: Number(args.height) || undefined,
          defaultActorId: args.defaultActorId ? String(args.defaultActorId) : undefined,
          style: args.stylePreset
            ? ({ preset: String(args.stylePreset) } as Partial<BoardStyleConfig>)
            : undefined,
        };
        return this.boards.createBoard(input, identity);
      }
      case 'boards_update_board': {
        const patch: Record<string, unknown> = {};
        if (args.title !== undefined) patch.title = String(args.title);
        if (args.description !== undefined) patch.description = String(args.description);
        if (args.privacy !== undefined) patch.privacy = args.privacy;
        if (args.allowAgents !== undefined) patch.allowAgents = Boolean(args.allowAgents);
        if (args.seasonsFeedSlug !== undefined) patch.seasonsFeedSlug = String(args.seasonsFeedSlug);
        if (args.seasonsEnabled !== undefined) patch.seasonsEnabled = Boolean(args.seasonsEnabled);
        if (args.timelinesEnabled !== undefined) patch.timelinesEnabled = Boolean(args.timelinesEnabled);
        if (args.timelinesBoardSlug !== undefined) patch.timelinesBoardSlug = String(args.timelinesBoardSlug);
        if (args.isArchived !== undefined) patch.isArchived = Boolean(args.isArchived);
        if (args.stylePreset) patch.style = { preset: String(args.stylePreset) };
        return this.boards.updateBoard(String(args.slug), patch, identity);
      }
      case 'boards_manage_members': {
        const slug = String(args.slug);
        if (args.action === 'remove') {
          return this.boards.removeMember(slug, String(args.profileId), identity);
        }
        return this.boards.addMember(
          slug,
          {
            profileId: String(args.profileId),
            profileName: args.profileName ? String(args.profileName) : undefined,
            profileType: args.profileType as 'HUMAN' | 'AGENT' | 'GM' | undefined,
            role: args.role as never,
          },
          identity,
        );
      }
      case 'boards_list_notes': {
        const filters: BoardNoteFilters = {
          tag: args.tag ? String(args.tag) : undefined,
          actorId: args.actorId ? String(args.actorId) : undefined,
          style: args.style ? (String(args.style) as NoteStyle) : undefined,
          pinnedOnly: Boolean(args.pinned),
          search: args.search ? String(args.search) : undefined,
          workstationUser: normalizeWorkstationUser(args.workstationUser as string) ?? undefined,
        };
        return this.notes.listNotes(String(args.slug), filters, identity);
      }
      case 'boards_post_note': {
        const input: CreateNoteInput = {
          x: Number(args.x),
          y: Number(args.y),
          content: args.content ? String(args.content) : '',
          style: args.style as NoteStyle | undefined,
          accentColor: args.accentColor as CreateNoteInput['accentColor'],
          tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
          actorId: args.actorId ? String(args.actorId) : undefined,
          workstationUser: normalizeWorkstationUser(args.workstationUser as string) ?? undefined,
          statusEmoji: args.statusEmoji ? String(args.statusEmoji) : undefined,
          linkTitle: args.linkTitle ? String(args.linkTitle) : undefined,
          linkUrl: args.linkUrl ? String(args.linkUrl) : undefined,
          isPinned: Boolean(args.isPinned),
          media: Array.isArray(args.media) ? (args.media as never) : undefined,
          todoItems: Array.isArray(args.todoItems) ? (args.todoItems as never) : undefined,
        };
        return this.notes.createNote(String(args.slug), input, identity);
      }
      case 'boards_patch_note': {
        const patch: UpdateNoteInput = {
          content: args.content !== undefined ? String(args.content) : undefined,
          style: args.style as NoteStyle | undefined,
          tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
          isPinned: args.isPinned === undefined ? undefined : Boolean(args.isPinned),
          media: Array.isArray(args.media) ? (args.media as never) : undefined,
          todoItems: Array.isArray(args.todoItems) ? (args.todoItems as never) : undefined,
        };
        return this.notes.updateNote(String(args.noteId), patch, identity);
      }
      case 'boards_move_note':
        return this.notes.moveNote(
          String(args.noteId),
          { x: Number(args.x), y: Number(args.y), bringToFront: Boolean(args.bringToFront) },
          identity,
        );
      case 'boards_pin_note':
        return this.notes.setPinned(
          String(args.noteId),
          args.pinned === undefined ? undefined : Boolean(args.pinned),
          identity,
        );
      case 'boards_toggle_todo':
        return this.notes.toggleTodo(
          String(args.noteId),
          String(args.todoId),
          args.completed === undefined ? undefined : Boolean(args.completed),
          identity,
        );
      case 'boards_delete_note':
        return this.notes.deleteNote(String(args.noteId), identity);
      case 'boards_sync_seasons':
        return this.boards.syncBoardToSeasons(String(args.slug), identity);
      case 'boards_list_actors':
        return this.actors.listActors();
      default:
        throw new BadRequestException(`Unknown MCP tool: ${name}`);
    }
  }
}
