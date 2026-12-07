import { describe, expect, it } from 'vitest';
import { campusBuildings, campusStructures, measuredTerrain, terrain } from '../campus';
import { ringAreaCentroid, ringOf } from '../../services/mappedBuildings';
import type { OffCampusBuildingsData } from '../../types/buildings';
import { distanceToPolygonEdge, distanceToPolyline, pointInPolygon } from '../../utils/geometry2d';
import { campusBuildingParts } from './buildingParts';
import offRaw from './offCampusBuildings.generated.json';
import { geography } from './index';
import { surroundings } from './surroundings';

const off = (offRaw as unknown as OffCampusBuildingsData).buildings;
const campusPolys = geography.campusAreas.map((a) => a.polygon);
const onCampus = (x: number, z: number) => campusPolys.some((p) => pointInPolygon(x, z, p));
const middle = (flat: number[]) => ringAreaCentroid(ringOf(flat)).centroid;
const { centre, radii, fogged } = surroundings.frontier;
const frontierR = ([x, z]: [number, number]) => Math.hypot((x - centre[0]) / radii[0], (z - centre[1]) / radii[1]);

describe('buildings round the campus (owner, Prompt 17, D40)', () => {
  it('stand off the campus and inside the frontier', () => {
    expect(off.length).toBeGreaterThan(1000);
    for (const b of off) {
      const c = middle(b.p);
      expect(onCampus(c[0], c[1]), b.id).toBe(false);
      expect(frontierR(c), b.id).toBeLessThanOrEqual(fogged + 0.05);
    }
  });

  it('every one has a mapped footprint and a height that says where it came from', () => {
    for (const b of off) {
      expect(['O', 'E']).toContain(b.f);
      expect(['H', 'L', 'C', 'N', 'T']).toContain(b.s);
      expect(b.p.length, b.id).toBeGreaterThanOrEqual(6);
      expect(b.t, b.id).toBeGreaterThan(0);
      expect(b.t!, b.id).toBeLessThan(400);
      expect(b.b ?? 0, b.id).toBeLessThan(b.t!);
    }
  });

  it('stand on the true ground where they stand together (D42)', () => {
    // a lone building (a hut on a hill) keeps the drawn hill (P17-4); the rest stand on measured ground
    const centres = off.map((b) => middle(b.p));
    const onTrue = centres.filter(([x, z]) => Math.abs(terrain.heightAt(x, z) - measuredTerrain.heightAt(x, z)) < 0.5).length;
    expect(onTrue / centres.length).toBeGreaterThan(0.97);
  });
});

describe('campus building parts and mapped structures (D41)', () => {
  const byOsm = new Map(geography.buildings.map((b) => [b.osmId, b]));

  it('give parts only to campus buildings, each part on its building', () => {
    for (const [host, parts] of Object.entries(campusBuildingParts.parts)) {
      const b = byOsm.get(host);
      expect(b, host).toBeDefined();
      for (const p of parts) {
        const [x, z] = middle(p.p);
        expect(pointInPolygon(x, z, b!.footprint) || distanceToPolygonEdge(x, z, b!.footprint) < 3, p.id).toBe(true);
      }
    }
  });

  it('draw a building with parts as its parts, as tall as the tallest', () => {
    const withParts = campusBuildings.filter((b) => b.heightSource === 'OSM_PARTS');
    expect(withParts.length).toBe(Object.keys(campusBuildingParts.parts).length);
    for (const b of withParts) {
      expect(b.blocks.length).toBe(campusBuildingParts.parts[b.osmId].length);
      expect(b.heightM).toBe(Math.max(...b.blocks.map((k) => k.topM)));
      for (const k of b.blocks) expect(k.topM).toBeGreaterThan(k.baseM);
    }
    // every other building is one block, its footprint at its height
    for (const b of campusBuildings.filter((b) => b.heightSource !== 'OSM_PARTS')) {
      expect(b.blocks).toEqual([{ footprint: b.footprint, holes: b.holes, baseM: 0, topM: b.heightM }]);
    }
  });

  it('keep the structures on the campus, out of the buildings and off the roads', () => {
    expect(campusStructures.length).toBeGreaterThan(0);
    for (const s of campusStructures) {
      const [x, z] = s.centroid;
      expect(onCampus(x, z), s.id).toBe(true);
      for (const b of geography.buildings) expect(pointInPolygon(x, z, b.footprint), `${s.id} in ${b.osmId}`).toBe(false);
      for (const r of geography.roads) expect(distanceToPolyline(x, z, r.points), `${s.id} on ${r.osmId}`).toBeGreaterThan(r.width / 2);
      expect(s.heightM).toBeGreaterThan(0);
    }
  });

  it('lift corridors with no base off the paths beneath them', () => {
    for (const s of campusStructures.filter((s) => s.blocks[0].kind === 'corridor')) expect(s.blocks[0].baseM, s.id).toBeGreaterThan(0);
  });
});
