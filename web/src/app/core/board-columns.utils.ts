import {
  BoardNoteView,
  NoteStyle,
  clampNotePosition,
} from '@lemon/boards-sdk';

export const CANVAS_COLUMN_WIDTH = 264;
export const CANVAS_COLUMN_GAP = 32;
export const CANVAS_COLUMN_STEP = CANVAS_COLUMN_WIDTH + CANVAS_COLUMN_GAP; // 296 px
export const CANVAS_FIRST_ROW_Y = 580;
export const CANVAS_ROW_STEP = 214;

export interface CanvasColumnGuide {
  index: number;
  centerX: number;
  left: number;
  width: number;
}

export interface CanvasTypeColumnHeader {
  centerX: number;
  label: string;
  icon: string;
  count: number;
}

export interface TypeColumnBucket {
  id: string;
  label: string;
  icon: string;
  styles: NoteStyle[];
}

export const TYPE_COLUMN_BUCKETS: readonly TypeColumnBucket[] = [
  { id: 'message', label: 'Сообщения', icon: '💬', styles: ['MESSAGE', 'STICKY', 'CLUSTER'] },
  { id: 'idea', label: 'Идеи', icon: '💡', styles: ['IDEA'] },
  { id: 'todo', label: 'Задачи', icon: '✅', styles: ['TODO'] },
  { id: 'calendar', label: 'События', icon: '📅', styles: ['CALENDAR'] },
  { id: 'media', label: 'Медиа', icon: '🎬', styles: ['PHOTO', 'AUDIO', 'VIDEO'] },
];

export function typeBucketForStyle(style: NoteStyle): TypeColumnBucket {
  return TYPE_COLUMN_BUCKETS.find((bucket) => bucket.styles.includes(style)) ?? TYPE_COLUMN_BUCKETS[0];
}

/**
 * Computes evenly spaced columns inside the bounded canvas so bubble cards
 * fit cleanly with gutters and stay reachable on 1:1 panning.
 */
