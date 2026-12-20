export type CanvasGuidePreset = 'center' | 'frame' | 'sectors' | 'off';

export interface CanvasGuidesSettings {
  preset: CanvasGuidePreset;
  smartGuides: boolean;
  edgeFade: boolean;
  compass: boolean;
  minimap: boolean;
}

export const DEFAULT_CANVAS_GUIDES_SETTINGS: CanvasGuidesSettings = {
  preset: 'frame',
  smartGuides: true,
  edgeFade: true,
  compass: true,
  minimap: true,
};

export interface CanvasGuidePresetMeta {
  id: CanvasGuidePreset;
  label: string;
  hint: string;
  icon: string;
}

export const CANVAS_GUIDE_PRESETS: readonly CanvasGuidePresetMeta[] = [
  { id: 'center', label: 'Центр', hint: 'Локальное пунктирное перекрестие в центре', icon: '⊹' },
  { id: 'frame', label: 'Центр + уголки', hint: 'Перекрестие и мягкие кроп-метки по углам', icon: '⌖' },
  { id: 'sectors', label: 'Оси и сектора', hint: 'Полные пунктирные оси, сектора 3×3 и опорные крестики', icon: '⊞' },
  { id: 'off', label: 'Выкл', hint: 'Чистый холст без статических ориентиров', icon: '○' },
];

export interface CanvasViewportState {
  panX: number;
  panY: number;
  zoom: number;
  viewportWidth: number;
  viewportHeight: number;
  boardWidth: number;
  boardHeight: number;
  isPanning: boolean;
}

export interface ViewportBoardRect {
  left: number;
  top: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface CompassIndicatorState {
  visible: boolean;
  angleDeg: number;
  distanceUnits: number;
}

export interface SmartGuideItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind?: 'note' | 'widget';
  accent?: string | null;
}

export interface SmartGuideLine {
  id: string;
  orientation: 'v' | 'h';
  pos: number;
  start: number;
  end: number;
  isCenter: boolean;
}

export interface SmartSnapResult {
  x: number;
  y: number;
  guides: SmartGuideLine[];
}

export interface SmartSnapInput {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  boardWidth: number;
  boardHeight: number;
  others: readonly SmartGuideItem[];
  threshold?: number;
  altKey?: boolean;
}

const DEFAULT_SNAP_THRESHOLD = 8;

/**
 * Converts current pan/zoom viewport state into canonical board coordinates.
 */
export function computeViewportBoardRect(vp: CanvasViewportState): ViewportBoardRect {
  const safeZoom = Math.max(0.1, vp.zoom);
  const vw = Math.max(1, vp.viewportWidth);
  const vh = Math.max(1, vp.viewportHeight);
  const width = vw / safeZoom;
  const height = vh / safeZoom;
  const centerX = vp.boardWidth / 2 - vp.panX / safeZoom;
  const centerY = vp.boardHeight / 2 - vp.panY / safeZoom;
  return {
    left: centerX - width / 2,
    top: centerY - height / 2,
    width,
    height,
    centerX,
    centerY,
  };
}

/**
 * Determines whether the "return to center" compass beacon should appear and its arrow angle.
 */
export function computeCompassState(vp: CanvasViewportState): CompassIndicatorState {
  if (vp.viewportWidth <= 0 || vp.viewportHeight <= 0) {
    return { visible: false, angleDeg: 0, distanceUnits: 0 };
  }
  const rect = computeViewportBoardRect(vp);
  const targetX = vp.boardWidth / 2;
  const targetY = vp.boardHeight / 2;
  const dx = targetX - rect.centerX;
  const dy = targetY - rect.centerY;
  const distanceUnits = Math.round(Math.hypot(dx, dy));
  const screenDist = Math.hypot(vp.panX, vp.panY);
  const centerOutside =
    targetX < rect.left + 40 ||
    targetX > rect.left + rect.width - 40 ||
    targetY < rect.top + 40 ||
    targetY > rect.top + rect.height - 40;
  const visible = centerOutside || screenDist > 260;
  const angleDeg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
  return { visible, angleDeg, distanceUnits };
}

