import {
  ProjectedPoint,
  Vec3,
  latLonToVec3,
  projectVec3,
  shortestAngleDelta,
  slerpVec3,
} from './globe-math.utils';
import { GlobeArcPair, GlobePinItem } from './globe-notes.utils';
import { GlobeThemePalette } from './globe-themes';
import {
  BACKDROP_STARS,
  CARTOON_BIOME_PATCHES,
  CARTOON_CLOUDS,
  CARTOON_COASTLINES,
  CARTOON_CONTINENTS,
  CARTOON_LANDMARKS,
} from './globe-world-data';
import { CARTOON_COUNTRIES } from './globe-countries-data';
import { GlobeDistrictDef } from './globe-districts-data';

export interface ProjectedGlobePin {
  pin: GlobePinItem;
  x: number;
  y: number;
  steadyX: number;
  steadyY: number;
  baseX: number;
  baseY: number;
  z: number;
  radius: number;
}

interface ArcPolyline {
  points: Array<{ x: number; y: number }>;
}

interface PreparedArc {
  color: string;
  dashed: boolean;
  weight: number;
  backPolylines: ArcPolyline[];
  frontPolylines: ArcPolyline[];
  pulsePoint: { x: number; y: number; layer: 'back' | 'front' } | null;
}

export interface GlobeRenderState {
  width: number;
  height: number;
  dpr: number;
  cx: number;
  cy: number;
  radius: number;
  rotLon: number;
  rotLat: number;
  now: number;
  theme: GlobeThemePalette;
  showClouds: boolean;
  showGraticule: boolean;
  showCountries: boolean;
  pins: readonly GlobePinItem[];
  arcs: readonly GlobeArcPair[];
  activePinId: string | null;
  hoveredPinId: string | null;
  hoveredCountryId: string | null;
  activeCountryId: string | null;
  noteCountryIds: ReadonlySet<string>;
  districts?: readonly GlobeDistrictDef[];
  hoveredDistrictId?: string | null;
  suppressActiveLabel?: boolean;
  pickHover: { sx: number; sy: number; lat: number; lon: number } | null;
}

/** Pure Canvas2D 60 FPS cartoon Earth renderer (runs outside Angular NgZone). */
export class GlobeCanvasRenderer {
  private readonly pinVecCache = new Map<string, Vec3>();
  private readonly pinImageCache = new Map<string, HTMLImageElement | 'loading' | 'error'>();

