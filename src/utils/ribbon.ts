import type { XZ } from '../types/geography';
import { densify } from './geometry2d';

export interface RibbonInput {
  points: XZ[];
  width: number;
}

export interface RibbonBuffers {
  positions: Float32Array;
  /** u across the ribbon (0 left edge, 1 right edge), v along it in metres */
  uvs: Float32Array;
  indices: Uint32Array;
}

/**
 * Build one merged triangle-strip mesh for many polylines, draped over the terrain.
 * Each polyline is densified so the ribbon follows the ground; joins use a mitre that is
 * clamped so sharp corners do not spike.
 */
export function buildRibbons(lines: RibbonInput[], heightAt: (x: number, z: number) => number, lift: number, step = 4): RibbonBuffers {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const line of lines) {
    const pts = densify(line.points, step);
    if (pts.length < 2) continue;
    const half = line.width / 2;
    const base = pos.length / 3;
    let along = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      let tx = next[0] - prev[0];
      let tz = next[1] - prev[1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      // mitre: scale the offset by 1/cos(half-angle), clamped
      let scale = 1;
      if (i > 0 && i < pts.length - 1) {
        const ax = pts[i][0] - prev[0], az = pts[i][1] - prev[1];
        const al = Math.hypot(ax, az) || 1;
        const cos = (ax / al) * tx + (az / al) * tz;
        scale = Math.min(2, 1 / Math.max(0.5, cos));
      }
      const nx = -tz * half * scale;
      const nz = tx * half * scale;
      const [x, z] = pts[i];
      pos.push(x + nx, heightAt(x + nx, z + nz) + lift, z + nz);
      pos.push(x - nx, heightAt(x - nx, z - nz) + lift, z - nz);
      uv.push(0, along, 1, along);
      if (i > 0) {
        const a = base + (i - 1) * 2;
        const b = base + i * 2;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  return { positions: new Float32Array(pos), uvs: new Float32Array(uv), indices: new Uint32Array(idx) };
}
