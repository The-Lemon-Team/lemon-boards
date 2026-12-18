import { Injectable, signal } from '@angular/core';
import { BoardDesktopWidget, BoardNoteView } from '@lemon/boards-sdk';

export type DragSourceType = 'canvas' | 'stack' | 'tray' | 'history';

export type ActiveDragPayload =
  | {
      kind: 'note';
      note: BoardNoteView;
      sourceType: DragSourceType;
      sourceSimpleBoardId?: string | null;
      sourceWidgetId?: string | null;
    }
  | {
      kind: 'widget';
      widget: BoardDesktopWidget;
      sourceView: 'desktop' | 'board';
    };

export type DndDropTarget =
  | { kind: 'trash'; targetWidgetId: string }
  | { kind: 'board'; boardSlug: string; boardTitle: string }
  | { kind: 'subboard'; simpleBoardId: string; title: string };

export interface PendingNoteTransfer {
  note: BoardNoteView;
  targetBoardSlug: string;
  targetBoardTitle: string;
  targetSimpleBoardId: string | null;
  sourceSimpleBoardId: string | null;
}

export interface TrashDropRequest {
  payload: ActiveDragPayload;
  targetWidgetId: string;
}

/**
 * Coordinates workspace-wide drag & drop of notes and widgets onto left-rail boards
 * (move/copy prompt) and the TRASH widget (delete note / hide stack from view).
 */
@Injectable()
export class BoardDragDropService {
  readonly activeDrag = signal<ActiveDragPayload | null>(null);
  readonly hoverTarget = signal<DndDropTarget | null>(null);
  readonly pendingTransfer = signal<PendingNoteTransfer | null>(null);

  private currentBoardSlug = '';
  private currentSimpleBoardId: string | null = null;
  private onTrashDropCb: ((req: TrashDropRequest) => void) | null = null;
  private onRevealLeftRailCb: (() => void) | null = null;
  private revealTimer: ReturnType<typeof setTimeout> | null = null;

  configureContext(opts: {
    boardSlug: string;
    activeSimpleBoardId: string | null;
    onTrashDrop: (req: TrashDropRequest) => void;
    onRevealLeftRail?: () => void;
  }): void {
    this.currentBoardSlug = opts.boardSlug;
    this.currentSimpleBoardId = opts.activeSimpleBoardId;
    this.onTrashDropCb = opts.onTrashDrop;
    this.onRevealLeftRailCb = opts.onRevealLeftRail ?? null;
  }

  startDrag(payload: ActiveDragPayload): void {
    this.activeDrag.set(payload);
    this.hoverTarget.set(null);
  }

  endDrag(): void {
    this.clearRevealTimer();
    this.activeDrag.set(null);
    this.hoverTarget.set(null);
  }

  updateHoverFromPoint(clientX: number, clientY: number): DndDropTarget | null {
    const payload = this.activeDrag();
    if (!payload) return null;

    if (payload.kind === 'note' && typeof document !== 'undefined') {
      const elements = document.elementsFromPoint(clientX, clientY);
      const toggleBtn = elements.find((el) => el.hasAttribute('data-rail-toggle-left'));
      if (toggleBtn && this.onRevealLeftRailCb) {
        if (!this.revealTimer) {
          this.revealTimer = setTimeout(() => {
            this.revealTimer = null;
            this.onRevealLeftRailCb?.();
          }, 220);
        }
      } else {
        this.clearRevealTimer();
      }
    }

    const hit = this.resolveDropAtPoint(clientX, clientY);
    this.hoverTarget.set(hit);
    return hit;
  }

  resolveDropAtPoint(clientX: number, clientY: number): DndDropTarget | null {
    if (typeof document === 'undefined') return null;
    const payload = this.activeDrag();
    if (!payload) return null;

    const elements = document.elementsFromPoint(clientX, clientY);
    for (const el of elements) {
      if (!(el instanceof HTMLElement)) continue;

      const trashEl = el.closest<HTMLElement>('[data-drop-trash-id]');
      if (trashEl) {
        const trashId = trashEl.dataset['dropTrashId'] || '';
        if (payload.kind === 'widget' && payload.widget.id === trashId) {
          return null;
        }
        return { kind: 'trash', targetWidgetId: trashId };
      }

      if (payload.kind !== 'note') continue;

      const subEl = el.closest<HTMLElement>('[data-drop-subboard-id]');
      if (subEl) {
        const simpleBoardId = subEl.dataset['dropSubboardId'] || '';
        if (simpleBoardId && simpleBoardId !== (payload.sourceSimpleBoardId ?? this.currentSimpleBoardId)) {
          return {
            kind: 'subboard',
            simpleBoardId,
            title: subEl.dataset['dropSubboardTitle'] || simpleBoardId,
          };
        }
      }

      const boardEl = el.closest<HTMLElement>('[data-drop-board-slug]');
      if (boardEl) {
        const boardSlug = boardEl.dataset['dropBoardSlug'] || '';
        if (boardSlug && boardSlug !== this.currentBoardSlug) {
          return {
            kind: 'board',
            boardSlug,
            boardTitle: boardEl.dataset['dropBoardTitle'] || boardSlug,
          };
        }
      }
    }
    return null;
  }