  private getLoadedPinImage(url: string): HTMLImageElement | null {
    const cached = this.pinImageCache.get(url);
    if (cached === 'loading' || cached === 'error') return null;
    if (cached) {
      return cached.complete && cached.naturalWidth > 0 ? cached : null;
    }
    if (typeof Image === 'undefined') return null;
    this.pinImageCache.set(url, 'loading');
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0) {
        this.pinImageCache.set(url, img);
      } else {
        this.pinImageCache.set(url, 'error');
      }
    };
    img.onerror = () => {
      this.pinImageCache.set(url, 'error');
    };
    img.src = url;
    return null;
  }

  private drawCircularPinPhoto(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    cx: number,
    cy: number,
    r: number,
  ): void {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const sSize = Math.min(iw, ih);
    const sx = iw > sSize ? (iw - sSize) * 0.5 : 0;
    // Upper-biased crop keeps portraits (faces/heads) centered in circular badges.
    const sy = ih > sSize ? (ih - sSize) * 0.16 : 0;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, sx, sy, sSize, sSize, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
  }

  draw(ctx: CanvasRenderingContext2D, state: GlobeRenderState): ProjectedGlobePin[] {
    const { width, height, dpr, cx, cy, radius, rotLon, rotLat, now, theme } = state;
    const cosY = Math.cos(rotLon);
    const sinY = Math.sin(rotLon);
    const cosX = Math.cos(rotLat);
    const sinX = Math.sin(rotLat);

    ctx.save();
    ctx.scale(dpr, dpr);

    this.drawSkyBackdrop(ctx, width, height, cx, cy, radius, now, theme);
    this.drawAtmosphereHalo(ctx, cx, cy, radius, theme);

    const preparedArcs = state.arcs.length > 0 ? this.prepareArcs(state, cosY, sinY, cosX, sinX) : [];
    if (preparedArcs.length > 0) {
      this.drawArcsPass(ctx, preparedArcs, 'back');
    }

    this.drawOceanBase(ctx, cx, cy, radius, theme);

    // Clipped surface layers inside the cartoon Earth sphere
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    if (state.showGraticule) {
      this.drawGraticule(ctx, cx, cy, radius, cosY, sinY, cosX, sinX, theme);
    }
    this.drawContinentsAndCountries(ctx, state, cosY, sinY, cosX, sinX);
    if (!theme.realisticShading) {
      this.drawLandmarks(ctx, cx, cy, radius, cosY, sinY, cosX, sinX, now, theme);
    }
    if (state.showCountries) {
      this.drawCountryLabels(ctx, state, cosY, sinY, cosX, sinX);
    }
    if (state.showClouds) {
      this.drawClouds(ctx, cx, cy, radius, cosY, sinY, cosX, sinX, now, theme);
    }
    this.drawSphereShading(ctx, cx, cy, radius, theme);
    ctx.restore();

    // Crisp rim outline (thin atmospheric edge in realistic mode, bold ink in cartoon mode)
    ctx.strokeStyle = theme.oceanRimStroke;
    ctx.lineWidth = theme.realisticShading ? 1.4 : Math.max(2.2, radius * 0.012);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Front-hemisphere arcs drawn over the globe surface
    if (preparedArcs.length > 0) {
      this.drawArcsPass(ctx, preparedArcs, 'front');
    }

    // Pin-drop crosshair preview when placing/creating a note on the globe
    if (state.pickHover) {
      this.drawPickPreview(ctx, state.pickHover, theme, now);
    }

    // Detailed district portal beacons on the globe surface
    if (state.districts && state.districts.length > 0) {
      this.drawDistrictBeacons(ctx, state, cosY, sinY, cosX, sinX);
    }

    // Cartoon map pins for board notes
    const projected = this.drawPins(ctx, state, cosY, sinY, cosX, sinX);

    ctx.restore();
    return projected;
  }

  private getPinVec(pin: GlobePinItem): Vec3 {
    const key = `${pin.lat.toFixed(4)}:${pin.lon.toFixed(4)}`;
    let vec = this.pinVecCache.get(key);
    if (!vec) {
      vec = latLonToVec3(pin.lat, pin.lon);
      if (this.pinVecCache.size > 500) this.pinVecCache.clear();
      this.pinVecCache.set(key, vec);
    }
    return vec;
  }

  private drawSkyBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cx: number,
    cy: number,
    r: number,
    now: number,
    theme: GlobeThemePalette,
  ): void {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, theme.bgStops[0]);
    bg.addColorStop(0.55, theme.bgStops[1]);
    bg.addColorStop(1, theme.bgStops[2]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle twinkling cartoon stars
    ctx.fillStyle = theme.starColor;
    for (const star of BACKDROP_STARS) {
      const sx = star.xFrac * w;
      const sy = star.yFrac * h;
      const dist = Math.hypot(sx - cx, sy - cy);
      if (dist < r * 1.08) continue;
      const twinkle = 0.45 + 0.55 * Math.sin(now * 0.002 + star.phase);
      ctx.globalAlpha = twinkle;
      if (star.sparkle) {
        const s = star.size * 2.1;
        ctx.beginPath();
        ctx.moveTo(sx, sy - s);
        ctx.quadraticCurveTo(sx, sy, sx + s, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy + s);
        ctx.quadraticCurveTo(sx, sy, sx - s, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy - s);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, star.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    if (theme.realisticShading) return;

    // Playful tiny orbiting lemon-moon outside the Earth in cartoon/pastel/night modes
    const orbitAngle = now * 0.00022 - 0.6;
    const moonX = cx + Math.cos(orbitAngle) * r * 1.32;
    const moonY = cy + Math.sin(orbitAngle) * r * 0.52 - r * 0.28;
    const moonR = Math.max(9, Math.min(18, r * 0.072));
    ctx.save();
    ctx.fillStyle = theme.moonFill;
    ctx.strokeStyle = theme.oceanRimStroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme.moonCrater;
    ctx.beginPath();
    ctx.arc(moonX - moonR * 0.28, moonY - moonR * 0.16, moonR * 0.22, 0, Math.PI * 2);
    ctx.arc(moonX + moonR * 0.3, moonY + moonR * 0.24, moonR * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawAtmosphereHalo(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    theme: GlobeThemePalette,
  ): void {
    const halo = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.24);
    halo.addColorStop(0, theme.haloInner);
    halo.addColorStop(1, theme.haloOuter);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.24, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawOceanBase(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    theme: GlobeThemePalette,
  ): void {
    const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.32, r * 0.08, cx, cy, r);
    grad.addColorStop(0, theme.oceanStops[0]);
    grad.addColorStop(0.58, theme.oceanStops[1]);
    grad.addColorStop(1, theme.oceanStops[2]);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawSphereShading(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    theme: GlobeThemePalette,
  ): void {
    ctx.save();
    if (theme.realisticShading) {
      // Smooth spherical 3D limb darkening & subtle sunlit atmospheric specular
      const shade = ctx.createRadialGradient(
        cx - r * 0.34,
        cy - r * 0.3,
        r * 0.18,
        cx + r * 0.06,
        cy + r * 0.06,
        r * 1.06,
      );
      shade.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      shade.addColorStop(0.55, 'rgba(15, 23, 42, 0)');
      shade.addColorStop(0.84, 'rgba(3, 10, 28, 0.32)');
      shade.addColorStop(1, theme.oceanShadow);
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Inner Rayleigh blue atmospheric rim
      const innerRim = ctx.createRadialGradient(cx, cy, r * 0.84, cx, cy, r);
      innerRim.addColorStop(0, 'rgba(96, 185, 255, 0)');
      innerRim.addColorStop(1, 'rgba(125, 211, 252, 0.28)');
      ctx.fillStyle = innerRim;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Bottom-right curved cartoon shadow crescent
    ctx.fillStyle = theme.oceanShadow;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.arc(cx - r * 0.22, cy - r * 0.18, r * 0.98, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    // Top-left glossy cartoon highlight crescent
    ctx.fillStyle = theme.oceanSpecular;
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.36, cy - r * 0.38, r * 0.24, r * 0.11, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawGraticule(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    cosY: number,
    sinY: number,
    cosX: number,
    sinX: number,
    theme: GlobeThemePalette,
  ): void {
    ctx.save();
    ctx.strokeStyle = theme.graticuleColor;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);

    for (let lat = -60; lat <= 60; lat += 30) {
      ctx.beginPath();
      let started = false;
      for (let lon = -180; lon <= 180; lon += 8) {
        const p = projectVec3(latLonToVec3(lat, lon), cx, cy, r, cosY, sinY, cosX, sinX);
        if (p.z > 0) {
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }

    for (let lon = -180; lon < 180; lon += 30) {
      ctx.beginPath();
      let started = false;
      for (let lat = -84; lat <= 84; lat += 8) {
        const p = projectVec3(latLonToVec3(lat, lon), cx, cy, r, cosY, sinY, cosX, sinX);
        if (p.z > 0) {
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private appendSpherePolygonSubpath(
    ctx: CanvasRenderingContext2D,
    vectors: readonly Vec3[],
    cx: number,
    cy: number,
    r: number,
    cosY: number,
    sinY: number,
    cosX: number,
    sinX: number,
  ): ProjectedPoint[] | null {
    let anyFront = false;
    let allFront = true;
    const pts: ProjectedPoint[] = new Array(vectors.length);
    for (let i = 0; i < vectors.length; i++) {
      const p = projectVec3(vectors[i], cx, cy, r, cosY, sinY, cosX, sinX);
      if (p.z > -0.02) anyFront = true;
      if (p.z < 0) allFront = false;
      pts[i] = p;
    }
    if (!anyFront) return null;

    if (allFront) {
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.closePath();
      return pts;
    }

    const rimR = r + 1.5;
    const start = pts[0];
    if (start.z >= 0) {
      ctx.moveTo(start.x, start.y);
    } else {
      const a0 = Math.atan2(start.ny, start.nx);
      ctx.moveTo(cx + Math.cos(a0) * rimR, cy + Math.sin(a0) * rimR);
    }

    const arcRim = (fromAng: number, toAng: number): void => {
      const d = shortestAngleDelta(toAng, fromAng);
      if (Math.abs(d) > 0.001) {
        ctx.arc(cx, cy, rimR, fromAng, fromAng + d, d < 0);
      }
    };

    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (a.z >= 0 && b.z >= 0) {
        ctx.lineTo(b.x, b.y);
      } else if (a.z >= 0 && b.z < 0) {
        const t = a.z / (a.z - b.z);
        const angCross = Math.atan2(a.ny + (b.ny - a.ny) * t, a.nx + (b.nx - a.nx) * t);
        ctx.lineTo(cx + Math.cos(angCross) * rimR, cy + Math.sin(angCross) * rimR);
        arcRim(angCross, Math.atan2(b.ny, b.nx));
      } else if (a.z < 0 && b.z < 0) {
        arcRim(Math.atan2(a.ny, a.nx), Math.atan2(b.ny, b.nx));
      } else {
        const t = a.z / (a.z - b.z);
        const angCross = Math.atan2(a.ny + (b.ny - a.ny) * t, a.nx + (b.nx - a.nx) * t);
        arcRim(Math.atan2(a.ny, a.nx), angCross);
        ctx.lineTo(b.x, b.y);
      }
    }
    ctx.closePath();
    return pts;
  }

  private strokeVisibleCoastline(
    ctx: CanvasRenderingContext2D,
    pts: readonly ProjectedPoint[],
  ): void {
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= pts.length; i++) {
      const p = pts[i % pts.length];
      if (p.z > 0.02) {
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else {
          ctx.lineTo(p.x, p.y);
        }
      } else {
        started = false;
      }
    }
    ctx.stroke();
  }

  private drawContinentsAndCountries(
    ctx: CanvasRenderingContext2D,
    state: GlobeRenderState,
    cosY: number,
    sinY: number,
    cosX: number,
    sinX: number,
  ): void {
    const { cx, cy, radius: r, theme } = state;
    const visibleCoastlines: ProjectedPoint[][] = [];

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. Coastal beach halo from unbroken outer coastlines (avoids internal Ural split)
    ctx.strokeStyle = theme.coastGlow;
    ctx.lineWidth = Math.max(4, r * 0.026);
    for (const coast of CARTOON_COASTLINES) {
      let anyFront = false;
      const pts: ProjectedPoint[] = new Array(coast.length);
      for (let i = 0; i < coast.length; i++) {
        const p = projectVec3(coast[i], cx, cy, r, cosY, sinY, cosX, sinX);
        if (p.z > 0.02) anyFront = true;
        pts[i] = p;
      }
      if (!anyFront) continue;
      visibleCoastlines.push(pts);
      this.strokeVisibleCoastline(ctx, pts);
    }

    // 2. Base continent fills
    let hasVisibleLand = false;
    for (const cont of CARTOON_CONTINENTS) {
      ctx.beginPath();
      const pts = this.appendSpherePolygonSubpath(ctx, cont.vectors, cx, cy, r, cosY, sinY, cosX, sinX);
      if (!pts) continue;
      hasVisibleLand = true;
      ctx.fillStyle = theme.biomes[cont.biome];
      ctx.fill();
    }

    // 3. Clip strictly to continent silhouettes so country fills/borders never bleed into the ocean
    if (hasVisibleLand) {
      ctx.save();
      ctx.beginPath();
      for (const cont of CARTOON_CONTINENTS) {
        this.appendSpherePolygonSubpath(ctx, cont.vectors, cx, cy, r, cosY, sinY, cosX, sinX);
      }
      ctx.clip();

      if (state.showCountries) {
        this.drawCountriesInsideLand(ctx, state, cosY, sinY, cosX, sinX);
        if (theme.realisticShading) {
          this.drawBiomePatches(ctx, cx, cy, r, cosY, sinY, cosX, sinX, theme, 0.28);
        }
      } else {
        this.drawBiomePatches(ctx, cx, cy, r, cosY, sinY, cosX, sinX, theme, 0.72);
      }
      ctx.restore();
    }

    // 4. Outer coastline on top of country fills
    ctx.strokeStyle = theme.coastStroke;
    ctx.lineWidth = theme.realisticShading ? 1.05 : Math.max(1.5, r * 0.0085);
    for (const pts of visibleCoastlines) {
      this.strokeVisibleCoastline(ctx, pts);
    }
    ctx.restore();
  }

  private drawCountriesInsideLand(
    ctx: CanvasRenderingContext2D,
    state: GlobeRenderState,
    cosY: number,
    sinY: number,
    cosX: number,
    sinX: number,
  ): void {
    const { cx, cy, radius: r, theme, hoveredCountryId, activeCountryId, noteCountryIds } = state;

    for (const country of CARTOON_COUNTRIES) {
      ctx.beginPath();
      const pts = this.appendSpherePolygonSubpath(ctx, country.vectors, cx, cy, r, cosY, sinY, cosX, sinX);
      if (!pts) continue;

      const isActive = country.id === activeCountryId;
      const isHovered = country.id === hoveredCountryId;
      const hasNotes = noteCountryIds.has(country.id);

      // Distinct cartoon country tint
      ctx.fillStyle = theme.countryPalette[country.colorIndex % theme.countryPalette.length];
      ctx.fill();

      // Highlight countries containing notes, hovered, or selected
      if (isActive) {
        ctx.fillStyle = theme.countryActiveFill;
        ctx.fill();
      } else if (isHovered) {
        ctx.fillStyle = theme.countryHoverFill;
        ctx.fill();
      } else if (hasNotes) {
        ctx.fillStyle = theme.countryNoteFill;
        ctx.fill();
      }

      // Internal border (fine solid geopolitical border in realistic mode, dashed in cartoon mode)
      ctx.save();
      ctx.strokeStyle = isActive || isHovered ? theme.countryActiveBorder : theme.countryBorder;
      ctx.lineWidth = isActive ? 2.0 : isHovered ? 1.6 : theme.realisticShading ? 0.85 : 1.05;
      ctx.setLineDash(isActive || isHovered || theme.realisticShading ? [] : [4, 3]);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawCountryLabels(
    ctx: CanvasRenderingContext2D,
    state: GlobeRenderState,
    cosY: number,
    sinY: number,
    cosX: number,
    sinX: number,
  ): void {
    const { cx, cy, radius: r, theme, hoveredCountryId, activeCountryId, noteCountryIds } = state;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const country of CARTOON_COUNTRIES) {
      const isHighlighted =
        country.id === hoveredCountryId ||
        country.id === activeCountryId ||
        noteCountryIds.has(country.id);
      if (!isHighlighted) continue;

      const p = projectVec3(country.centerVec, cx, cy, r, cosY, sinY, cosX, sinX);
      if (p.z < 0.25) continue;

      const isFocus = country.id === hoveredCountryId || country.id === activeCountryId;
      ctx.font = `${isFocus ? 800 : 700} ${isFocus ? 11 : 10}px Inter, system-ui, sans-serif`;
      ctx.globalAlpha = Math.min(1, (p.z - 0.22) / 0.3);
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = theme.countryLabelHalo;
      ctx.strokeText(country.name, p.x, p.y);
      ctx.fillStyle = theme.countryLabelInk;
      ctx.fillText(country.name, p.x, p.y);
    }
    ctx.restore();
  }

  private drawBiomePatches(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    cosY: number,
    sinY: number,
    cosX: number,
    sinX: number,
    theme: GlobeThemePalette,
    alpha = 0.72,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    for (const patch of CARTOON_BIOME_PATCHES) {
      ctx.beginPath();
      const pts = this.appendSpherePolygonSubpath(ctx, patch.vectors, cx, cy, r, cosY, sinY, cosX, sinX);
      if (!pts) continue;
      ctx.fillStyle = theme.biomes[patch.biome];
      ctx.fill();
    }
    ctx.restore();
  }

  private drawLandmarks(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    cosY: number,
    sinY: number,
    cosX: number,
    sinX: number,
    now: number,
    theme: GlobeThemePalette,
  ): void {
    const unit = Math.max(5.5, r * 0.036);
    ctx.save();
    for (const lm of CARTOON_LANDMARKS) {
      const p = projectVec3(lm.vec, cx, cy, r, cosY, sinY, cosX, sinX);
      if (p.z < 0.24) continue;
      const vis = Math.min(1, (p.z - 0.24) / 0.35);
      const s = unit * lm.scale * (0.72 + 0.28 * p.z);
      ctx.globalAlpha = vis;

      if (lm.kind === 'mountain') {
        // Cartoon triangle peak + white snow cap
        ctx.fillStyle = theme.mountainRock;
        ctx.strokeStyle = theme.coastStroke;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s * 0.95);
        ctx.lineTo(p.x + s * 0.85, p.y + s * 0.35);
        ctx.lineTo(p.x - s * 0.85, p.y + s * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.mountainSnow;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s * 0.95);
        ctx.lineTo(p.x + s * 0.34, p.y - s * 0.42);
        ctx.lineTo(p.x + s * 0.08, p.y - s * 0.52);
        ctx.lineTo(p.x - s * 0.12, p.y - s * 0.38);
        ctx.lineTo(p.x - s * 0.34, p.y - s * 0.44);
        ctx.closePath();
        ctx.fill();
      } else if (lm.kind === 'tree') {
        ctx.fillStyle = theme.treeTrunk;
        ctx.fillRect(p.x - s * 0.14, p.y - s * 0.05, s * 0.28, s * 0.45);
        ctx.fillStyle = theme.treeCrown;
        ctx.strokeStyle = theme.coastStroke;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y - s * 0.28, s * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Gentle cartoon ocean wave ripple
        const drift = Math.sin(now * 0.002 + lm.vec.x * 8) * 2.5;
        ctx.strokeStyle = theme.waveColor;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - s * 0.7 + drift, p.y);
        ctx.quadraticCurveTo(p.x - s * 0.35 + drift, p.y - s * 0.28, p.x + drift, p.y);
        ctx.quadraticCurveTo(p.x + s * 0.35 + drift, p.y + s * 0.28, p.x + s * 0.7 + drift, p.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawClouds(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    cosY: number,
    sinY: number,
    cosX: number,
    sinX: number,
    now: number,
    theme: GlobeThemePalette,
  ): void {
    const scaleFactor = Math.max(0.65, r / 240);
    ctx.save();
    for (const cloud of CARTOON_CLOUDS) {
      const driftingLon = ((cloud.lon + now * cloud.speed) % 360) - 180;
      const baseVec = latLonToVec3(cloud.lat, driftingLon);
      const shadowP = projectVec3(baseVec, cx, cy, r, cosY, sinY, cosX, sinX);
      if (shadowP.z < 0.12) continue;

      const elevVec = { x: baseVec.x * 1.045, y: baseVec.y * 1.045, z: baseVec.z * 1.045 };
      const cloudP = projectVec3(elevVec, cx, cy, r, cosY, sinY, cosX, sinX);
      const alpha = Math.min(1, (shadowP.z - 0.12) / 0.35);
      const s = cloud.size * scaleFactor * (0.75 + 0.25 * shadowP.z);

      // Soft shadow on surface
      ctx.globalAlpha = alpha;
      ctx.fillStyle = theme.cloudShadow;
      ctx.beginPath();
      for (const puff of cloud.puffs) {
        ctx.moveTo(shadowP.x + puff.dx * s + puff.r * s, shadowP.y + puff.dy * s + 4 * s);
        ctx.arc(shadowP.x + puff.dx * s, shadowP.y + puff.dy * s + 4 * s, puff.r * s, 0, Math.PI * 2);
      }
      ctx.fill();

      // Fluffy white cartoon cloud puffs
      ctx.fillStyle = theme.cloudFill;
      ctx.beginPath();
      for (const puff of cloud.puffs) {
        ctx.moveTo(cloudP.x + puff.dx * s + puff.r * s, cloudP.y + puff.dy * s);
        ctx.arc(cloudP.x + puff.dx * s, cloudP.y + puff.dy * s, puff.r * s, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  private prepareArcs(
    state: GlobeRenderState,
    cosY: number,
    sinY: number,
    cosX: number,
    sinX: number,
  ): PreparedArc[] {
    const { cx, cy, radius, now, theme } = state;
    const pulsePhase = (now * 0.00038) % 1;
    const steps = 48;
    const out: PreparedArc[] = [];

    for (const arc of state.arcs) {
      const v1 = this.getPinVec(arc.from);
      const v2 = this.getPinVec(arc.to);
      const pStart = projectVec3(v1, cx, cy, radius, cosY, sinY, cosX, sinX);
      const pEnd = projectVec3(v2, cx, cy, radius, cosY, sinY, cosX, sinX);

      // Hide arcs when both endpoints are behind the Earth so orphan loops never poke out
      if (pStart.z <= 0.02 && pEnd.z <= 0.02) continue;

      const dot = Math.max(-1, Math.min(1, v1.x * v2.x + v1.y * v2.y + v1.z * v2.z));
      const omega = Math.acos(dot);
      const lift = 0.09 + (omega / Math.PI) * 0.16;

      const sampled: ProjectedPoint[] = new Array(steps + 1);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const interp = slerpVec3(v1, v2, t);
        const elevation = 1 + Math.sin(t * Math.PI) * lift;
        sampled[s] = projectVec3(
          { x: interp.x * elevation, y: interp.y * elevation, z: interp.z * elevation },
          cx,
          cy,
          radius,
          cosY,
          sinY,
          cosX,
          sinX,
        );
      }

      const backPolylines: ArcPolyline[] = [];
      const frontPolylines: ArcPolyline[] = [];
      let currentLayer: 'back' | 'front' = sampled[0].z >= 0 ? 'front' : 'back';
      let currentPts: Array<{ x: number; y: number }> = [{ x: sampled[0].x, y: sampled[0].y }];

      for (let i = 1; i < sampled.length; i++) {
        const prev = sampled[i - 1];
        const curr = sampled[i];
        const nextLayer: 'back' | 'front' = curr.z >= 0 ? 'front' : 'back';
        if (nextLayer === currentLayer) {
          currentPts.push({ x: curr.x, y: curr.y });
        } else {
          // Exact z = 0 crossing so front and back segments join seamlessly around the limb
          const alpha = prev.z / (prev.z - curr.z);
          const cross = {
            x: prev.x + (curr.x - prev.x) * alpha,
            y: prev.y + (curr.y - prev.y) * alpha,
          };
          currentPts.push(cross);
          (currentLayer === 'front' ? frontPolylines : backPolylines).push({ points: currentPts });
          currentLayer = nextLayer;
          currentPts = [cross, { x: curr.x, y: curr.y }];
        }
      }
      if (currentPts.length >= 2) {
        (currentLayer === 'front' ? frontPolylines : backPolylines).push({ points: currentPts });
      }

      const pulseVec = slerpVec3(v1, v2, pulsePhase);
      const pulseElev = 1 + Math.sin(pulsePhase * Math.PI) * lift;
      const pPulse = projectVec3(
        { x: pulseVec.x * pulseElev, y: pulseVec.y * pulseElev, z: pulseVec.z * pulseElev },
        cx,
        cy,
        radius,
        cosY,
        sinY,
        cosX,
        sinX,
      );

      out.push({
        color: arc.color || theme.arcFallback,
        dashed: arc.dashed,
        weight: arc.weight ?? 1,
        backPolylines,
        frontPolylines,
        pulsePoint: { x: pPulse.x, y: pPulse.y, layer: pPulse.z >= 0 ? 'front' : 'back' },
      });
    }
    return out;
  }

  private drawArcsPass(
    ctx: CanvasRenderingContext2D,
    arcs: readonly PreparedArc[],
    layer: 'back' | 'front',
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const arc of arcs) {
      const polylines = layer === 'front' ? arc.frontPolylines : arc.backPolylines;
      if (polylines.length > 0) {
        ctx.strokeStyle = arc.color;
        ctx.globalAlpha = (layer === 'front' ? 0.76 : 0.44) * arc.weight;
        ctx.lineWidth = (arc.dashed ? 2 : 1.85) * (0.75 + 0.35 * arc.weight);
        ctx.setLineDash(arc.dashed ? [6, 5] : []);
        ctx.beginPath();
        for (const poly of polylines) {
          ctx.moveTo(poly.points[0].x, poly.points[0].y);
          for (let i = 1; i < poly.points.length; i++) {
            ctx.lineTo(poly.points[i].x, poly.points[i].y);
          }
        }
        ctx.stroke();
      }

      if (arc.pulsePoint && arc.pulsePoint.layer === layer && arc.weight >= 0.65) {
        ctx.setLineDash([]);
        ctx.globalAlpha = (layer === 'front' ? 1 : 0.72) * arc.weight;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = arc.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(arc.pulsePoint.x, arc.pulsePoint.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawPickPreview(
    ctx: CanvasRenderingContext2D,
    pick: { sx: number; sy: number; lat: number; lon: number },
    theme: GlobeThemePalette,
    now: number,
  ): void {
    const pulse = (now * 0.0025) % 1;
    ctx.save();
    ctx.strokeStyle = theme.arcFallback;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.9 - pulse * 0.6;
    ctx.beginPath();
    ctx.arc(pick.sx, pick.sy, 8 + pulse * 14, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pick.sx, pick.sy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawPins(
    ctx: CanvasRenderingContext2D,
    state: GlobeRenderState,
    cosY: number,
    sinY: number,
    cosX: number,
    sinX: number,
  ): ProjectedGlobePin[] {
    const { cx, cy, radius, now, theme, activePinId, hoveredPinId } = state;
    const rawVisible: Array<{
      pin: GlobePinItem;
      base: ProjectedPoint;
      headX: number;
      headY: number;
      steadyX: number;
      steadyY: number;
      isActive: boolean;
      isHovered: boolean;
    }> = [];

    const compactMode = state.pins.length > 20 || theme.realisticShading;
    const pulse = (now * 0.0018) % 1;
    for (const pin of state.pins) {
      const vec = this.getPinVec(pin);
      const base = projectVec3(vec, cx, cy, radius, cosY, sinY, cosX, sinX);
      if (base.z <= 0.04) continue;

      const isActive = pin.id === activePinId;
      const isHovered = pin.id === hoveredPinId;
      const hasPhotoIcon = Boolean(pin.pinIconUrl);
      const expanded = !compactMode || isActive || isHovered || hasPhotoIcon;
      const bounce = isActive ? Math.abs(Math.sin(now * 0.0045)) * 5 : isHovered ? 3 : 0;
      const baseStem = expanded ? (isActive ? 22 : isHovered ? 19 : 16) : 0;
      const stem = baseStem + bounce;
      const steadyX = base.x + base.nx * baseStem * 0.55;
      const steadyY = base.y + base.ny * baseStem * 0.55 - baseStem * 0.62;
      const headX = base.x + base.nx * stem * 0.55;
      const headY = base.y + base.ny * stem * 0.55 - stem * 0.62;
      rawVisible.push({ pin, base, headX, headY, steadyX, steadyY, isActive, isHovered });
    }

    // Painter's sort: back-to-front, with hovered & active always on top
    rawVisible.sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? 1 : -1;
      if (a.isHovered !== b.isHovered) return a.isHovered ? 1 : -1;
      return a.base.z - b.base.z;
    });

    const projected: ProjectedGlobePin[] = [];
    ctx.save();
    for (const item of rawVisible) {
      const { pin, base, headX, headY, steadyX, steadyY, isActive, isHovered } = item;
      const hasPhotoIcon = Boolean(pin.pinIconUrl);
      const expanded = !compactMode || isActive || isHovered || hasPhotoIcon;
      if (!expanded) {
        const dotR = 4.6;
        projected.push({
          pin,
          x: base.x,
          y: base.y,
          steadyX: base.x,
          steadyY: base.y,
          baseX: base.x,
          baseY: base.y,
          z: base.z,
          radius: 11,
        });
        ctx.fillStyle = pin.color;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.arc(base.x, base.y, dotR * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.94;
        ctx.fillStyle = pin.color;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(base.x, base.y, dotR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.globalAlpha = 1;
        continue;
      }

      const pinPhoto = pin.pinIconUrl ? this.getLoadedPinImage(pin.pinIconUrl) : null;
      const headR = hasPhotoIcon
        ? (isActive ? 21 : isHovered ? 18 : 14.5)
        : (isActive ? 15 : isHovered ? 13.5 : 11.5);

      projected.push({
        pin,
        x: headX,
        y: headY,
        steadyX,
        steadyY,
        baseX: base.x,
        baseY: base.y,
        z: base.z,
        radius: headR + 6,
      });

      // Pulsing cartoon ripple at pin anchor on the globe surface
      if (isActive || isHovered) {
        ctx.strokeStyle = pin.color;
        ctx.lineWidth = isActive ? 2.2 : 1.5;
        ctx.globalAlpha = (1 - pulse) * 0.85;
        ctx.beginPath();
        ctx.arc(base.x, base.y, 4 + pulse * (isActive ? 22 : 14), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Ground shadow dot
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath();
      ctx.ellipse(base.x, base.y, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pin stem
      ctx.strokeStyle = theme.oceanRimStroke;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(headX, headY);
      ctx.stroke();

      // Cartoon lollipop pin head
      ctx.fillStyle = isActive ? '#ffffff' : pin.accentBg;
      ctx.strokeStyle = pin.color;
      ctx.lineWidth = isActive ? 3.2 : 2.5;
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Outer ink ring for crisp cartoon look
      ctx.strokeStyle = theme.oceanRimStroke;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(headX, headY, headR + 1.4, 0, Math.PI * 2);
      ctx.stroke();

      if (pinPhoto) {
        this.drawCircularPinPhoto(ctx, pinPhoto, headX, headY, headR - 1.5);
        if (isActive || isHovered) {
          const badgeR = 7.5;
          const bx = headX + headR * 0.68;
          const by = headY + headR * 0.68;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = pin.color;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.font = '10px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pin.emoji, bx, by + 0.5);
        }
      } else {
        // Emoji / icon inside pin head
        ctx.font = `${isActive ? 14 : 12}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pin.emoji, headX, headY + 0.5);
      }

      // Pill badge for hovered pin (or active pin when no anchored popup is attached)
      if (isHovered || (isActive && !state.suppressActiveLabel)) {
        this.drawPinLabel(ctx, headX, headY - headR - 14, pin.placeLabel, theme);
      }
    }
    ctx.restore();
    return projected;
  }

  private drawPinLabel(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    theme: GlobeThemePalette,
  ): void {
    ctx.save();
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    const label = text.length > 24 ? `${text.slice(0, 23)}…` : text;
    const padX = 8;
    const tw = ctx.measureText(label).width;
    const boxW = tw + padX * 2;
    const boxH = 22;
    const rx = x - boxW / 2;
    const ry = y - boxH / 2;

    ctx.fillStyle = theme.labelBg;
    ctx.strokeStyle = theme.labelBorder;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(rx, ry, boxW, boxH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme.labelInk;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 0.5);
    ctx.restore();
  }

  private drawDistrictBeacons(
    ctx: CanvasRenderingContext2D,
    state: GlobeRenderState,
    cosY: number,
    sinY: number,
    cosX: number,
    sinX: number,
  ): void {
    const { cx, cy, radius, now, theme, districts = [], hoveredDistrictId } = state;
    const pulse = (now * 0.0016) % 1;
    ctx.save();

    for (const d of districts) {
      const vec = latLonToVec3(d.center.lat, d.center.lon);
      const p = projectVec3(vec, cx, cy, radius, cosY, sinY, cosX, sinX);
      if (p.z <= 0.08) continue;

      const isReady = d.status === 'ready';
      const isHovered = d.id === hoveredDistrictId;
      const alpha = Math.min(1, (p.z - 0.08) / 0.25);
      const size = isHovered ? 13 : isReady ? 10.5 : 8;

      ctx.globalAlpha = isReady ? alpha : alpha * 0.72;

      // Pulsing ring for ready districts
      if (isReady) {
        ctx.strokeStyle = d.accentColor;
        ctx.lineWidth = isHovered ? 2.2 : 1.6;
        ctx.globalAlpha = alpha * (1 - pulse) * 0.85;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size + 2 + pulse * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = alpha;
      }

      // Isometric diamond beacon
      ctx.fillStyle = isReady ? '#fef9c3' : 'rgba(255, 255, 255, 0.82)';
      ctx.strokeStyle = isReady ? d.accentColor : theme.oceanRimStroke;
      ctx.lineWidth = isHovered ? 2.6 : 1.8;
      ctx.setLineDash(isReady ? [] : [3, 2]);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - size);
      ctx.lineTo(p.x + size * 1.15, p.y);
      ctx.lineTo(p.x, p.y + size);
      ctx.lineTo(p.x - size * 1.15, p.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = `${isReady ? 11 : 9.5}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.emoji, p.x, p.y + 0.5);

      if (isHovered || (isReady && p.z > 0.72)) {
        const tag = isReady ? `${d.name} · 2.5D` : `${d.name} · эскиз`;
        this.drawPinLabel(ctx, p.x, p.y - size - 13, tag, theme);
      }
    }

    ctx.restore();
  }
}
