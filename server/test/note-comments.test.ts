import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { RequestIdentity } from '@lemon/boards-sdk';
import { DatabaseService } from '../src/database/database.service';
import { BoardsRepository } from '../src/boards/boards.repository';
import { BoardAccessService } from '../src/boards/board-access.service';
import { ActorsService } from '../src/actors/actors.service';
import { SeasonsIntegrationService } from '../src/integrations/seasons-integration.service';
import { TimelinesIntegrationService } from '../src/integrations/timelines-integration.service';
import { TimelinesImportService } from '../src/integrations/timelines-import.service';
import { NotesService } from '../src/boards/notes.service';
import { NotesLikesService } from '../src/boards/notes-likes.service';
import { NotesCommentsService } from '../src/boards/notes-comments.service';
import { BoardsService } from '../src/boards/boards.service';
import { BoardsMcpExecutor } from '../src/mcp/boards-mcp.executor';

const OWNER: RequestIdentity = {
  profileId: 'comments-test-owner',
  profileName: 'Comments Owner',
  profileType: 'HUMAN',
  workstationUser: 'ПК-1',
  isMcp: false,
  isTokenAuth: false,
  isAdmin: false,
};

const STRANGER: RequestIdentity = {
  ...OWNER,
  profileId: 'comments-test-stranger',
  profileName: 'Comments Stranger',
};

const MCP_AGENT: RequestIdentity = {
  profileId: 'a7e49c10-9100-4b22-a811-9000a6e17001',
  profileName: 'Antigravity Agent',
  profileType: 'AGENT',
  workstationUser: null,
  isMcp: true,
  isTokenAuth: true,
  isAdmin: false,
};

const PUBLIC_SLUG = 'test-comments-public';
const SECOND_SLUG = 'test-comments-second';
const PRIVATE_SLUG = 'test-comments-private';
const NO_AGENTS_SLUG = 'test-comments-no-agents';

let db: DatabaseService;
let repo: BoardsRepository;
let access: BoardAccessService;
let notes: NotesService;
let comments: NotesCommentsService;
let boards: BoardsService;
let mcp: BoardsMcpExecutor;
let seasons: SeasonsIntegrationService;
const createdBoardIds: string[] = [];

before(async () => {
  process.env.DATABASE_URL =
    process.env.BOARDS_TEST_DATABASE_URL ||
    process.env.DATABASE_URL ||
    'postgresql://lemon:lemon_dev_password@192.168.1.100:5446/lemon_boards_db';
  delete process.env.LEMON_SEASONS_INTEGRATION_ENABLED;

  db = new DatabaseService();
  await db.onModuleInit();
  assert.equal(db.isAvailable, true);

  await db.query('DELETE FROM boards WHERE slug = ANY($1)', [
    [PUBLIC_SLUG, SECOND_SLUG, PRIVATE_SLUG, NO_AGENTS_SLUG],
  ]);

  repo = new BoardsRepository(db);
  access = new BoardAccessService(db, repo);
  const actors = new ActorsService();
  seasons = new SeasonsIntegrationService();
  const timelines = new TimelinesIntegrationService();
  const timelinesImport = new TimelinesImportService(repo, timelines);
  notes = new NotesService(db, repo, access, actors, seasons, timelines);
  const likes = new NotesLikesService(repo, access, actors, seasons);
  comments = new NotesCommentsService(repo, access, actors);
  boards = new BoardsService(db, repo, access, seasons, timelines, timelinesImport, notes);
  mcp = new BoardsMcpExecutor(boards, notes, actors, likes, comments);
});

after(async () => {
  if (createdBoardIds.length > 0 && db.isAvailable) {
    await db.query('DELETE FROM boards WHERE id = ANY($1)', [createdBoardIds]);
  }
  await db.query('DELETE FROM boards WHERE slug = ANY($1)', [
    [PUBLIC_SLUG, SECOND_SLUG, PRIVATE_SLUG, NO_AGENTS_SLUG],
  ]);
  await db.onModuleDestroy();
});

test('seasons integration is disabled by default with zero-latency status', async () => {
  assert.equal(seasons.enabled, false);
  const status = await seasons.getStatus('boards-test');
  assert.equal(status.connected, false);
  assert.equal(status.enabled, false);
  assert.equal(status.disabled, true);
  assert.equal(status.deprecated, true);
});

