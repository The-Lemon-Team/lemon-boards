import { CreateNoteMediaInput, NoteStyle } from '@lemon/boards-sdk';
import { BoardsApiService } from './boards-api.service';

/** Extracts pasted image files (e.g. screenshots via Ctrl+V) from a ClipboardEvent. */
export function extractImageFilesFromClipboard(event: ClipboardEvent): File[] {
  const dt = event.clipboardData;
  if (!dt) return [];
  const files: File[] = [];

  if (dt.items && dt.items.length) {
    for (let i = 0; i < dt.items.length; i += 1) {
      const item = dt.items[i];
      if (item.kind !== 'file' || !item.type.startsWith('image/')) continue;
      const raw = item.getAsFile();
      if (!raw) continue;
      const ext = (raw.type.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '') || 'png';
      const named =
        raw.name && raw.name !== 'image.png'
          ? raw
          : new File([raw], `screenshot-${Date.now()}.${ext}`, { type: raw.type || 'image/png' });
      files.push(named);
    }
  } else if (dt.files && dt.files.length) {
    for (let i = 0; i < dt.files.length; i += 1) {
      const f = dt.files[i];
      if (f.type.startsWith('image/')) files.push(f);
    }
  }

  return files;
}

export async function uploadMediaBatch(
  api: BoardsApiService,
  files: readonly File[],
  caption?: string,
): Promise<CreateNoteMediaInput[]> {
  const uploaded: CreateNoteMediaInput[] = [];
  for (const file of files.slice(0, 4)) {
    const item = await api.uploadMedia(file, caption);
    uploaded.push(item);
  }
  return uploaded;
}

export function inferStyleFromMedia(
  currentStyle: NoteStyle,
  media: readonly Pick<CreateNoteMediaInput, 'kind'>[],
): NoteStyle {
  if (!media.length) return currentStyle;
  if (currentStyle !== 'MESSAGE' && currentStyle !== 'STICKY' && currentStyle !== 'CLUSTER') {
    return currentStyle;
  }
  const first = media[0]?.kind;
  if (first === 'AUDIO') return 'AUDIO';
  if (first === 'VIDEO') return 'VIDEO';
  if (first === 'IMAGE') return 'PHOTO';
  return currentStyle;
}
