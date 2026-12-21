import {
  BoardSatellite,
  BoardSatelliteKind,
  createDefaultSatellite,
} from '@lemon/boards-sdk';
import { CanvasViewportState, computeViewportBoardRect } from '../core/board-guides.utils';

/**
 * Toggles a satellite of the requested kind on a board:
 * - removes it if already active, or
 * - spawns a new one inside the visible viewport near the upper-right sky zone.
 */
export function toggleCanvasSatelliteKind(opts: {
  satellites: readonly BoardSatellite[];
  kind: BoardSatelliteKind;
  viewport: CanvasViewportState;
  boardWidth: number;
  boardHeight: number;
  weatherLocation?: string | null;
}): { next: BoardSatellite[]; added: BoardSatellite | null } {
  const existing = opts.satellites.find((s) => s.kind === opts.kind && s.enabled);
  if (existing) {
    return {
      next: opts.satellites.filter((s) => s.id !== existing.id),
      added: null,
    };
  }
  const rect = computeViewportBoardRect(opts.viewport);
  const anchorX = Math.round(rect.left + rect.width * 0.68);
  const anchorY = Math.round(rect.top + rect.height * 0.30);
  const created = createDefaultSatellite(opts.kind, {
    anchorX,
    anchorY,
    boardWidth: opts.boardWidth,
    boardHeight: opts.boardHeight,
    weatherLocation: opts.weatherLocation,
  });
  return {
    next: [...opts.satellites, created],
    added: created,
  };
}
