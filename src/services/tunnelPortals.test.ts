import { describe, expect, it } from 'vitest';
import { surroundings } from '../data/geography/surroundings';
import type { XZ } from '../types/geography';
import { layoutPortals, PILLAR_M, portalFootprints, portalPoint } from './tunnelPortals';

/** Do two convex quadrilaterals overlap by more than `tol` metres? (separating axes) */
function overlap(a: XZ[], b: XZ[], tol = 0.01) {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const [x0, z0] = poly[i], [x1, z1] = poly[(i + 1) % poly.length];
      const nx = -(z1 - z0), nz = x1 - x0;
      const len = Math.hypot(nx, nz) || 1;
      const proj = (p: XZ[]) => p.map(([x, z]) => (x * nx + z * nz) / len);
      const pa = proj(a), pb = proj(b);
      if (Math.max(...pa) <= Math.min(...pb) + tol || Math.max(...pb) <= Math.min(...pa) + tol) return false;
    }
  }
  return true;
}

describe('tunnel portals (D33, Prompt 16)', () => {
  const portals = layoutPortals(surroundings.tunnels);

  it('give every end of every tunnel one mouth', () => {
    const seen = portals.flatMap((p) => p.mouths.map((m) => `${m.tunnel}:${m.end}`));
    const expected = surroundings.tunnels.flatMap((t, i) => (t.points.length >= 2 ? [`${i}:0`, `${i}:1`] : []));
    expect(seen.sort()).toEqual(expected.sort());
  });

  it('join twin bores side by side into one headwall', () => {
    expect(portals.some((p) => p.mouths.length >= 2)).toBe(true);
    expect(portals.length).toBeLessThan(surroundings.tunnels.length * 2);
  });

  it('never cut through each other', () => {
    for (let i = 0; i < portals.length; i++) {
      for (let j = i + 1; j < portals.length; j++) {
        for (const a of portalFootprints(portals[i])) {
          for (const b of portalFootprints(portals[j])) expect(overlap(a, b)).toBe(false);
        }
      }
    }
    // within one portal, the hoods stand apart (they may touch)
    for (const p of portals) {
      const hoods = portalFootprints(p).slice(1);
      for (let i = 0; i < hoods.length; i++) for (let j = i + 1; j < hoods.length; j++) expect(overlap(hoods[i], hoods[j])).toBe(false);
    }
  });

  it('never stand one in front of another', () => {
    // two headwalls facing the same way, near each other, must not overlap side to side
    for (let i = 0; i < portals.length; i++) {
      for (let j = i + 1; j < portals.length; j++) {
        const a = portals[i], b = portals[j];
        if (a.dir[0] * b.dir[0] + a.dir[1] * b.dir[1] < Math.cos(Math.PI / 9)) continue;
        if (Math.hypot(a.origin[0] - b.origin[0], a.origin[1] - b.origin[1]) > 60) continue;
        const across = ([x, z]: XZ) => -(x - a.origin[0]) * a.dir[1] + (z - a.origin[1]) * a.dir[0];
        const ends = [portalPoint(b, b.along, b.from), portalPoint(b, b.along, b.to)].map(across);
        const overlapM = Math.min(a.to, Math.max(...ends)) - Math.max(a.from, Math.min(...ends));
        expect(overlapM).toBeLessThan(0);
      }
    }
  });

  it('keep a pillar between two arches, and the arches in the headwall', () => {
    for (const p of portals) {
      p.mouths.forEach((m, i) => {
        // arches narrowed for a pillar are still wide enough for the road's lanes
        if (p.mouths.length > 1) expect(m.half).toBeGreaterThan(4);
        expect(m.across - m.half).toBeGreaterThanOrEqual(p.from);
        expect(m.across + m.half).toBeLessThanOrEqual(p.to);
        expect(m.along).toBeLessThanOrEqual(p.along + 1e-9);
        if (i > 0) expect(m.across - m.half - (p.mouths[i - 1].across + p.mouths[i - 1].half)).toBeGreaterThanOrEqual(PILLAR_M - 1e-9);
      });
    }
  });

  it('leave a lone tunnel end as it was: the headwall at the mouth, 3.5 m wider each side', () => {
    const lone = portals.find((p) => p.mouths.length === 1)!;
    const m = lone.mouths[0];
    expect(lone.along).toBeCloseTo(m.along, 9);
    expect(m.hood).toBeNull();
    expect(lone.to - lone.from).toBeCloseTo(2 * m.half + 7, 9);
  });
});