/**
 * Computes Figma/Miro-style alignment guides and magnetic snap in canonical board coordinates.
 * Anchor coordinate convention: x = horizontal center, y = bottom edge (translate(-50%, -100%)).
 */
export function computeSmartGuides(input: SmartSnapInput): SmartSnapResult {
  if (input.altKey) {
    return { x: input.x, y: input.y, guides: [] };
  }

  const threshold = input.threshold ?? DEFAULT_SNAP_THRESHOLD;
  const halfW = input.width / 2;
  const height = Math.max(40, input.height);
  const left = input.x - halfW;
  const right = input.x + halfW;
  const top = input.y - height;
  const midY = input.y - height / 2;
  const bottom = input.y;

  const boardMidX = Math.round(input.boardWidth / 2);
  const boardMidY = Math.round(input.boardHeight / 2);

  type CandidateX = {
    dist: number;
    snappedX: number;
    guidePos: number;
    spanStart: number;
    spanEnd: number;
    isCenter: boolean;
  };
  type CandidateY = {
    dist: number;
    snappedY: number;
    guidePos: number;
    spanStart: number;
    spanEnd: number;
    isCenter: boolean;
  };

  let bestX: CandidateX | null = null;
  let bestY: CandidateY | null = null;

  const considerX = (cand: CandidateX) => {
    if (cand.dist > threshold) return;
    if (!bestX || cand.dist < bestX.dist || (cand.dist === bestX.dist && cand.isCenter && !bestX.isCenter)) {
      bestX = cand;
    }
  };

  const considerY = (cand: CandidateY) => {
    if (cand.dist > threshold) return;
    if (!bestY || cand.dist < bestY.dist || (cand.dist === bestY.dist && cand.isCenter && !bestY.isCenter)) {
      bestY = cand;
    }
  };

  // Board center axes
  considerX({
    dist: Math.abs(input.x - boardMidX),
    snappedX: boardMidX,
    guidePos: boardMidX,
    spanStart: 0,
    spanEnd: input.boardHeight,
    isCenter: true,
  });

  considerY({
    dist: Math.abs(midY - boardMidY),
    snappedY: boardMidY + height / 2,
    guidePos: boardMidY,
    spanStart: 0,
    spanEnd: input.boardWidth,
    isCenter: true,
  });
  considerY({
    dist: Math.abs(bottom - boardMidY),
    snappedY: boardMidY,
    guidePos: boardMidY,
    spanStart: 0,
    spanEnd: input.boardWidth,
    isCenter: true,
  });

  // Sibling notes & widgets
  for (const other of input.others) {
    if (other.id === input.id) continue;
    const oHalfW = other.width / 2;
    const oH = Math.max(40, other.height);
    const oLeft = other.x - oHalfW;
    const oRight = other.x + oHalfW;
    const oTop = other.y - oH;
    const oMidY = other.y - oH / 2;
    const oBottom = other.y;

    const vSpanStart = Math.min(top, oTop) - 24;
    const vSpanEnd = Math.max(bottom, oBottom) + 24;

    // Vertical guides: center-center, left-left, right-right
    considerX({
      dist: Math.abs(input.x - other.x),
      snappedX: other.x,
      guidePos: other.x,
      spanStart: vSpanStart,
      spanEnd: vSpanEnd,
      isCenter: false,
    });
    considerX({
      dist: Math.abs(left - oLeft),
      snappedX: oLeft + halfW,
      guidePos: oLeft,
      spanStart: vSpanStart,
      spanEnd: vSpanEnd,
      isCenter: false,
    });
    considerX({
      dist: Math.abs(right - oRight),
      snappedX: oRight - halfW,
      guidePos: oRight,
      spanStart: vSpanStart,
      spanEnd: vSpanEnd,
      isCenter: false,
    });

    const hSpanStart = Math.min(left, oLeft) - 24;
    const hSpanEnd = Math.max(right, oRight) + 24;

    // Horizontal guides: bottom-bottom, top-top, middle-middle
    considerY({
      dist: Math.abs(bottom - oBottom),
      snappedY: oBottom,
      guidePos: oBottom,
      spanStart: hSpanStart,
      spanEnd: hSpanEnd,
      isCenter: false,
    });
    considerY({
      dist: Math.abs(top - oTop),
      snappedY: oTop + height,
      guidePos: oTop,
      spanStart: hSpanStart,
      spanEnd: hSpanEnd,
      isCenter: false,
    });
    considerY({
      dist: Math.abs(midY - oMidY),
      snappedY: oMidY + height / 2,
      guidePos: oMidY,
      spanStart: hSpanStart,
      spanEnd: hSpanEnd,
      isCenter: false,
    });
  }

  const guides: SmartGuideLine[] = [];
  const chosenX = bestX as CandidateX | null;
  const chosenY = bestY as CandidateY | null;

  if (chosenX) {
    guides.push({
      id: `v-${Math.round(chosenX.guidePos)}`,
      orientation: 'v',
      pos: Math.round(chosenX.guidePos),
      start: Math.max(0, Math.round(chosenX.spanStart)),
      end: Math.min(input.boardHeight, Math.round(chosenX.spanEnd)),
      isCenter: chosenX.isCenter,
    });
  }
  if (chosenY) {
    guides.push({
      id: `h-${Math.round(chosenY.guidePos)}`,
      orientation: 'h',
      pos: Math.round(chosenY.guidePos),
      start: Math.max(0, Math.round(chosenY.spanStart)),
      end: Math.min(input.boardWidth, Math.round(chosenY.spanEnd)),
      isCenter: chosenY.isCenter,
    });
  }

  return {
    x: chosenX ? Math.round(chosenX.snappedX) : input.x,
    y: chosenY ? Math.round(chosenY.snappedY) : input.y,
    guides,
  };
}

