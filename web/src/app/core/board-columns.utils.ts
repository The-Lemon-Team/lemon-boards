import {
  BoardNoteView,
  NoteStyle,
  clampNotePosition,
} from '@lemon/boards-sdk';

const CANVAS_COLUMN_WIDTH = 264;
const CANVAS_COLUMN_GAP = 32;
const CANVAS_COLUMN_STEP = CANVAS_COLUMN_WIDTH + CANVAS_COLUMN_GAP; // 296 px
const CANVAS_FIRST_ROW_Y = 580;
const CANVAS_ROW_STEP = 214;

interface CanvasColumnGuide {
  index: number;
  centerX: number;
  left: number;
  width: number;
}

const TYPE_COLUMN_STYLES: readonly NoteStyle[][] = [
  ['MESSAGE', 'STICKY', 'CLUSTER'],
  ['IDEA'],
  ['TODO'],
  ['CALENDAR'],
  ['PHOTO', 'AUDIO', 'VIDEO'],
];

function computeBoardColumns(boardWidth: number): CanvasColumnGuide[] {
  const usable = Math.max(CANVAS_COLUMN_WIDTH + 40, boardWidth - 360);
  const count = Math.max(2, Math.min(6, Math.floor((usable + CANVAS_COLUMN_GAP) / CANVAS_COLUMN_STEP)));
  const totalSpan = count * CANVAS_COLUMN_WIDTH + (count - 1) * CANVAS_COLUMN_GAP;
  const startLeft = Math.round((boardWidth - totalSpan) / 2);

  return Array.from({ length: count }, (_, index) => {
    const left = startLeft + index * CANVAS_COLUMN_STEP;
    return {
      index,
      centerX: Math.round(left + CANVAS_COLUMN_WIDTH / 2),
      left,
      width: CANVAS_COLUMN_WIDTH,
    };
  });
}

function rowSlotsY(boardHeight: number): number[] {
  const firstRowY = Math.max(380, Math.min(CANVAS_FIRST_ROW_Y, Math.round(boardHeight * 0.4)));
  const maxY = Math.max(firstRowY, boardHeight - 100);
  const slots: number[] = [];
  for (let y = firstRowY; y <= maxY; y += CANVAS_ROW_STEP) {
    slots.push(y);
  }
  if (!slots.length) slots.push(Math.max(380, Math.round(boardHeight / 2)));
  return slots;
}

function clampToSafePlacementZone(
  x: number,
  y: number,
  boardWidth: number,
  boardHeight: number,
  noteWidth = CANVAS_COLUMN_WIDTH,
): { x: number; y: number } {
  const minSafeX = Math.min(220, Math.round(boardWidth / 3));
  const maxSafeX = Math.max(minSafeX, boardWidth - minSafeX);
  const minSafeY = Math.min(380, Math.max(240, Math.round(boardHeight * 0.28)));
  const maxSafeY = Math.max(minSafeY, boardHeight - 100);
  return clampNotePosition({
    x: Math.max(minSafeX, Math.min(maxSafeX, x)),
    y: Math.max(minSafeY, Math.min(maxSafeY, y)),
    boardWidth,
    boardHeight,
    noteWidth,
  });
}

function isSlotFree(
  colX: number,
  slotY: number,
  existingNotes: readonly BoardNoteView[],
): boolean {
  for (const note of existingNotes) {
    if (Math.abs(note.x - colX) < 110 && Math.abs(note.y - slotY) < 120) {
      return false;
    }
  }
  return true;
}

/**
 * Picks a collision-free slot for newly created notes (chat, macros, MCP)
 * inside the bounded canvas column grid.
 */
export function findSmartSlotForNewNote(
  boardWidth: number,
  boardHeight: number,
  existingNotes: readonly BoardNoteView[],
  style?: NoteStyle,
): { x: number; y: number } {
  const columns = computeBoardColumns(boardWidth);
  const slots = rowSlotsY(boardHeight);

  // Order columns starting from center outward so new notes appear in view first.
  const mid = Math.floor(columns.length / 2);
  const orderedCols = [...columns].sort(
    (a, b) => Math.abs(a.index - mid) - Math.abs(b.index - mid),
  );

  if (style) {
    const bucketIdx = TYPE_COLUMN_STYLES.findIndex((styles) => styles.includes(style));
    const preferred = bucketIdx >= 0 ? columns[bucketIdx % columns.length] : undefined;
    if (preferred) {
      orderedCols.sort((a, b) => (a.index === preferred.index ? -1 : b.index === preferred.index ? 1 : 0));
    }
  }

  for (const rowY of slots) {
    for (const col of orderedCols) {
      if (isSlotFree(col.centerX, rowY, existingNotes)) {
        return clampToSafePlacementZone(col.centerX, rowY, boardWidth, boardHeight);
      }
    }
  }

  const col = orderedCols[existingNotes.length % orderedCols.length] ?? columns[0];
  const lastY = slots[slots.length - 1] ?? Math.round(boardHeight / 2);
  return clampToSafePlacementZone(
    col.centerX,
    lastY - ((existingNotes.length % 3) * 32),
    boardWidth,
    boardHeight,
  );
}

