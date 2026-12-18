import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { BoardAttachmentItem, NoteMediaKind, UpdateBoardAttachmentInput } from '@lemon/boards-sdk';

export type BoardFilesFilterKind = 'ALL' | NoteMediaKind;

export interface BoardAttachmentUploadEvent {
  files: File[];
  category: string | null;
}

const KIND_FILTERS: ReadonlyArray<{ id: BoardFilesFilterKind; label: string; icon: string }> = [
  { id: 'ALL', label: 'Все', icon: '📎' },
  { id: 'DOCUMENT', label: 'Файлы', icon: '📄' },
  { id: 'IMAGE', label: 'Фото', icon: '🖼️' },
  { id: 'AUDIO', label: 'Аудио', icon: '🎧' },
  { id: 'VIDEO', label: 'Видео', icon: '🎬' },
];

/**
 * Universal board attachments widget supporting images, audio, video, and arbitrary study/work files
 * across all board view modes (Diary, Vertical Feed, Horizontal Timeline, Simple Board, and Desktop).
 */
@Component({
  selector: 'app-board-files-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-files-widget.component.html',
})
export class BoardFilesWidgetComponent {
  readonly attachments = input<BoardAttachmentItem[]>([]);
  readonly canEdit = input(false);
  readonly busy = input(false);
  readonly layout = input<'drawer' | 'embedded'>('drawer');

  readonly uploadFiles = output<BoardAttachmentUploadEvent>();
  readonly updateAttachment = output<{ id: string; patch: UpdateBoardAttachmentInput }>();
  readonly removeAttachment = output<string>();
  readonly close = output<void>();

  readonly kindFilter = signal<BoardFilesFilterKind>('ALL');
  readonly search = signal('');
  readonly categoryDraft = signal('');
  readonly dragOver = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly draftTitle = signal('');
  readonly expandedVideoId = signal<string | null>(null);
  readonly thumbFailedIds = signal<Record<string, boolean>>({});
  readonly filters = KIND_FILTERS;

  readonly filteredItems = computed(() => {
    const kind = this.kindFilter();
    const q = this.search().trim().toLowerCase();
    const items = [...this.attachments()].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
    return items.filter((item) => {
      if (kind !== 'ALL' && item.kind !== kind) return false;
      if (!q) return true;
      const hay = `${item.title ?? ''} ${item.filename} ${item.category ?? ''} ${item.description ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  });

  readonly pinnedCount = computed(() => this.attachments().filter((i) => i.pinned).length);

  onFileInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.emitUpload(files);
  }

  onDragOver(event: DragEvent): void {
    if (!this.canEdit()) return;
    if (event.dataTransfer?.types?.includes('Files')) {
      event.preventDefault();
      event.stopPropagation();
      this.dragOver.set(true);
    }
  }

  onDragLeave(): void {
    this.dragOver.set(false);
  }

  onDropFiles(event: DragEvent): void {
    if (!this.canEdit()) return;
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (!files.length) return;
    event.preventDefault();
    event.stopPropagation();
    this.dragOver.set(false);
    this.emitUpload(files);
  }

  private emitUpload(files: File[]): void {
    if (!files.length || !this.canEdit()) return;
    const cat = this.categoryDraft().trim() || null;
    this.uploadFiles.emit({ files, category: cat });
  }

  startRename(item: BoardAttachmentItem): void {
    this.editingId.set(item.id);
    this.draftTitle.set(item.title || item.filename);
  }

  saveRename(item: BoardAttachmentItem): void {
    const next = this.draftTitle().trim();
    this.editingId.set(null);
    if (!next || next === (item.title || item.filename)) return;
    this.updateAttachment.emit({ id: item.id, patch: { title: next } });
  }

  togglePin(item: BoardAttachmentItem): void {
    this.updateAttachment.emit({ id: item.id, patch: { pinned: !item.pinned } });
  }

  toggleVideo(item: BoardAttachmentItem): void {
    this.expandedVideoId.update((curr) => (curr === item.id ? null : item.id));
  }

  onThumbError(item: BoardAttachmentItem): void {
    if (item.thumbnailUrl && !this.thumbFailedIds()[item.id]) {
      this.thumbFailedIds.update((map) => ({ ...map, [item.id]: true }));
    }
  }

  thumbUrl(item: BoardAttachmentItem): string {
    return item.thumbnailUrl && !this.thumbFailedIds()[item.id] ? item.thumbnailUrl : item.url;
  }

  extLabel(filename: string): string {
    const parts = filename.split('.');
    const ext = parts.length > 1 ? parts[parts.length - 1] : '';
    return (ext || 'FILE').toUpperCase().slice(0, 5);
  }

  kindIcon(kind: NoteMediaKind): string {
    return kind === 'IMAGE' ? '🖼️' : kind === 'AUDIO' ? '🎧' : kind === 'VIDEO' ? '🎬' : '📄';
  }

  formatSize(bytes: number | null): string {
    if (bytes === null || !Number.isFinite(bytes)) return '';
    if (bytes < 1024) return `${bytes} Б`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  }
}
