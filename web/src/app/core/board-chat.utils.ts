import { BoardActor, BoardNoteView } from '@lemon/boards-sdk';
import { ChatAttachment, ChatComposerActor, ChatMessage } from '@lemon/universe-ui';
import { NOTE_STYLE_META } from './board-style.utils';

/** Maps spatial board notes into the shared Lemon Universe chat model. */
export function boardNoteToChatMessage(note: BoardNoteView): ChatMessage {
  const attachments: ChatAttachment[] = note.media.map((media, index) => ({
    id: media.id || `${note.id}-media-${index}`,
    kind:
      media.kind === 'IMAGE'
        ? 'image'
        : media.kind === 'AUDIO'
          ? 'audio'
          : media.kind === 'VIDEO'
            ? 'video'
            : 'document',
    url: media.url,
    title: media.caption || media.filename,
    thumbnailUrl: media.thumbnailUrl,
  }));
  if (note.linkUrl) {
    attachments.push({
      id: `${note.id}-link`,
      kind: 'link',
      url: note.linkUrl,
      title: note.linkTitle || note.linkUrl,
    });
  }

  return {
    id: note.id,
    author: {
      id: note.actorId,
      name: note.actorName,
      avatar: note.actorAvatar,
      accent: note.actorAccent,
    },
    title: note.style === 'MESSAGE' ? null : NOTE_STYLE_META[note.style].label,
    text: note.content,
    createdAt: note.createdAt,
    tags: note.tags,
    attachments,
    pinned: note.isPinned,
    meta: note.workstationUser || note.actorTitle,
    badge: note.timelinesNoteId ? 'TimeLines' : note.seasonsNoteId ? 'Seasons' : null,
  };
}

/** Maps the canonical actor roster into the shared chat composer options. */
export function boardActorToComposerActor(actor: BoardActor): ChatComposerActor {
  return {
    id: actor.id,
    name: actor.name,
    avatar: actor.avatarIcon,
    avatarUrl: actor.avatarImageUrl,
    accent: actor.accentColor,
    subtitle: actor.title || null,
  };
}
