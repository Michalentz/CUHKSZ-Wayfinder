import { describe, expect, it } from 'vitest';
import { geography } from '../data/geography';
import { distanceToPolyline, pointInPolygon } from '../utils/geometry2d';
import { scatterPlants } from './plants';
import { scatterTrees } from './scenery';

describe('grass and flowers (D37)', () => {
  const trees = scatterTrees(geography, 600);
  const t0 = performance.now();
  const plants = scatterPlants(geography, trees);
  const ms = performance.now() - t0;

  it('are the same for every visitor, and quick to place', () => {
    expect(scatterPlants(geography, trees)).toEqual(plants);
    expect(ms).toBeLessThan(1500);
  });

  it('grow in numbers: tufts everywhere, flowers in beds', () => {
    expect(plants.filter((p) => p.kind === 0).length).toBe(5000);
    expect(plants.filter((p) => p.kind === 1).length).toBeGreaterThan(800);
  });

  it('grow only on free ground inside the campus', () => {
    const campus = geography.campusAreas.map((a) => a.polygon);
    for (const p of plants.filter((_, i) => i % 7 === 0)) {
      expect(campus.some((c) => pointInPolygon(p.x, p.z, c))).toBe(true);
      for (const b of geography.buildings) expect(pointInPolygon(p.x, p.z, b.footprint)).toBe(false);
      for (const r of geography.roads) expect(distanceToPolyline(p.x, p.z, r.points)).toBeGreaterThanOrEqual(r.width / 2);
    }
  });
});
