import type { SurroundingsData, XZ } from '../types/geography';

export type CoverClass = '.' | 'u' | 'g' | 'f' | 'p' | 'w' | 'c';
type RGB = [number, number, number];

/** Semi-cartoon ground colours for the land cover round the campus (an AI choice, §7.4). */
export const COVER_RGB: Record<CoverClass, RGB> = {
  '.': [0.66, 0.82, 0.55], // unmapped: mostly wooded hills
  f: [0.55, 0.75, 0.47],
  g: [0.72, 0.87, 0.60],
  p: [0.70, 0.86, 0.58], // park: open land with no mapped building (owner, Prompt 18, D43)
  u: [0.91, 0.89, 0.85],
  w: [0.64, 0.82, 0.91],
  c: [0.74, 0.87, 0.63],
};

/** Smooth ground colour from the land-cover grid (bilinear blend of the four nearest cells). */
export function createCoverSampler(cover: SurroundingsData['cover']) {
  const { originX, originZ, step, cols, rows, rows_ } = cover;
  const at = (c: number, r: number): RGB => COVER_RGB[(rows_[r]?.[c] ?? '.') as CoverClass] ?? COVER_RGB['.'];
  const classAt = (x: number, z: number): CoverClass => {
    const c = Math.round((x - originX) / step);
    const r = Math.round((z - originZ) / step);
    return (rows_[r]?.[c] ?? '.') as CoverClass;
  };
  function colourAt(x: number, z: number, out: RGB = [0, 0, 0]): RGB {
    const fc = Math.min(cols - 1, Math.max(0, (x - originX) / step));
    const fr = Math.min(rows - 1, Math.max(0, (z - originZ) / step));
    const c0 = Math.min(cols - 2, Math.floor(fc));
    const r0 = Math.min(rows - 2, Math.floor(fr));
    const tx = fc - c0;
    const tz = fr - r0;
    const a = at(c0, r0), b = at(c0 + 1, r0), c = at(c0, r0 + 1), d = at(c0 + 1, r0 + 1);
    for (let k = 0; k < 3; k++) out[k] = a[k] * (1 - tx) * (1 - tz) + b[k] * tx * (1 - tz) + c[k] * (1 - tx) * tz + d[k] * tx * tz;
    return out;
  }
  return { colourAt, classAt };
}

/** Distance from the frontier centre as a fraction of its radii (1 = on the frontier ellipse). */
export function frontierR(f: SurroundingsData['frontier'], [x, z]: XZ): number {
  return Math.hypot((x - f.centre[0]) / f.radii[0], (z - f.centre[1]) / f.radii[1]);
}

/** How far into the cloud a point is: 0 fully clear, 1 fully clouded. */
export function fogOfWar(f: SurroundingsData['frontier'], p: XZ): number {
  const t = Math.min(1, Math.max(0, (frontierR(f, p) - f.clear) / (f.fogged - f.clear)));
  return t * t * (3 - 2 * t);
}
