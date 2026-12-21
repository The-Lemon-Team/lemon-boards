import { Injectable, signal } from '@angular/core';
import { BoardDesktopWidget, BoardNoteView } from '@lemon/boards-sdk';
import { perfCount, perfMeasure } from './board-perf-monitor.service';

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

function isSameDropTarget(a: DndDropTarget | null, b: DndDropTarget | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === 'trash' && b.kind === 'trash') return a.targetWidgetId === b.targetWidgetId;
  if (a.kind === 'board' && b.kind === 'board') return a.boardSlug === b.boardSlug;
  if (a.kind === 'subboard' && b.kind === 'subboard') return a.simpleBoardId === b.simpleBoardId;
  return false;
}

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

interface CachedRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface CachedDropEntry {
  rect: CachedRect;
  target: DndDropTarget;
}

interface CachedStackEntry {
  rect: CachedRect;
  stackId: string;
}

function pointInRect(x: number, y: number, r: CachedRect): boolean {
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

function toCachedRect(el: HTMLElement): CachedRect | null {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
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
  private cacheRefreshTimer: ReturnType<typeof setTimeout> | null = null;
  private cachedDropTargets: CachedDropEntry[] = [];
  private cachedStackTargets: CachedStackEntry[] = [];
  private cachedRailToggleRect: CachedRect | null = null;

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
    this.refreshDropRectCache(payload);
  }

  endDrag(): void {
    this.clearRevealTimer();
    if (this.cacheRefreshTimer) {
      clearTimeout(this.cacheRefreshTimer);
      this.cacheRefreshTimer = null;
    }
    this.cachedDropTargets = [];
    this.cachedStackTargets = [];
    this.cachedRailToggleRect = null;
    this.activeDrag.set(null);
    this.hoverTarget.set(null);
  }

  /**
   * Snapshots bounding rects of all active drop zones ONCE per drag gesture (or after rail reveal),
   * replacing expensive per-frame `document.elementsFromPoint()` calls with O(K) arithmetic checks.
   */
  refreshDropRectCache(payloadOverride?: ActiveDragPayload | null): void {
    if (typeof document === 'undefined') return;
    const payload = payloadOverride ?? this.activeDrag();
    if (!payload) return;

    const drops: CachedDropEntry[] = [];
    const stacks: CachedStackEntry[] = [];
    const sourceSubId =
      payload.kind === 'note' ? (payload.sourceSimpleBoardId ?? this.currentSimpleBoardId) : null;

    for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-drop-trash-id]'))) {
      const trashId = el.dataset['dropTrashId'] || '';
      if (payload.kind === 'widget' && payload.widget.id === trashId) continue;
      const rect = toCachedRect(el);
      if (rect) drops.push({ rect, target: { kind: 'trash', targetWidgetId: trashId } });
    }

    if (payload.kind === 'note') {
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-drop-subboard-id]'))) {
        const simpleBoardId = el.dataset['dropSubboardId'] || '';
        if (!simpleBoardId || simpleBoardId === sourceSubId) continue;
        const rect = toCachedRect(el);
        if (rect) {
          drops.push({
            rect,
            target: {
              kind: 'subboard',
              simpleBoardId,
              title: el.dataset['dropSubboardTitle'] || simpleBoardId,
            },
          });
        }
      }

      for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-drop-board-slug]'))) {
        const boardSlug = el.dataset['dropBoardSlug'] || '';
        if (!boardSlug || boardSlug === this.currentBoardSlug) continue;
        const rect = toCachedRect(el);
        if (rect) {
          drops.push({
            rect,
            target: {
              kind: 'board',
              boardSlug,
              boardTitle: el.dataset['dropBoardTitle'] || boardSlug,
            },
          });
        }
      }

      for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-stack-drop-id]'))) {
        const stackId = el.dataset['stackDropId'] || '';
        if (!stackId) continue;
        const rect = toCachedRect(el);
        if (rect) stacks.push({ rect, stackId });
      }

      const toggleEl = document.querySelector<HTMLElement>('[data-rail-toggle-left]');
      this.cachedRailToggleRect = toggleEl ? toCachedRect(toggleEl) : null;
    } else {
      this.cachedRailToggleRect = null;
    }

    this.cachedDropTargets = drops;
    this.cachedStackTargets = stacks;
  }

  updateHoverFromPoint(
    clientX: number,
    clientY: number,
    runInZone?: (fn: () => void) => void,
  ): { hit: DndDropTarget | null; stackDropId: string | null } {
    return perfMeasure('dnd.updateHover', () => {
      const payload = this.activeDrag();
      if (!payload || typeof document === 'undefined') return { hit: null, stackDropId: null };

      return perfMeasure('dnd.rectHitTest', () => {
        if (payload.kind === 'note') {
          const toggleRect = this.cachedRailToggleRect;
          if (toggleRect && pointInRect(clientX, clientY, toggleRect) && this.onRevealLeftRailCb) {
            if (!this.revealTimer) {
              this.revealTimer = setTimeout(() => {
                this.revealTimer = null;
                if (runInZone) runInZone(() => this.onRevealLeftRailCb?.());
                else this.onRevealLeftRailCb?.();
                // Re-cache rects after left rail reveals so newly visible board drop targets are hittable.
                if (this.cacheRefreshTimer) clearTimeout(this.cacheRefreshTimer);
                this.cacheRefreshTimer = setTimeout(() => {
                  this.cacheRefreshTimer = null;
                  this.refreshDropRectCache();
                }, 220);
              }, 220);
            }
          } else {
            this.clearRevealTimer();
          }
        }

        let hit: DndDropTarget | null = null;
        for (let i = 0; i < this.cachedDropTargets.length; i += 1) {
          if (pointInRect(clientX, clientY, this.cachedDropTargets[i].rect)) {
            hit = this.cachedDropTargets[i].target;
            break;
          }
        }

        let stackDropId: string | null = null;
        if (payload.kind === 'note') {
          for (let i = 0; i < this.cachedStackTargets.length; i += 1) {
            if (pointInRect(clientX, clientY, this.cachedStackTargets[i].rect)) {
              stackDropId = this.cachedStackTargets[i].stackId;
              break;
            }
          }
        }

        if (!isSameDropTarget(this.hoverTarget(), hit)) {
          perfCount('dnd.hoverTargetSet');
          if (runInZone) runInZone(() => this.hoverTarget.set(hit));
          else this.hoverTarget.set(hit);
        }
        return { hit, stackDropId };
      });
    });
  }

  resolveDropAtPoint(clientX: number, clientY: number): DndDropTarget | null {
    if (typeof document === 'undefined') return null;
    const payload = this.activeDrag();
    if (!payload) return null;

    const elements = perfMeasure('dnd.elementsFromPoint', () => document.elementsFromPoint(clientX, clientY));
    return this.resolveDropFromElements(elements, payload);
  }

  private resolveDropFromElements(elements: Element[], payload: ActiveDragPayload): DndDropTarget | null {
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
    let latestClientX = startX;
    let latestClientY = startY;
    let rafId = 0;

    const createGhost = (cx: number, cy: number) => {
      const el = document.createElement('div');
      el.className = 'dwidget-drag-ghost';
      const title = opts.note.title || opts.note.actorName || 'Заметка';
      const snippet = (opts.note.content || '').slice(0, 72);
      el.innerHTML = `<div class="font-bold text-[11px] truncate"></div><div class="text-[10px] opacity-75 truncate"></div>`;
      (el.children[0] as HTMLElement).textContent = `📤 ${title}`;
      (el.children[1] as HTMLElement).textContent = snippet || opts.ghostHint || 'Перетащите на доску или в корзину';
      el.style.left = '0px';
      el.style.top = '0px';
      el.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      document.body.appendChild(el);
      return el;
    };

    const cleanup = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      ghost?.remove();
      ghost = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };

    const applyGhostFrame = () => {
      rafId = 0;
      perfMeasure('dnd.ghostFrame', () => {
        if (ghost) {
          ghost.style.transform = `translate3d(${latestClientX}px, ${latestClientY}px, 0)`;
        }
        this.updateHoverFromPoint(latestClientX, latestClientY, (fn) => opts.ngZone.run(fn));
      });
    };

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      latestClientX = moveEvent.clientX;
      latestClientY = moveEvent.clientY;
      const dx = latestClientX - startX;
      const dy = latestClientY - startY;
      if (!dragging && Math.hypot(dx, dy) < 6) return;
      if (!dragging) {
        dragging = true;
        ghost = createGhost(latestClientX, latestClientY);
        opts.ngZone.run(() =>
          this.startDrag({
            kind: 'note',
            note: opts.note,
            sourceType: opts.sourceType,
            sourceWidgetId: opts.sourceWidgetId ?? null,
            sourceSimpleBoardId: opts.sourceSimpleBoardId ?? null,
          }),
        );
      }
      if (!rafId) {
        rafId = requestAnimationFrame(applyGhostFrame);
      }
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