test('comments lifecycle: create with emotion, 1-level reply flatten, edit, react toggle, delete', async () => {
  const pubBoard = await boards.createBoard(
    { title: 'Comments Public', slug: PUBLIC_SLUG, privacy: 'PUBLIC', allowAgents: true },
    OWNER,
  );
  createdBoardIds.push(pubBoard.id);
  assert.equal(pubBoard.seasonsEnabled, false);

  const note = await notes.createNote(PUBLIC_SLUG, { content: 'Заметка для обсуждения', actorId: 'actor-alexey' }, OWNER);
  assert.equal(note.commentsCount, 0);
  assert.deepEqual(note.commentsPreview, []);

  // Create root comment with emotion
  const added1 = await comments.addComment(
    note.id,
    { actorId: 'actor-ginny', content: 'Отличная идея!', emotionEmoji: ' 🔥 ' },
    OWNER,
  );
  assert.equal(added1.comment.emotionEmoji, '🔥');
  assert.equal(added1.note.commentsCount, 1);
  assert.equal(added1.note.commentsPreview.length, 1);
  assert.equal(added1.note.commentsPreview[0].emotionEmoji, '🔥');
  assert.deepEqual(added1.emotionsSummary, [{ emoji: '🔥', count: 1 }]);

  // Add reply to root comment
  const reply1 = await comments.addComment(
    note.id,
    {
      actorId: 'actor-starleader',
      content: 'Согласен, берём в спринт',
      emotionEmoji: '💡',
      parentCommentId: added1.comment.id,
    },
    OWNER,
  );
  assert.equal(reply1.comment.parentCommentId, added1.comment.id);
  assert.equal(reply1.note.commentsCount, 2);

  // Add reply to reply -> must flatten to root comment
  const reply2 = await comments.addComment(
    note.id,
    {
      actorId: 'actor-alexey',
      content: 'Делаем прямо сейчас',
      emotionEmoji: '🔥',
      parentCommentId: reply1.comment.id,
    },
    OWNER,
  );
  assert.equal(reply2.comment.parentCommentId, added1.comment.id);
  assert.equal(reply2.note.commentsCount, 3);
  assert.equal(reply2.note.commentsPreview.length, 2);
  assert.deepEqual(reply2.emotionsSummary, [
    { emoji: '🔥', count: 2 },
    { emoji: '💡', count: 1 },
  ]);

  // Edit comment text + emotion + character
  const edited = await comments.updateComment(
    note.id,
    added1.comment.id,
    { content: 'Очень крутая идея!', emotionEmoji: '🎉', actorId: 'actor-alisa' },
    OWNER,
  );
  assert.equal(edited.comment.content, 'Очень крутая идея!');
  assert.equal(edited.comment.emotionEmoji, '🎉');
  assert.equal(edited.comment.actorId, 'actor-alisa');

  // Toggle comment reaction add -> remove
  const reactAdd = await comments.toggleReaction(
    note.id,
    added1.comment.id,
    { actorId: 'actor-ginny', reactionEmoji: '👍' },
    OWNER,
  );
  assert.equal(reactAdd.reacted, true);
  assert.equal(reactAdd.comment.reactionsCount, 1);
  assert.equal(reactAdd.comment.reactionsSummary[0].emoji, '👍');

  const reactRemove = await comments.toggleReaction(
    note.id,
    added1.comment.id,
    { actorId: 'actor-ginny', reactionEmoji: '👍' },
    OWNER,
  );
  assert.equal(reactRemove.reacted, false);
  assert.equal(reactRemove.comment.reactionsCount, 0);

  // Multiple repeatable reactions from any characters (mode: 'add')
  const r1 = await comments.toggleReaction(
    note.id,
    added1.comment.id,
    { actorId: 'actor-ginny', reactionEmoji: '🔥', mode: 'add' },
    OWNER,
  );
  const r2 = await comments.toggleReaction(
    note.id,
    added1.comment.id,
    { actorId: 'actor-ginny', reactionEmoji: '🔥', mode: 'add' },
    OWNER,
  );
  const r3 = await comments.toggleReaction(
    note.id,
    added1.comment.id,
    { actorId: 'actor-starleader', reactionEmoji: '🔥', mode: 'add' },
    OWNER,
  );
  const r4 = await comments.toggleReaction(
    note.id,
    added1.comment.id,
    { actorId: 'actor-alexey', reactionEmoji: '❤️', mode: 'add' },
    OWNER,
  );
  assert.equal(r4.comment.reactionsCount, 4);
  const fireSummary = r4.comment.reactionsSummary.find((x) => x.emoji === '🔥');
  assert.equal(fireSummary?.count, 3);
  assert.equal(fireSummary?.actors.length, 2);

  const reactionList = await comments.listReactions(note.id, added1.comment.id, OWNER);
  assert.equal(reactionList.reactionsCount, 4);
  assert.equal(reactionList.byActor.length, 3);

  const removed = await comments.removeReaction(note.id, added1.comment.id, r2.reactionId!, OWNER);
  assert.equal(removed.deleted, true);
  assert.equal(removed.comment.reactionsCount, 3);
  assert.equal(r1.reacted && r3.reacted, true);

  // MCP tools work end-to-end
  const mcpList = (await mcp.executeTool('boards_list_note_comments', { noteId: note.id }, MCP_AGENT)) as {
    commentsCount: number;
  };
  assert.equal(mcpList.commentsCount, 3);

  const syncRes = (await mcp.executeTool('boards_sync_seasons', { slug: PUBLIC_SLUG }, OWNER)) as {
    disabled?: boolean;
    deprecated?: boolean;
  };
  assert.equal(syncRes.disabled, true);
  assert.equal(syncRes.deprecated, true);

  // Delete root comment -> cascades soft-delete to direct replies
  const del = await comments.deleteComment(note.id, added1.comment.id, OWNER);
  assert.equal(del.deleted, true);
  assert.equal(del.note.commentsCount, 0);
  assert.deepEqual(del.note.commentsPreview, []);
});

