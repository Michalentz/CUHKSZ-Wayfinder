import { describe, expect, it } from 'vitest';
import { terrain } from '../campus';
import { groundUnderScenery, outerMeshHeight, OUTER_NX, OUTER_NZ } from '../../components/CampusScene/outerGround';
import { createCoverSampler } from '../../services/surroundings';
import type { OffCampusBuildingsData } from '../../types/buildings';
import type { OffCampusTreesData } from '../../types/geography';
import { distanceToPolygonEdge, distanceToPolyline, pointInPolygon } from '../../utils/geometry2d';
import { geography } from './index';
import offRaw from './offCampusBuildings.generated.json';
import treesRaw from './offCampusTrees.generated.json';
import { surroundings } from './surroundings';

const trees = treesRaw as unknown as OffCampusTreesData;
const off = (offRaw as unknown as OffCampusBuildingsData).buildings;
const { centre, radii, fogged } = surroundings.frontier;
const frontierR = (x: number, z: number) => Math.hypot((x - centre[0]) / radii[0], (z - centre[1]) / radii[1]);
const campusPolys = geography.campusAreas.map((a) => a.polygon);
const all = Array.from({ length: trees.trees.length / 3 }, (_, i) => ({
  x: trees.trees[i * 3], z: trees.trees[i * 3 + 1], code: trees.trees[i * 3 + 2],
}));
// every 7th tree: the list is shuffled, so this is an even sample over the whole scenery
const sample = all.filter((_, i) => i % 7 === 0);
const ring = (flat: number[]) => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]] as [number, number]);

describe('the white spots round the campus (owner, Prompt 18, D43)', () => {
  it('lose their cloud inside the frontier', () => {
    expect(surroundings.clouds.clearWithin).toBeGreaterThanOrEqual(0.8);
    expect(surroundings.clouds.clearWithin).toBeLessThan(fogged);
  });

  it('become park where no mapped building stands, coloured as park', () => {
    const rows = surroundings.cover.rows_.join('');
    expect(rows).toMatch(/p/);
    expect(rows).toMatch(/^[c.ugfpw]+$/);
    const cover = createCoverSampler(surroundings.cover);
    const { originX, originZ, step } = surroundings.cover;
    const r = surroundings.cover.rows_.findIndex((row) => row.includes('p'));
    const c = surroundings.cover.rows_[r].indexOf('p');
    expect(cover.classAt(originX + c * step, originZ + r * step)).toBe('p');
  });

  it('keep each pond only WorldCover maps off the campus and apart from the OSM water', () => {
    for (const p of surroundings.ponds) {
      expect(p.id).toMatch(/^worldcover\/\d+$/);
      expect(p.areaM2).toBeGreaterThan(500);
      for (const [x, z] of p.polygon) {
        expect(campusPolys.some((c) => pointInPolygon(x, z, c)), p.id).toBe(false);
        expect(surroundings.water.some((w) => pointInPolygon(x, z, w.polygon)), p.id).toBe(false);
      }
    }
  });
});

describe('the trees round the campus (Prompt 18, D43)', () => {
  it('are many, mostly where WorldCover maps trees, and credit their sources', () => {
    expect(all.length).toBe(trees.meta.forest + trees.meta.park);
    expect(trees.meta.forest).toBeGreaterThan(trees.meta.park);
    expect(all.length).toBeGreaterThan(1500);
    expect(all.length).toBeLessThan(6000);
    for (const t of all) {
      expect(t.code).toBeGreaterThanOrEqual(0);
      expect(t.code).toBeLessThan(20);
    }
    expect(trees.meta.attribution.join(' ')).toContain('ESA WorldCover');
  });

  it('are fewer on the hills than on low ground (owner, Prompt 18 follow-up)', () => {
    const { low, hill } = trees.meta.keptShare;
    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(0.6);
    expect(hill).toBeLessThan(low / 2);
  });

  it('stand off the campus and inside the frontier', () => {
    for (const t of sample) {
      expect(frontierR(t.x, t.z)).toBeLessThanOrEqual(fogged + 0.01);
      for (const p of campusPolys) {
        expect(pointInPolygon(t.x, t.z, p) || distanceToPolygonEdge(t.x, t.z, p) < 8, `${t.x},${t.z}`).toBe(false);
      }
    }
  });

  it('stand clear of roads, water and buildings', () => {
    // each line with its bounding box, so that only the lines near a tree are measured
    const boxed = (lines: { points: [number, number][]; width: number }[], clearM: number) => lines.map((l) => {
      const xs = l.points.map((p) => p[0]), zs = l.points.map((p) => p[1]);
      const m = l.width / 2 + clearM;
      return { pts: l.points, m, x0: Math.min(...xs) - m, x1: Math.max(...xs) + m, z0: Math.min(...zs) - m, z1: Math.max(...zs) + m };
    });
    const lines = [...boxed([...surroundings.roads, ...geography.roads, ...surroundings.trails], 4), ...boxed(surroundings.rivers, 3)];
    for (const t of sample) {
      for (const l of lines) {
        if (t.x < l.x0 || t.x > l.x1 || t.z < l.z0 || t.z > l.z1) continue;
        expect(distanceToPolyline(t.x, t.z, l.pts), `road or river at ${t.x},${t.z}`).toBeGreaterThanOrEqual(l.m);
      }
      for (const w of [...surroundings.water, ...surroundings.ponds]) expect(pointInPolygon(t.x, t.z, w.polygon), `water at ${t.x},${t.z}`).toBe(false);
    }
    const nearby = (x: number, z: number) => off.filter((b) => Math.abs(b.p[0] - x) < 400 && Math.abs(b.p[1] - z) < 400);
    for (const t of sample) for (const b of nearby(t.x, t.z)) expect(pointInPolygon(t.x, t.z, ring(b.p)), `${b.id}`).toBe(false);
  });
});

describe('the ground the scenery stands on', () => {
  it('follows the drawn mesh: exact at its vertices, never above the terrain', () => {
    const g = surroundings.terrain;
    const width = (g.cols - 1) * g.stepX;
    const depth = (g.rows - 1) * g.stepZ;
    for (const [c, r] of [[10, 10], [40, 25], [OUTER_NX - 5, OUTER_NZ - 7]]) {
      const x = g.originX + (c / OUTER_NX) * width;
      const z = g.originZ + (r / OUTER_NZ) * depth;
      expect(outerMeshHeight(x, z)).toBeCloseTo(terrain.heightAt(x, z), 4);
    }
    for (const t of sample.slice(0, 300)) {
      const h = groundUnderScenery(t.x, t.z);
      expect(h).toBeLessThanOrEqual(terrain.heightAt(t.x, t.z) + 1e-9);
      expect(h).toBeLessThanOrEqual(outerMeshHeight(t.x, t.z) + 1e-9);
    }
  });
});
