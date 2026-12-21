import { NgZone } from '@angular/core';
import { BoardSatellite, sampleSatelliteOrbitOffset } from '@lemon/boards-sdk';

interface OrbitTrackState {
  sat: BoardSatellite;
  bodyEl: HTMLElement;
  trailEl: SVGPolylineElement | null;
  elapsedSec: number;
  lastSeed: number;
  lastAnchorKey: string;
  trail: Array<{ x: number; y: number }>;
  lastTrailEmitSec: number;
  paused: boolean;
}

const TRAIL_CENTER = 110;
const MAX_TRAIL_POINTS = 28;
const TRAIL_SAMPLE_INTERVAL_SEC = 0.24;

/**
 * Single rAF orbit controller running completely outside NgZone.
 * Animates every satellite's chaotic drift around its anchor via GPU `translate3d`
 * and updates its subtle SVG trail without triggering Angular change detection.
 */
export class SatelliteOrbitController {
  private readonly tracks = new Map<string, OrbitTrackState>();
  private rafId = 0;
  private lastTs = 0;
  private destroyed = false;

  constructor(private readonly ngZone: NgZone) {}

  sync(
    satellites: readonly BoardSatellite[],
    container: HTMLElement | null,
    pausedIds: ReadonlySet<string>,
  ): void {
    if (this.destroyed || !container) return;
    const activeIds = new Set<string>();

    for (const sat of satellites) {
      if (!sat.enabled) continue;
      const bodyEl = container.querySelector<HTMLElement>(`[data-satellite-body="${sat.id}"]`);
      if (!bodyEl) continue;
      const trailEl = container.querySelector<SVGPolylineElement>(`[data-satellite-trail="${sat.id}"]`);
      activeIds.add(sat.id);

      const anchorKey = `${sat.anchorX}:${sat.anchorY}`;
      const existing = this.tracks.get(sat.id);
      if (existing) {
        const pathChanged = existing.lastSeed !== sat.pathSeed || existing.lastAnchorKey !== anchorKey;
        existing.sat = sat;
        existing.bodyEl = bodyEl;
        existing.trailEl = trailEl;
        existing.paused = pausedIds.has(sat.id);
        if (pathChanged) {
          existing.elapsedSec = 0;
          existing.lastSeed = sat.pathSeed;
          existing.lastAnchorKey = anchorKey;
          existing.trail = [];
          existing.lastTrailEmitSec = -1;
          this.applyFrame(existing, 0, 0, 0);
        } else if (sat.motion === 'still') {
          existing.trail = [];
          this.applyFrame(existing, 0, 0, 0);
        }
      } else {
        const track: OrbitTrackState = {
          sat,
          bodyEl,
          trailEl,
          elapsedSec: 0,
          lastSeed: sat.pathSeed,
          lastAnchorKey: anchorKey,
          trail: [],
          lastTrailEmitSec: -1,
          paused: pausedIds.has(sat.id),
        };
        this.tracks.set(sat.id, track);
        this.applyFrame(track, 0, 0, 0);
      }
    }

    for (const id of Array.from(this.tracks.keys())) {
      if (!activeIds.has(id)) {
        this.tracks.delete(id);
      }
    }

    this.ensureLoop();
  }

  setPaused(id: string, paused: boolean): void {
    const track = this.tracks.get(id);
    if (track) track.paused = paused;
  }

  resetPath(id: string): void {
    const track = this.tracks.get(id);
    if (!track) return;
    track.elapsedSec = 0;
    track.trail = [];
    track.lastTrailEmitSec = -1;
    this.applyFrame(track, 0, 0, 0);
  }

  destroy(): void {
    this.destroyed = true;
    if (this.rafId && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = 0;
    this.tracks.clear();
  }

  private ensureLoop(): void {
    if (this.destroyed || this.rafId || typeof requestAnimationFrame === 'undefined') {
      return;
    }
    if (this.tracks.size === 0) return;

    this.lastTs = performance.now();
    this.ngZone.runOutsideAngular(() => {
      const tick = (now: number) => {
        if (this.destroyed || this.tracks.size === 0) {
          this.rafId = 0;
          return;
        }
        const dt = Math.min(0.08, Math.max(0, (now - this.lastTs) / 1000));
        this.lastTs = now;

        if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
          for (const track of this.tracks.values()) {
            if (track.paused || track.sat.motion === 'still') continue;
            track.elapsedSec += dt;
            const offset = sampleSatelliteOrbitOffset(
              track.elapsedSec,
              track.sat.pathSeed,
              track.sat.orbitRadius,
              track.sat.orbitSpeed,
              track.sat.motion,
            );
            if (track.elapsedSec - track.lastTrailEmitSec >= TRAIL_SAMPLE_INTERVAL_SEC) {
              track.lastTrailEmitSec = track.elapsedSec;
              track.trail.push({ x: offset.dx, y: offset.dy });
              if (track.trail.length > MAX_TRAIL_POINTS) {
                track.trail.shift();
              }
            }
            this.applyFrame(track, offset.dx, offset.dy, offset.tiltDeg);
          }
        }

        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    });
  }

  private applyFrame(track: OrbitTrackState, dx: number, dy: number, tiltDeg: number): void {
    track.bodyEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${tiltDeg}deg)`;
    if (track.trailEl) {
      if (track.trail.length < 2) {
        track.trailEl.setAttribute('points', '');
      } else {
        const pts = track.trail
          .map((p) => `${(TRAIL_CENTER + p.x).toFixed(1)},${(TRAIL_CENTER + p.y).toFixed(1)}`)
          .join(' ');
        track.trailEl.setAttribute('points', pts);
      }
    }
  }
}
