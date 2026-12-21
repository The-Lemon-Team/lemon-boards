/** Pure 3D orthographic sphere math for the 60 FPS Lab Globe renderer. */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
}

export function clampNum(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function latLonToVec3(latDeg: number, lonDeg: number): Vec3 {
  const phi = (latDeg * Math.PI) / 180;
  const theta = (lonDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  return {
    x: cosPhi * Math.sin(theta),
    y: Math.sin(phi),
    z: cosPhi * Math.cos(theta),
  };
}

export function slerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  const dot = clampNum(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1);
  const omega = Math.acos(dot);
  if (omega < 0.001) return a;
  const sinOmega = Math.sin(omega);
  const s1 = Math.sin((1 - t) * omega) / sinOmega;
  const s2 = Math.sin(t * omega) / sinOmega;
  return {
    x: a.x * s1 + b.x * s2,
    y: a.y * s1 + b.y * s2,
    z: a.z * s1 + b.z * s2,
  };
}

/** Pre-subdivides a spherical polygon so horizon wrapping stays smooth and curved. */
export function subdivideGeoPolygon(coords: ReadonlyArray<readonly [number, number]>, maxStepDeg = 6): Vec3[] {
  const out: Vec3[] = [];
  const len = coords.length;
  for (let i = 0; i < len; i++) {
    const [lon1, lat1] = coords[i];
    const [lon2, lat2] = coords[(i + 1) % len];
    const v1 = latLonToVec3(lat1, lon1);
    const v2 = latLonToVec3(lat2, lon2);
    const dot = clampNum(v1.x * v2.x + v1.y * v2.y + v1.z * v2.z, -1, 1);
    const angleDeg = (Math.acos(dot) * 180) / Math.PI;
    const steps = Math.max(1, Math.ceil(angleDeg / maxStepDeg));
    for (let s = 0; s < steps; s++) {
      out.push(s === 0 ? v1 : slerpVec3(v1, v2, s / steps));
    }
  }
  return out;
}

export function projectVec3(
  v: Vec3,
  cx: number,
  cy: number,
  r: number,
  cosY: number,
  sinY: number,
  cosX: number,
  sinX: number,
): ProjectedPoint {
  const x1 = v.x * cosY + v.z * sinY;
  const z1 = -v.x * sinY + v.z * cosY;
  const y2 = v.y * cosX - z1 * sinX;
  const z2 = v.y * sinX + z1 * cosX;
  return {
    x: cx + x1 * r,
    y: cy - y2 * r,
    z: z2,
    nx: x1,
    ny: -y2,
  };
}

/** Exact inverse orthographic projection from screen coordinates to geographic lat/lon. */
export function screenToLatLon(
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  r: number,
  rotLon: number,
  rotLat: number,
): { lat: number; lon: number } | null {
  if (r <= 0) return null;
  const x1 = (sx - cx) / r;
  const y2 = (cy - sy) / r;
  const d2 = x1 * x1 + y2 * y2;
  if (d2 > 1) return null;
  const z2 = Math.sqrt(Math.max(0, 1 - d2));

  const cosX = Math.cos(rotLat);
  const sinX = Math.sin(rotLat);
  const vy = y2 * cosX + z2 * sinX;
  const z1 = -y2 * sinX + z2 * cosX;

  const cosY = Math.cos(rotLon);
  const sinY = Math.sin(rotLon);
  const vx = x1 * cosY - z1 * sinY;
  const vz = x1 * sinY + z1 * cosY;

  const lat = (Math.asin(clampNum(vy, -1, 1)) * 180) / Math.PI;
  const lon = (Math.atan2(vx, vz) * 180) / Math.PI;
  return {
    lat: Math.round(lat * 1000) / 1000,
    lon: Math.round(lon * 1000) / 1000,
  };
}

export function shortestAngleDelta(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}