export function arrangeGridPlacements(
  notes: readonly BoardNoteView[],
  boardWidth: number,
  boardHeight: number,
): Record<string, { x: number; y: number }> {
  const columns = computeBoardColumns(boardWidth);
  const slots = rowSlotsY(boardHeight);
  const sorted = [...notes].sort((a, b) => {
    if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
  const placements: Record<string, { x: number; y: number }> = {};
  const colCounts = new Array<number>(columns.length).fill(0);
  sorted.forEach((note, index) => {
    const colIdx = index % columns.length;
    const rowIdx = colCounts[colIdx];
    colCounts[colIdx] += 1;
    const col = columns[colIdx];
    const y = slots[rowIdx] ?? Math.min(boardHeight - 100, (slots[0] ?? 420) + rowIdx * 96);
    const pos = clampToSafePlacementZone(col.centerX, y, boardWidth, boardHeight, note.width);
    placements[note.id] = { x: pos.x, y: pos.y };
  });
  return placements;
}

export function findDropStackWidgetAt(
  widgets: readonly { id: string; kind: string; x: number; y: number; width: number; height?: number | null }[],
  x: number,
  y: number,
): string | null {
  for (const w of widgets) {
    if (w.kind !== 'ALL_NOTES_STACK' && w.kind !== 'MANUAL_STACK' && w.kind !== 'COLLECTION_STACK') continue;
    const half = w.width / 2;
    const height = w.height ?? 360;
    if (x >= w.x - half && x <= w.x + half && y >= w.y - height && y <= w.y + 24) {
      return w.id;
    }
  }
  return null;
}

/**
 * Checks whether the pointer screen coordinate is directly over a rendered stack widget
 * (ignoring any dragged note/widget), avoiding phantom hitboxes when notes sit nearby.
 */
export function findStackDropIdAtPoint(clientX?: number, clientY?: number): string | null {
  if (typeof document === 'undefined' || clientX === undefined || clientY === undefined) {
    return null;
  }
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const el of elements) {
    if (!(el instanceof HTMLElement)) continue;
    if (el.closest('.note-anchor.is-dragging')) continue;
    const stackEl = el.closest<HTMLElement>('[data-stack-drop-id]');
    if (stackEl) {
      const id = stackEl.dataset['stackDropId'];
      if (id) return id;
    }
  }
  return null;
}

/**
 * Picks a non-overlapping free slot immediately adjacent to a source stack widget
 * (right, left, below, above, spiraling outward) so clicking "На стол" always
 * unfolds cards right next to the relocated stack instead of a fixed corner.
 */
export function resolveSlotNearWidget(input: {
  widget?: { x: number; y: number; width: number; height?: number | null } | null;
  occupied: ReadonlyArray<{ x: number; y: number }>;
  widgets: ReadonlyArray<{ x: number; y: number; width: number; height?: number | null }>;
  boardWidth: number;
  boardHeight: number;
  noteWidth: number;
}): { x: number; y: number } {
  const nw = Math.max(220, input.noteWidth || 264);
  const clearX = 276;
  const clearY = 210;

  const fits = (cx: number, cy: number): boolean => {
    for (const w of input.widgets) {
      const halfW = w.width / 2 + nw / 2 + 18;
      const wh = w.height ?? 320;
      if (Math.abs(cx - w.x) < halfW && cy <= w.y + 130 && cy >= w.y - wh - 24) {
        return false;
      }
    }
    return !input.occupied.some((n) => Math.abs(cx - n.x) < clearX && Math.abs(cy - n.y) < clearY);
  };

  const clampCand = (x: number, y: number) =>
    clampNotePosition({
      x,
      y,
      boardWidth: input.boardWidth,
      boardHeight: input.boardHeight,
      noteWidth: nw,
    });

  if (input.widget) {
    const wx = input.widget.x;
    const wy = input.widget.y;
    const stepX = Math.round(input.widget.width / 2 + nw / 2 + 28);
    const stepY = 210;

    for (let ring = 0; ring < 3; ring += 1) {
      const rx = stepX + ring * clearX;
      const candidates: ReadonlyArray<[number, number]> = [
        [wx + rx, wy],
        [wx - rx, wy],
        [wx + rx, wy - stepY],
        [wx - rx, wy - stepY],
        [wx + rx, wy + stepY],
        [wx - rx, wy + stepY],
        [wx, wy + stepY * (ring + 1)],
        [wx, wy - (input.widget.height ?? 320) - 48 - stepY * ring],
      ];
      for (const [cx, cy] of candidates) {
        const cand = clampCand(cx, cy);
        if (fits(cand.x, cand.y)) return cand;
      }
    }
  }

  for (let y = 390; y <= Math.max(460, input.boardHeight - 100); y += 215) {
    for (let x = 220; x <= Math.max(520, input.boardWidth - 220); x += 300) {
      const cand = clampCand(x, y);
      if (fits(cand.x, cand.y)) return cand;
    }
  }

  return clampCand(
    (input.widget?.x ?? Math.round(input.boardWidth / 2)) + 290,
    input.widget?.y ?? Math.round(input.boardHeight / 2),
  );
}
