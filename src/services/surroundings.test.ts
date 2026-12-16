import { describe, expect, it } from 'vitest';
import { campusTerrain, measuredTerrain, surroundTerrain, terrain } from '../data/campus';
import { geography } from '../data/geography';
import { surroundings } from '../data/geography/surroundings';
import { distanceToPolygonEdge, pointInPolygon } from '../utils/geometry2d';
import { reliefMask } from './terrain';
import { createCoverSampler, fogOfWar, frontierR } from './surroundings';

const g = geography.terrain;
const X1 = g.originX + (g.cols - 1) * g.stepX;
const Z1 = g.originZ + (g.rows - 1) * g.stepZ;

describe('surroundings (D28)', () => {
  // the sports pitches are levelled (D35); everywhere else on the campus the ground is as measured
  const pitches = geography.areas.filter((a) => a.kind.startsWith('pitch:')).map((a) => a.polygon);
  const byPitch = (x: number, z: number) => pitches.some((p) => pointInPolygon(x, z, p) || distanceToPolygonEdge(x, z, p) < 12);

  it('leave the campus ground exactly as it was (but for the levelled pitches)', () => {
    let checked = 0;
    for (const [x, z] of geography.campusAreas.flatMap((a) => a.polygon)) {
      if (byPitch(x, z)) continue;
      expect(terrain.heightAt(x, z)).toBe(campusTerrain.heightAt(x, z));
      checked++;
    }
    for (const r of geography.roads) {
      for (const [x, z] of r.points) {
        if (byPitch(x, z)) continue;
        expect(terrain.heightAt(x, z)).toBe(campusTerrain.heightAt(x, z));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(500);
  });

  it('level the pitches, the track included', () => {
    for (const p of pitches) {
      const [x0, z0] = p[0];
      const [x1, z1] = p[Math.floor(p.length / 2)];
      const mid: [number, number] = [(x0 + x1) / 2, (z0 + z1) / 2];
      if (!pointInPolygon(mid[0], mid[1], p)) continue;
      expect(terrain.heightAt(mid[0], mid[1])).toBeCloseTo(terrain.heightAt((mid[0] + x0) / 2, (mid[1] + z0) / 2), 6);
    }
  });

  it('hand over to the surroundings without a step', () => {
    // across the campus grid edge, the measured ground changes smoothly
    for (let z = g.originZ + 100; z < Z1 - 100; z += 97) {
      let prev = measuredTerrain.heightAt(X1 - 120, z);
      for (let x = X1 - 120; x < X1 + 120; x += 5) {
        const h = measuredTerrain.heightAt(x, z);
        expect(Math.abs(h - prev)).toBeLessThan(3);
        expect(Math.abs(terrain.heightAt(x, z) - terrain.heightAt(x - 5, z))).toBeLessThan(8); // and the drawn ground has no cliffs
        prev = h;
      }
      expect(measuredTerrain.heightAt(X1 + 50, z)).toBe(surroundTerrain.heightAt(X1 + 50, z));
    }
  });

  it('draw the hills taller away from the campus, never on it (D33)', () => {
    // the hill between the Upper, Middle and Lower campuses, where the official map draws a mountain
    expect(terrain.heightAt(140, -360)).toBeGreaterThan(1.8 * measuredTerrain.heightAt(140, -360));
    for (const [x, z] of geography.campusAreas.flatMap((a) => a.polygon)) expect(reliefMask(surroundings.relief, x, z)).toBe(0);
    for (const r of geography.roads) for (const [x, z] of r.points) expect(reliefMask(surroundings.relief, x, z)).toBe(0);
    for (const b of geography.buildings) expect(reliefMask(surroundings.relief, b.centroid[0], b.centroid[1])).toBe(0);
  });

  it('come from the same elevation data as the campus', () => {
    // where both grids cover the ground, they agree to within a few metres
    let worst = 0;
    for (let x = g.originX + 200; x < X1 - 200; x += 150) {
      for (let z = g.originZ + 200; z < Z1 - 200; z += 150) worst = Math.max(worst, Math.abs(campusTerrain.heightAt(x, z) - surroundTerrain.heightAt(x, z)));
    }
    expect(worst).toBeLessThan(15);
  });

  it('draw no roads or water inside the campus outlines', () => {
    const inside = (x: number, z: number) => geography.campusAreas.some((a) => pointInPolygon(x, z, a.polygon));
    for (const r of surroundings.roads) for (const [x, z] of r.points) expect(inside(x, z)).toBe(false);
    for (const r of surroundings.rivers) for (const [x, z] of r.points) expect(inside(x, z)).toBe(false);
  });

  it('come from OSM, each road with its way id', () => {
    expect(surroundings.roads.length).toBeGreaterThan(100);
    for (const r of surroundings.roads) expect(r.osmId).toMatch(/^way\/\d+$/);
    expect(surroundings.meta.attribution.join(' ')).toContain('OpenStreetMap');
  });

  it('fade into cloud at the frontier, never over the campus', () => {
    const f = surroundings.frontier;
    for (const a of geography.campusAreas) for (const p of a.polygon) expect(fogOfWar(f, p)).toBe(0);
    expect(fogOfWar(f, [f.centre[0] + f.radii[0], f.centre[1]])).toBe(1);
    expect(frontierR(f, f.centre)).toBe(0);
  });

  it('colour the ground by OSM land cover', () => {
    const cover = createCoverSampler(surroundings.cover);
    const lib = geography.campusAreas.find((a) => a.id === 'lower')!.polygon[0];
    expect(cover.classAt(lib[0], lib[1])).toMatch(/[c.ugfpw]/);
    const rgb = cover.colourAt(-2500, 2500);
    for (const v of rgb) expect(v).toBeGreaterThan(0);
    expect(surroundings.cover.rows_.length).toBe(surroundings.cover.rows);
    for (const row of surroundings.cover.rows_) expect(row.length).toBe(surroundings.cover.cols);
  });
});