  dispatchDrop(target: DndDropTarget, overridePayload?: ActiveDragPayload): boolean {
    const payload = overridePayload ?? this.activeDrag();
    if (!payload) return false;

    if (target.kind === 'trash') {
      this.onTrashDropCb?.({ payload, targetWidgetId: target.targetWidgetId });
      return true;
    }

    if (payload.kind !== 'note') return false;

    if (target.kind === 'board') {
      this.pendingTransfer.set({
        note: payload.note,
        targetBoardSlug: target.boardSlug,
        targetBoardTitle: target.boardTitle,
        targetSimpleBoardId: null,
        sourceSimpleBoardId: payload.sourceSimpleBoardId ?? this.currentSimpleBoardId,
      });
      return true;
    }

    if (target.kind === 'subboard') {
      this.pendingTransfer.set({
        note: payload.note,
        targetBoardSlug: this.currentBoardSlug,
        targetBoardTitle: target.title,
        targetSimpleBoardId: target.simpleBoardId,
        sourceSimpleBoardId: payload.sourceSimpleBoardId ?? this.currentSimpleBoardId,
      });
      return true;
    }

    return false;
  }

  openTransferPrompt(req: PendingNoteTransfer): void {
    this.pendingTransfer.set(req);
  }

  clearTransferPrompt(): void {
    this.pendingTransfer.set(null);
  }

  isHoveredBoard(slug: string): boolean {
    const h = this.hoverTarget();
    return h?.kind === 'board' && h.boardSlug === slug;
  }

  isHoveredSubboard(id: string): boolean {
    const h = this.hoverTarget();
    return h?.kind === 'subboard' && h.simpleBoardId === id;
  }

  isHoveredTrash(widgetId: string): boolean {
    const h = this.hoverTarget();
    return h?.kind === 'trash' && (!h.targetWidgetId || h.targetWidgetId === widgetId);
  }

  /**
   * Shared pointer-drag helper for cards inside stacks, trays, and message history lists.
   * Fires `onDropFallback` only when the drop did NOT land on a DnD board or trash target.
   */
  runGhostPointerDrag(opts: {
    startEvent: PointerEvent;
    note: BoardNoteView;
    sourceType: DragSourceType;
    sourceWidgetId?: string | null;
    sourceSimpleBoardId?: string | null;
    ghostHint?: string;
    ngZone: { run: <T>(fn: () => T) => T; runOutsideAngular: <T>(fn: () => T) => T };
    onDropFallback?: (clientX: number, clientY: number) => void;
    onClick?: () => void;
  }): () => void {
    const pointerId = opts.startEvent.pointerId;
    const startX = opts.startEvent.clientX;
    const startY = opts.startEvent.clientY;
    let dragging = false;
    let ghost: HTMLElement | null = null;

    const createGhost = (cx: number, cy: number) => {
      const el = document.createElement('div');
      el.className = 'dwidget-drag-ghost';
      const title = opts.note.title || opts.note.actorName || 'Заметка';
      const snippet = (opts.note.content || '').slice(0, 72);
      el.innerHTML = `<div class="font-bold text-[11px] truncate"></div><div class="text-[10px] opacity-75 truncate"></div>`;
      (el.children[0] as HTMLElement).textContent = `📤 ${title}`;
      (el.children[1] as HTMLElement).textContent = snippet || opts.ghostHint || 'Перетащите на доску или в корзину';
      el.style.left = `${cx}px`;
      el.style.top = `${cy}px`;
      document.body.appendChild(el);
      return el;
    };

    const cleanup = () => {
      ghost?.remove();
      ghost = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!dragging && Math.hypot(dx, dy) < 6) return;
      if (!dragging) {
        dragging = true;
        ghost = createGhost(moveEvent.clientX, moveEvent.clientY);
        opts.ngZone.run(() =>
          this.startDrag({
            kind: 'note',
            note: opts.note,
            sourceType: opts.sourceType,
            sourceWidgetId: opts.sourceWidgetId ?? null,
            sourceSimpleBoardId: opts.sourceSimpleBoardId ?? null,
          }),
        );
      } else if (ghost) {
        ghost.style.left = `${moveEvent.clientX}px`;
        ghost.style.top = `${moveEvent.clientY}px`;
      }
      opts.ngZone.run(() => this.updateHoverFromPoint(moveEvent.clientX, moveEvent.clientY));
    };

    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      const wasDragging = dragging;
      cleanup();
      if (!wasDragging) {
        opts.ngZone.run(() => opts.onClick?.());
        return;
      }
      opts.ngZone.run(() => {
        const hit = this.resolveDropAtPoint(upEvent.clientX, upEvent.clientY);
        const handled = Boolean(hit && this.dispatchDrop(hit));
        this.endDrag();
        if (!handled) {
          opts.onDropFallback?.(upEvent.clientX, upEvent.clientY);
        }
      });
    };

    const onCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== pointerId) return;
      cleanup();
      opts.ngZone.run(() => this.endDrag());
    };

    opts.ngZone.runOutsideAngular(() => {
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    });

    return cleanup;
  }

  private clearRevealTimer(): void {
    if (this.revealTimer) {
      clearTimeout(this.revealTimer);
      this.revealTimer = null;
    }
  }
}