/**
 * Generates evenly spaced sector divider positions (in %) for 3x3 / 4x3 grids.
 */
export function computeSectorDividers(boardWidth: number, boardHeight: number): { xs: number[]; ys: number[] } {
  const cols = boardWidth >= 3200 ? 4 : 3;
  const rows = boardHeight >= 2000 ? 4 : 3;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 1; i < cols; i += 1) {
    xs.push(Math.round((boardWidth * i) / cols));
  }
  for (let j = 1; j < rows; j += 1) {
    ys.push(Math.round((boardHeight * j) / rows));
  }
  return { xs, ys };
}

export function normalizeGuideSettings(raw: unknown): CanvasGuidesSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CANVAS_GUIDES_SETTINGS };
  const obj = raw as Record<string, unknown>;
  const preset =
    obj['preset'] === 'center' || obj['preset'] === 'frame' || obj['preset'] === 'sectors' || obj['preset'] === 'off'
      ? obj['preset']
      : DEFAULT_CANVAS_GUIDES_SETTINGS.preset;
  return {
    preset,
    smartGuides: typeof obj['smartGuides'] === 'boolean' ? obj['smartGuides'] : DEFAULT_CANVAS_GUIDES_SETTINGS.smartGuides,
    edgeFade: typeof obj['edgeFade'] === 'boolean' ? obj['edgeFade'] : DEFAULT_CANVAS_GUIDES_SETTINGS.edgeFade,
    compass: typeof obj['compass'] === 'boolean' ? obj['compass'] : DEFAULT_CANVAS_GUIDES_SETTINGS.compass,
    minimap: typeof obj['minimap'] === 'boolean' ? obj['minimap'] : DEFAULT_CANVAS_GUIDES_SETTINGS.minimap,
  };
}
