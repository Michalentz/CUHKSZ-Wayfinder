import { terrain } from '../../data/campus';
import { surroundings } from '../../data/geography/surroundings';

/** metres between vertices of the surroundings ground mesh */
export const OUTER_RES = 30;

const g = surroundings.terrain;
const width = (g.cols - 1) * g.stepX;
const depth = (g.rows - 1) * g.stepZ;
export const OUTER_NX = Math.round(width / OUTER_RES);
export const OUTER_NZ = Math.round(depth / OUTER_RES);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const vx = (c: number) => g.originX + (c / OUTER_NX) * width;
const vz = (r: number) => g.originZ + (r / OUTER_NZ) * depth;

/**
 * Height of the surroundings ground mesh as drawn: flat triangles between vertices every OUTER_RES m,
 * split as Surroundings splits them (a-d-b and b-d-e). On a rounded hill top it lies a little below
 * the terrain sampler, so anything stood on the sampler there would float.
 */
export function outerMeshHeight(x: number, z: number): number {
  const fc = ((x - g.originX) / width) * OUTER_NX;
  const fr = ((z - g.originZ) / depth) * OUTER_NZ;
  const c = clamp(Math.floor(fc), 0, OUTER_NX - 1);
  const r = clamp(Math.floor(fr), 0, OUTER_NZ - 1);
  const tx = clamp(fc - c, 0, 1);
  const tz = clamp(fr - r, 0, 1);
  const ha = terrain.heightAt(vx(c), vz(r));
  const hb = terrain.heightAt(vx(c + 1), vz(r));
  const hd = terrain.heightAt(vx(c), vz(r + 1));
  if (tx + tz <= 1) return ha + (hb - ha) * tx + (hd - ha) * tz;
  const he = terrain.heightAt(vx(c + 1), vz(r + 1));
  return he + (hd - he) * (1 - tx) + (hb - he) * (1 - tz);
}

/** Where scenery stands round the campus: never above the drawn ground, whichever mesh draws it there. */
export const groundUnderScenery = (x: number, z: number) => Math.min(terrain.heightAt(x, z), outerMeshHeight(x, z));
