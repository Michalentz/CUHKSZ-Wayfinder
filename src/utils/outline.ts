import type { XZ } from '../types/geography';
import { densify } from './geometry2d';

/** A polygon ring without the repeated closing point. */
export function openRing(ring: readonly XZ[]): XZ[] {
  const r = ring.slice();
  if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop();
  return r;
}

/** Twice the signed area in x/z (positive = counter-clockwise with x right and z up). */
export function signedArea2(ring: readonly XZ[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    a += x1 * z2 - x2 * z1;
  }
  return a;
}

/**
 * Per-vertex offset directions pointing out of the ring's interior, scaled for a mitred offset
 * (clamped at 2× so sharp corners do not spike).
 */
export function ringOffsets(ring: readonly XZ[]): [number, number][] {
  const n = ring.length;
  const s = signedArea2(ring) >= 0 ? 1 : -1;
  const edge = (i: number): [number, number] => {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % n];
    const l = Math.hypot(x2 - x1, z2 - z1) || 1;
    return [(s * (z2 - z1)) / l, (-s * (x2 - x1)) / l];
  };
  return ring.map((_, i) => {
    const a = edge((i - 1 + n) % n);
    const b = edge(i);
    let x = a[0] + b[0];
    let z = a[1] + b[1];
    const l = Math.hypot(x, z);
    if (l < 1e-6) return b;
    x /= l; z /= l;
    const scale = Math.min(2, 1 / Math.max(0.5, x * b[0] + z * b[1]));
    return [x * scale, z * scale];
  });
}

export interface SkirtBuffers {
  positions: Float32Array;
  /** opacity per vertex */
  alpha: Float32Array;
  indices: Uint32Array;
}

/**
 * Soft contact shading on the ground around footprints: a band from just inside each wall
 * (opacity `strength`) to `width` metres out (opacity 0), draped over the terrain.
 * `outward` says, per ring, whether the open ground lies outside the ring (outer rings) or
 * inside it (courtyards).
 */
export function buildSkirts(
  rings: { ring: readonly XZ[]; outward: boolean }[],
  width: number,
  heightAt: (x: number, z: number) => number,
  lift: number,
  strength = 1,
  step = 6,
): SkirtBuffers {
  const pos: number[] = [];
  const alpha: number[] = [];
  const idx: number[] = [];
  for (const { ring: raw, outward } of rings) {
    const base = openRing(raw);
    if (base.length < 3) continue;
    const ring = openRing(densify([...base, base[0]], step));
    const dirs = ringOffsets(ring);
    const sign = outward ? 1 : -1;
    const start = pos.length / 3;
    ring.forEach(([x, z], i) => {
      const [dx, dz] = dirs[i];
      const ix = x - sign * dx * 0.3, iz = z - sign * dz * 0.3;
      const ox = x + sign * dx * width, oz = z + sign * dz * width;
      pos.push(ix, heightAt(ix, iz) + lift, iz, ox, heightAt(ox, oz) + lift, oz);
      alpha.push(strength, 0);
    });
    for (let i = 0; i < ring.length; i++) {
      const a = start + i * 2;
      const b = start + ((i + 1) % ring.length) * 2;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { positions: new Float32Array(pos), alpha: new Float32Array(alpha), indices: new Uint32Array(idx) };
}

/**
 * A low wall round the edge of a flat roof: outer face, inner face and top, `inset` metres in from
 * the footprint and `thickness` thick. `solidInside` is true for outer rings and false for
 * courtyard rings (the roof lies outside them).
 */
export function buildParapet(
  out: { pos: number[]; nor: number[]; idx: number[] },
  raw: readonly XZ[],
  solidInside: boolean,
  roofY: number,
  { inset = 0.6, thickness = 0.35, height = 0.85 } = {},
): void {
  const ring = openRing(raw);
  if (ring.length < 3) return;
  const dirs = ringOffsets(ring);
  const s = solidInside ? -1 : 1; // direction into the roof
  const n = ring.length;
  const at = (i: number, d: number): [number, number] => [ring[i][0] + s * dirs[i][0] * d, ring[i][1] + s * dirs[i][1] * d];
  const quad = (a: number[], b: number[], c: number[], d: number[], nx: number, ny: number, nz: number) => {
    const k = out.pos.length / 3;
    out.pos.push(...a, ...b, ...c, ...d);
    for (let j = 0; j < 4; j++) out.nor.push(nx, ny, nz);
    out.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const y0 = roofY - 0.05;
  const y1 = roofY + height;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ox1, oz1] = at(i, inset);
    const [ox2, oz2] = at(j, inset);
    const [ix1, iz1] = at(i, inset + thickness);
    const [ix2, iz2] = at(j, inset + thickness);
    // normal of the outer face points away from the roof
    let nx = oz2 - oz1, nz = -(ox2 - ox1);
    const l = Math.hypot(nx, nz) || 1;
    nx /= l; nz /= l;
    const mx = (ox1 + ox2) / 2 - (ix1 + ix2) / 2, mz = (oz1 + oz2) / 2 - (iz1 + iz2) / 2;
    if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; }
    // winding chosen so each face is front-facing along its normal
    const face = (a: number[], b: number[], c: number[], d: number[], fx: number, fy: number, fz: number) => {
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
      if (cx * fx + cy * fy + cz * fz >= 0) quad(a, b, c, d, fx, fy, fz);
      else quad(a, d, c, b, fx, fy, fz);
    };
    face([ox1, y0, oz1], [ox2, y0, oz2], [ox2, y1, oz2], [ox1, y1, oz1], nx, 0, nz);
    face([ix1, y0, iz1], [ix2, y0, iz2], [ix2, y1, iz2], [ix1, y1, iz1], -nx, 0, -nz);
    face([ox1, y1, oz1], [ox2, y1, oz2], [ix2, y1, iz2], [ix1, y1, iz1], 0, 1, 0);
  }
}
