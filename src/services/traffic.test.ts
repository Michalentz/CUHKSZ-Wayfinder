import { describe, expect, it } from 'vitest';
import { surroundings } from '../data/geography/surroundings';
import { buildTrafficRoutes, carsAt, deckHeights, poseAlong, tunnelHeights } from './traffic';

const flat = () => 0;
const valley = (x: number) => (Math.abs(x - 50) < 10 ? -8 : 0);

describe('passing cars', () => {
  const routes = buildTrafficRoutes(surroundings, flat, 0.2);

  it('builds long routes from the road pieces', () => {
    expect(routes.length).toBeGreaterThan(50);
    for (const r of routes) {
      expect(r.length).toBeGreaterThanOrEqual(150);
      expect(r.xs.length).toBe(r.s.length);
    }
  });

  it('is the same on every device: the cars come from the clock alone', () => {
    const t = 1_765_000_000;
    expect(carsAt(routes, t)).toEqual(carsAt(routes, t));
    const cars = carsAt(routes, t);
    expect(cars.length).toBeGreaterThan(20); // now and then, not none
    expect(cars.length).toBeLessThan(500);
    for (const c of cars) {
      expect(c.s).toBeGreaterThanOrEqual(0);
      expect(c.s).toBeLessThanOrEqual(routes[c.route].length);
      if (!routes[c.route].twoWay) expect(c.dir).toBe(1); // one-way roads one way only
    }
  });

  it('moves cars forward along their road', () => {
    const t = 1_765_000_000;
    const a = carsAt(routes, t).find((c) => c.fade === 1)!;
    const b = carsAt(routes, t + 1).find((c) => c.route === a.route && c.dir === a.dir && Math.abs(c.s - a.s) < 40)!;
    expect((b.s - a.s) * a.dir).toBeGreaterThan(5);
    const p = poseAlong(routes[a.route], a.s, a.dir);
    expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
  });

  it('keeps bridge decks above the ground and meets the road at both ends', () => {
    const pts: [number, number][] = Array.from({ length: 13 }, (_, i) => [i * 8, 0]);
    const d = deckHeights(pts, (x) => valley(x));
    expect(d[0]).toBe(0);
    expect(d[d.length - 1]).toBe(0);
    pts.forEach(([x], i) => expect(d[i]).toBeGreaterThanOrEqual(valley(x)));
    expect(d[6]).toBeGreaterThan(valley(48) + 5); // spans the dip
    const over = deckHeights(pts, flat, (x) => (Math.abs(x - 48) < 5 ? 6 : -Infinity));
    expect(over[6]).toBeGreaterThanOrEqual(6);
  });

  it('keeps cars in a tunnel under the hill', () => {
    const pts: [number, number][] = Array.from({ length: 11 }, (_, i) => [i * 10, 0]);
    const hill = (x: number) => 40 - Math.abs(x - 50) * 0.6;
    const h = tunnelHeights(pts, hill);
    pts.slice(1, -1).forEach(([x], i) => expect(h[i + 1]).toBeLessThanOrEqual(hill(x) - 4));
  });
});
