import type { ReliefGrid, TerrainGrid, XZ } from '../types/geography';
import { densify, distanceToPolygonEdge, pointInPolygon } from '../utils/geometry2d';

export interface TerrainSampler {
  /** Ground height (metres, after exaggeration) at local x/z. Clamped at the grid edge. */
  heightAt(x: number, z: number): number;
  grid: TerrainGrid;
  exaggeration: number;
}

/** Bilinear sampler over the smoothed SRTM grid. */
export function createTerrainSampler(grid: TerrainGrid, exaggeration = 1): TerrainSampler {
  const { originX, originZ, stepX, stepZ, cols, rows, heights } = grid;
  const at = (c: number, r: number) => heights[r * cols + c];
  function heightAt(x: number, z: number): number {
    const fc = Math.min(cols - 1, Math.max(0, (x - originX) / stepX));
    const fr = Math.min(rows - 1, Math.max(0, (z - originZ) / stepZ));
    const c0 = Math.min(cols - 2, Math.floor(fc));
    const r0 = Math.min(rows - 2, Math.floor(fr));
    const tx = fc - c0;
    const tz = fr - r0;
    const h =
      at(c0, r0) * (1 - tx) * (1 - tz) + at(c0 + 1, r0) * tx * (1 - tz) + at(c0, r0 + 1) * (1 - tx) * tz + at(c0 + 1, r0 + 1) * tx * tz;
    return h * exaggeration;
  }
  return { heightAt, grid, exaggeration };
}

/**
 * The campus grid, handing over to a coarser grid of the surroundings over the last `blendM`
 * metres of the campus grid. At least `blendM` inside its edge the campus grid is used unchanged.
 */
export function blendSamplers(inner: TerrainSampler, outer: TerrainSampler, blendM: number): TerrainSampler {
  const g = inner.grid;
  const x1 = g.originX + (g.cols - 1) * g.stepX;
  const z1 = g.originZ + (g.rows - 1) * g.stepZ;
  function heightAt(x: number, z: number): number {
    const d = Math.min(x - g.originX, x1 - x, z - g.originZ, z1 - z);
    if (d >= blendM) return inner.heightAt(x, z);
    if (d <= 0) return outer.heightAt(x, z);
    const t = d / blendM;
    const k = t * t * (3 - 2 * t);
    return inner.heightAt(x, z) * k + outer.heightAt(x, z) * (1 - k);
  }
  return { heightAt, grid: g, exaggeration: inner.exaggeration };
}

const level = (code: number) => (code <= 57 ? code - 48 : code - 87) / 35; // '0'-'9', 'a'-'z'

/** The relief mask at a point: 0 at the campus, 1 well away from it (and outside the grid). */
export function reliefMask(relief: ReliefGrid, x: number, z: number): number {
  const { originX, originZ, step, cols, rows, mask } = relief;
  const fc = (x - originX) / step;
  const fr = (z - originZ) / step;
  if (fc < 0 || fr < 0 || fc > cols - 1 || fr > rows - 1) return 1;
  const c0 = Math.min(cols - 2, Math.floor(fc));
  const r0 = Math.min(rows - 2, Math.floor(fr));
  const tx = fc - c0;
  const tz = fr - r0;
  const a = level(mask[r0].charCodeAt(c0)), b = level(mask[r0].charCodeAt(c0 + 1));
  const c = level(mask[r0 + 1].charCodeAt(c0)), d = level(mask[r0 + 1].charCodeAt(c0 + 1));
  return a * (1 - tx) * (1 - tz) + b * tx * (1 - tz) + c * (1 - tx) * tz + d * tx * tz;
}

/**
 * The hills drawn taller away from the campus (owner, Prompt 14, D33): a height h above the campus
 * base becomes h * (1 + (factor - 1) * mask * smoothstep(lowM, highM, h)). At the campus and along
 * its roads the mask is 0, so buildings, roads, buses and paths keep their measured heights.
 */
export function withRelief(base: TerrainSampler, relief: ReliefGrid): TerrainSampler {
  const { factor, lowM, highM } = relief;
  function heightAt(x: number, z: number): number {
    const h = base.heightAt(x, z);
    if (h <= lowM) return h;
    const m = reliefMask(relief, x, z);
    if (m <= 0) return h;
    const t = Math.min(1, (h - lowM) / (highM - lowM));
    return h * (1 + (factor - 1) * m * t * t * (3 - 2 * t));
  }
  return { heightAt, grid: base.grid, exaggeration: base.exaggeration };
}

export interface Flat {
  polygon: readonly XZ[];
  /** ground height inside (rendered metres) */
  level: number;
  /** the ground eases back to its own shape over this distance outside */
  blendM: number;
  box: [number, number, number, number];
}

/** Sports pitches are level: each at the mean height of its outline (AI choice, D35). */
export function flatsFor(polygons: readonly (readonly XZ[])[], base: TerrainSampler, blendM = 12): Flat[] {
  return polygons.map((polygon) => {
    const ring = densify([...polygon, polygon[0]], 8);
    const level = ring.reduce((a, [x, z]) => a + base.heightAt(x, z), 0) / ring.length;
    const xs = polygon.map((p) => p[0]), zs = polygon.map((p) => p[1]);
    return { polygon, level, blendM, box: [Math.min(...xs) - blendM, Math.max(...xs) + blendM, Math.min(...zs) - blendM, Math.max(...zs) + blendM] };
  });
}

/** The ground with the sports pitches levelled. */
export function withFlats(base: TerrainSampler, flats: readonly Flat[]): TerrainSampler {
  function heightAt(x: number, z: number): number {
    // on a pitch: its level (side-by-side courts each stay flat); near one: blend from the nearest
    let near: Flat | null = null;
    let nearD = Infinity;
    for (const f of flats) {
      const [x0, x1, z0, z1] = f.box;
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      if (pointInPolygon(x, z, f.polygon)) return f.level;
      const d = distanceToPolygonEdge(x, z, f.polygon);
      if (d < f.blendM && d < nearD) {
        near = f;
        nearD = d;
      }
    }
    const h = base.heightAt(x, z);
    if (!near) return h;
    const t = nearD / near.blendM;
    return near.level + (h - near.level) * t * t * (3 - 2 * t);
  }
  return { heightAt, grid: base.grid, exaggeration: base.exaggeration };
}