export function computeBoardColumns(boardWidth: number, _boardHeight: number): CanvasColumnGuide[] {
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

export function nearestColumnCenter(x: number, columns: readonly CanvasColumnGuide[]): number {
  if (!columns.length) return x;
  let best = columns[0].centerX;
  let bestDist = Math.abs(x - best);
  for (let i = 1; i < columns.length; i += 1) {
    const dist = Math.abs(x - columns[i].centerX);
    if (dist < bestDist) {
      bestDist = dist;
      best = columns[i].centerX;
    }
  }
  return best;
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
  ignoreNoteId?: string,
): boolean {
  for (const note of existingNotes) {
    if (ignoreNoteId && note.id === ignoreNoteId) continue;
    if (Math.abs(note.x - colX) < 110 && Math.abs(note.y - slotY) < 120) {
      return false;
    }
  }
  return true;
}

/**
 * Snaps a dragged note position onto the nearest column center and the nearest
 * collision-free vertical slot in that column.
 */
export function snapNoteToColumnSlot(input: {
  x: number;
  y: number;
  boardWidth: number;
  boardHeight: number;
  noteWidth?: number;
  existingNotes: readonly BoardNoteView[];
  ignoreNoteId?: string;
}): { x: number; y: number } {
  const columns = computeBoardColumns(input.boardWidth, input.boardHeight);
  const colX = nearestColumnCenter(input.x, columns);
  const slots = rowSlotsY(input.boardHeight);

  // Sort candidate slots by proximity to drop Y, preferring unoccupied slots.
  const ordered = [...slots].sort((a, b) => Math.abs(a - input.y) - Math.abs(b - input.y));
  const freeSlot = ordered.find((slotY) =>
    isSlotFree(colX, slotY, input.existingNotes, input.ignoreNoteId),
  );

  let targetY = freeSlot;
  if (targetY === undefined) {
    // Column slots are full; pick clamped drop Y nudged onto 20px grid.
    targetY = Math.round(input.y / 20) * 20;
  }

  return clampNotePosition({
    x: colX,
    y: targetY,
    boardWidth: input.boardWidth,
    boardHeight: input.boardHeight,
    noteWidth: input.noteWidth ?? CANVAS_COLUMN_WIDTH,
  });
}

/**
 * Picks a collision-free slot for newly created notes (chat, macros, MCP)
 * inside the column layout.
 */
export function findSmartSlotForNewNote(
  boardWidth: number,
  boardHeight: number,
  existingNotes: readonly BoardNoteView[],
  style?: NoteStyle,
): { x: number; y: number } {
  const columns = computeBoardColumns(boardWidth, boardHeight);
  const slots = rowSlotsY(boardHeight);

  // Order columns starting from center outward so new notes appear in view first.
  const mid = Math.floor(columns.length / 2);
  const orderedCols = [...columns].sort(
    (a, b) => Math.abs(a.index - mid) - Math.abs(b.index - mid),
  );

  if (style) {
    const bucketIdx = TYPE_COLUMN_BUCKETS.findIndex((b) => b.styles.includes(style));
    const preferred = columns[bucketIdx % columns.length];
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

  // Fallback: stack below the last row in the least crowded column with mild stagger.
  const col = orderedCols[existingNotes.length % orderedCols.length] ?? columns[0];
  const lastY = slots[slots.length - 1] ?? Math.round(boardHeight / 2);
  return clampToSafePlacementZone(
    col.centerX,
    lastY - ((existingNotes.length % 3) * 32),
    boardWidth,
    boardHeight,
  );
}

/**
 * Computes column-aligned coordinates for all provided notes:
 * - 'grid': distributes evenly across canvas columns (favorites/pinned first, then recent).
 * - 'by-type': groups notes into columns by their NoteStyle bucket.
 */
export function arrangeNotesInColumns(
  notes: readonly BoardNoteView[],
  boardWidth: number,
  boardHeight: number,
  mode: 'grid' | 'by-type',
): {
  moves: Array<{ note: BoardNoteView; x: number; y: number }>;
  headers: CanvasTypeColumnHeader[];
} {
  const columns = computeBoardColumns(boardWidth, boardHeight);
  if (!columns.length || !notes.length) {
    return { moves: [], headers: [] };
  }

  const slots = rowSlotsY(boardHeight);
  const sorted = [...notes].sort((a, b) => {
    if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });

  const moves: Array<{ note: BoardNoteView; x: number; y: number }> = [];
  const headers: CanvasTypeColumnHeader[] = [];

  if (mode === 'by-type') {
    const groups = TYPE_COLUMN_BUCKETS.map((bucket) => ({
      bucket,
      items: sorted.filter((note) => bucket.styles.includes(note.style)),
    })).filter((entry) => entry.items.length > 0);

    groups.forEach((group, groupIdx) => {
      const col = columns[groupIdx % columns.length];
      headers.push({
        centerX: col.centerX,
        label: group.bucket.label,
        icon: group.bucket.icon,
        count: group.items.length,
      });
      group.items.forEach((note, rowIdx) => {
        const y = slots[rowIdx] ?? Math.min(boardHeight - 56, CANVAS_FIRST_ROW_Y + rowIdx * 96);
        const clamped = clampNotePosition({
          x: col.centerX,
          y,
          boardWidth,
          boardHeight,
          noteWidth: CANVAS_COLUMN_WIDTH,
        });
        if (Math.abs(note.x - clamped.x) > 1 || Math.abs(note.y - clamped.y) > 1) {
          moves.push({ note, x: clamped.x, y: clamped.y });
        }
      });
    });

    return { moves, headers };
  }

  // 'grid': balance notes across columns row-by-row so they stay inside the visible area first.
  const colCounts = new Array<number>(columns.length).fill(0);
  sorted.forEach((note, index) => {
    const colIdx = index % columns.length;
    const rowIdx = colCounts[colIdx];
    colCounts[colIdx] += 1;
    const col = columns[colIdx];
    const y = slots[rowIdx] ?? Math.min(boardHeight - 56, CANVAS_FIRST_ROW_Y + rowIdx * 96);
    const clamped = clampNotePosition({
      x: col.centerX,
      y,
      boardWidth,
      boardHeight,
      noteWidth: CANVAS_COLUMN_WIDTH,
    });
    if (Math.abs(note.x - clamped.x) > 1 || Math.abs(note.y - clamped.y) > 1) {
      moves.push({ note, x: clamped.x, y: clamped.y });
    }
  });

  columns.forEach((col, idx) => {
    if (colCounts[idx] > 0) {
      headers.push({
        centerX: col.centerX,
        label: `Колонка ${idx + 1}`,
        icon: '▥',
        count: colCounts[idx],
      });
    }
  });

  return { moves, headers };
}

export function arrangeGridPlacements(
  notes: readonly BoardNoteView[],
  boardWidth: number,
  boardHeight: number,
): Record<string, { x: number; y: number }> {
  const columns = computeBoardColumns(boardWidth, boardHeight);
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

export function resolveFreeCanvasSlot(input: {
  x: number;
  y: number;
  occupied: ReadonlyArray<{ x: number; y: number }>;
  boardWidth: number;
  boardHeight: number;
  noteWidth: number;
  clearX?: number;
  clearY?: number;
}): { x: number; y: number } {
  const clearX = input.clearX ?? 270;
  const clearY = input.clearY ?? 190;
  const fits = (cx: number, cy: number) =>
    !input.occupied.some((p) => Math.abs(p.x - cx) < clearX && Math.abs(p.y - cy) < clearY);
  const origin = clampNotePosition({
    x: input.x,
    y: input.y,
    boardWidth: input.boardWidth,
    boardHeight: input.boardHeight,
    noteWidth: input.noteWidth,
  });
  if (fits(origin.x, origin.y)) return origin;
  for (let ring = 1; ring <= 4; ring += 1) {
    const offsets: ReadonlyArray<[number, number]> = [
      [clearX * ring, 0],
      [-clearX * ring, 0],
      [0, clearY * ring],
      [0, -clearY * ring],
    ];
    for (const [dx, dy] of offsets) {
      const cand = clampNotePosition({
        x: origin.x + dx,
        y: origin.y + dy,
        boardWidth: input.boardWidth,
        boardHeight: input.boardHeight,
        noteWidth: input.noteWidth,
      });
      if (fits(cand.x, cand.y)) return cand;
    }
  }
  return origin;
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

export interface FramedBoardColumn {
  id: string;
  index: number;
  title: string;
  icon: string;
  style?: NoteStyle;
  centerX: number;
  notes: BoardNoteView[];
}

export const FRAME_COLUMN_COUNT = 4;

export function frameColumnCenterX(colIndex: number, boardWidth: number, columnCount = FRAME_COLUMN_COUNT): number {
  const safeCount = Math.max(1, columnCount);
  const clamped = Math.max(0, Math.min(safeCount - 1, colIndex));
  const step = boardWidth / safeCount;
  return Math.round(step * clamped + step / 2);
}

export function columnIndexForNote(note: Pick<BoardNoteView, 'x'>, boardWidth: number, columnCount = FRAME_COLUMN_COUNT): number {
  const safeCount = Math.max(1, columnCount);
  const ratio = Math.max(0, Math.min(0.9999, note.x / Math.max(1, boardWidth)));
  return Math.floor(ratio * safeCount);
}

export function coordsForFramedColumn(
  colIndex: number,
  rowIndex: number,
  boardWidth: number,
  boardHeight: number,
  columnCount = FRAME_COLUMN_COUNT,
): { x: number; y: number } {
  const centerX = frameColumnCenterX(colIndex, boardWidth, columnCount);
  const y = CANVAS_FIRST_ROW_Y + Math.max(0, rowIndex) * 140;
  return clampNotePosition({
    x: centerX,
    y: Math.min(boardHeight - 56, y),
    boardWidth,
    boardHeight,
    noteWidth: CANVAS_COLUMN_WIDTH,
  });
}

/**
 * Builds columns for the framed Simple Board view:
 * - 'columns': 4 balanced workspace columns derived from each note's x position.
 * - 'by-type': groups notes into columns by NoteStyle bucket.
 */
export function buildFramedColumns(
  notes: readonly BoardNoteView[],
  boardWidth: number,
  mode: 'columns' | 'by-type',
  columnCount = FRAME_COLUMN_COUNT,
): FramedBoardColumn[] {
  const ordered = [...notes].sort((a, b) => {
    if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
    if (a.y !== b.y) return a.y - b.y;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });

  if (mode === 'by-type') {
    const active = TYPE_COLUMN_BUCKETS.map((bucket, idx) => ({
      id: `type-${bucket.id}`,
      index: idx,
      title: bucket.label,
      icon: bucket.icon,
      style: bucket.styles[0],
      centerX: frameColumnCenterX(idx, boardWidth, TYPE_COLUMN_BUCKETS.length),
      notes: ordered.filter((note) => bucket.styles.includes(note.style)),
    }));
    const nonEmpty = active.filter((col) => col.notes.length > 0);
    return nonEmpty.length ? nonEmpty : active.slice(0, 4);
  }

  const cols: FramedBoardColumn[] = Array.from({ length: columnCount }, (_, index) => ({
    id: `col-${index}`,
    index,
    title: `Колонка ${index + 1}`,
    icon: '▥',
    centerX: frameColumnCenterX(index, boardWidth, columnCount),
    notes: [],
  }));

  for (const note of ordered) {
    const idx = columnIndexForNote(note, boardWidth, columnCount);
    cols[idx]?.notes.push(note);
  }
  return cols;
}