test('comments move with note across boards and respect PRIVATE / allowAgents guardrails', async () => {
  const srcBoard = await boards.createBoard(
    { title: 'Comments Second', slug: SECOND_SLUG, privacy: 'PUBLIC', allowAgents: true },
    OWNER,
  );
  createdBoardIds.push(srcBoard.id);

  const note = await notes.createNote(PUBLIC_SLUG, { content: 'Переносимая заметка', actorId: 'actor-alexey' }, OWNER);
  await comments.addComment(note.id, { actorId: 'actor-ginny', content: 'Коммент должен переехать', emotionEmoji: '😊' }, OWNER);

  await notes.transferNote(note.id, { mode: 'move', targetBoardSlug: SECOND_SLUG }, OWNER);
  const afterMove = await comments.listComments(note.id, OWNER);
  assert.equal(afterMove.commentsCount, 1);
  assert.equal(afterMove.comments[0].boardId, srcBoard.id);

  const privBoard = await boards.createBoard(
    { title: 'Private Comments', slug: PRIVATE_SLUG, privacy: 'PRIVATE', allowAgents: true },
    OWNER,
  );
  createdBoardIds.push(privBoard.id);
  const privNote = await notes.createNote(PRIVATE_SLUG, { content: 'Секрет', actorId: 'actor-alexey' }, OWNER);

  await assert.rejects(() => comments.listComments(privNote.id, STRANGER));
  await assert.rejects(() => comments.addComment(privNote.id, { actorId: 'actor-ginny', content: 'Нет доступа' }, STRANGER));

  const noAgentsBoard = await boards.createBoard(
    { title: 'No Agents Comments', slug: NO_AGENTS_SLUG, privacy: 'PUBLIC', allowAgents: false },
    OWNER,
  );
  createdBoardIds.push(noAgentsBoard.id);
  const lockedNote = await notes.createNote(NO_AGENTS_SLUG, { content: 'Без агентов', actorId: 'actor-alexey' }, OWNER);

  await assert.rejects(() => mcp.executeTool('boards_list_note_comments', { noteId: lockedNote.id }, MCP_AGENT));
  await assert.rejects(() =>
    mcp.executeTool('boards_add_note_comment', { noteId: lockedNote.id, actorId: 'actor-ginny', content: 'Blocked' }, MCP_AGENT),
  );
});
