import { describe, expect, it } from 'vitest';
import type { XZ } from '../types/geography';
import { pointInPolygon } from './geometry2d';
import { buildParapet, buildSkirts, openRing, ringOffsets, signedArea2 } from './outline';

const square: XZ[] = [[0, 0], [10, 0], [10, 10], [0, 10]];

describe('footprint outlines', () => {
  it('drops a repeated closing point', () => {
    expect(openRing([...square, [0, 0]])).toEqual(square);
  });

  it('offsets corners outwards whichever way the ring winds', () => {
    for (const ring of [square, [...square].reverse()]) {
      expect(Math.abs(signedArea2(ring))).toBeCloseTo(200);
      ringOffsets(ring).forEach(([dx, dz], i) => {
        const [x, z] = ring[i];
        // a mitred corner moves 1 m out along both axes
        expect(Math.abs(dx)).toBeCloseTo(1);
        expect(Math.abs(dz)).toBeCloseTo(1);
        expect(pointInPolygon(x + dx, z + dz, ring)).toBe(false);
        expect(pointInPolygon(x - dx * 0.5, z - dz * 0.5, ring)).toBe(true);
      });
    }
  });

  it('builds a contact-shade band from the wall (opaque) to open ground (clear)', () => {
    const { positions, alpha, indices } = buildSkirts([{ ring: square, outward: true }], 3, () => 2, 0.4, 0.5, 100);
    expect(positions.length / 3).toBe(8);
    expect(indices.length).toBe(4 * 6);
    for (let v = 0; v < 8; v++) {
      const x = positions[v * 3], z = positions[v * 3 + 2];
      expect(positions[v * 3 + 1]).toBeCloseTo(2.4);
      if (v % 2 === 0) {
        expect(alpha[v]).toBe(0.5);
        expect(pointInPolygon(x, z, square)).toBe(true); // tucked just under the wall
      } else {
        expect(alpha[v]).toBe(0);
        expect(pointInPolygon(x, z, square)).toBe(false);
      }
    }
    // a courtyard band goes into the courtyard
    const court = buildSkirts([{ ring: square, outward: false }], 3, () => 0, 0, 1, 100);
    expect(pointInPolygon(court.positions[3], court.positions[5], square)).toBe(true);
  });

  it('builds a parapet on the roof, inside the footprint, with front faces along their normals', () => {
    const out = { pos: [] as number[], nor: [] as number[], idx: [] as number[] };
    buildParapet(out, square, true, 20);
    expect(out.idx.length).toBe(4 * 3 * 6);
    for (let v = 0; v < out.pos.length / 3; v++) {
      expect(pointInPolygon(out.pos[v * 3], out.pos[v * 3 + 2], square)).toBe(true);
      expect(out.pos[v * 3 + 1]).toBeGreaterThan(19.9);
    }
    for (let t = 0; t < out.idx.length; t += 3) {
      const [a, b, c] = [out.idx[t], out.idx[t + 1], out.idx[t + 2]].map((k) => out.pos.slice(k * 3, k * 3 + 3));
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const k = out.idx[t] * 3;
      expect(n[0] * out.nor[k] + n[1] * out.nor[k + 1] + n[2] * out.nor[k + 2]).toBeGreaterThan(0);
    }
  });
});
