import { describe, expect, it } from 'vitest';
import { campusEpoch } from './campusTime';
import { GUST_SPEED, gustAt, seasonalFromDeg, windAt } from './wind';

describe('the breeze (D37)', () => {
  it('comes from the clock alone, the same for every visitor', () => {
    const t = campusEpoch('2026-12-08', 10 * 60);
    expect(windAt(t)).toEqual(windAt(t));
  });

  it('blows from the north-east in the cool months and the south-east in the warm ones', () => {
    expect(seasonalFromDeg('2026-12-08')).toBe(45);
    expect(seasonalFromDeg('2026-07-01')).toBe(135);
    // December: towards the south-west, give or take the slow swing (x east, z south)
    for (let m = 0; m < 24 * 60; m += 37) {
      const w = windAt(campusEpoch('2026-12-08', m));
      expect(Math.hypot(w.dirX, w.dirZ)).toBeCloseTo(1, 9);
      expect(w.dirX).toBeLessThan(0);
      expect(w.dirZ).toBeGreaterThan(0);
      expect(w.strength).toBeGreaterThanOrEqual(0.2);
      expect(w.strength).toBeLessThanOrEqual(1);
    }
  });

  it('changes slowly: a minute later the breeze has barely turned', () => {
    const a = windAt(campusEpoch('2026-12-08', 600));
    const b = windAt(campusEpoch('2026-12-08', 601));
    expect(Math.acos(Math.min(1, a.dirX * b.dirX + a.dirZ * b.dirZ)) * (180 / Math.PI)).toBeLessThan(1.5);
    expect(Math.abs(a.strength - b.strength)).toBeLessThan(0.02);
  });

  it('comes in gusts that roll downwind', () => {
    const w = { dirX: 1, dirZ: 0, strength: 0.8 };
    let lo = Infinity, hi = -Infinity;
    for (let x = 0; x < 2000; x += 7) {
      const g = gustAt(x, 0, 0, w);
      lo = Math.min(lo, g);
      hi = Math.max(hi, g);
    }
    expect(lo).toBeGreaterThanOrEqual(0.35 * 0.8 - 1e-9);
    expect(hi).toBeLessThanOrEqual(0.8 + 1e-9);
    expect(hi - lo).toBeGreaterThan(0.3);
    // a gust here now is the gust that was GUST_SPEED metres upwind a second ago
    expect(gustAt(500, 0, 1, w)).toBeCloseTo(gustAt(500 - GUST_SPEED, 0, 0, w), 9);
  });
});
