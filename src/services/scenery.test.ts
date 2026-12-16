import { describe, expect, it } from 'vitest';
import { geography } from '../data/geography';
import { campusBuildings } from '../data/campus';
import { distanceToPolyline, pointInPolygon } from '../utils/geometry2d';
import { placeRoofUnits, placeStreetLamps, scatterTrees } from './scenery';

describe('streetlights', () => {
  const lamps = placeStreetLamps(geography);

  it('is deterministic and lines the campus roads', () => {
    expect(placeStreetLamps(geography)).toEqual(lamps);
    expect(lamps.length).toBeGreaterThan(150);
  });

  it('keeps lamps inside the campus, off the roads, out of buildings and apart', () => {
    const polys = geography.campusAreas.map((a) => a.polygon);
    for (const l of lamps) {
      expect(polys.some((p) => pointInPolygon(l.x, l.z, p))).toBe(true);
      for (const r of geography.roads) expect(distanceToPolyline(l.x, l.z, r.points)).toBeGreaterThan(r.width / 2);
      for (const b of geography.buildings) expect(pointInPolygon(l.x, l.z, b.footprint)).toBe(false);
      expect(l.unit).toBeGreaterThanOrEqual(0);
      expect(l.unit).toBeLessThan(1);
    }
    for (let i = 0; i < lamps.length; i++)
      for (let j = i + 1; j < lamps.length; j++) expect(Math.hypot(lamps[i].x - lamps[j].x, lamps[i].z - lamps[j].z)).toBeGreaterThanOrEqual(14);
  });

  it('keeps clear of places it is told to avoid, such as bus shelters', () => {
    const avoid: [number, number][] = [[lamps[0].x, lamps[0].z]];
    expect(placeStreetLamps(geography, avoid).some((l) => Math.hypot(l.x - avoid[0][0], l.z - avoid[0][1]) < 10)).toBe(false);
  });

  it('points each lamp arm at the nearest road', () => {
    for (const l of lamps.slice(0, 60)) {
      const ax = l.x + Math.cos(l.yaw) * 2;
      const az = l.z - Math.sin(l.yaw) * 2;
      const before = Math.min(...geography.roads.map((r) => distanceToPolyline(l.x, l.z, r.points)));
      const after = Math.min(...geography.roads.map((r) => distanceToPolyline(ax, az, r.points)));
      expect(after).toBeLessThan(before);
    }
  });
});

describe('roof plant', () => {
  const units = placeRoofUnits(campusBuildings);

  it('puts units on roofs only, clear of the edges', () => {
    expect(units.length).toBeGreaterThan(40);
    expect(placeRoofUnits(campusBuildings)).toEqual(units);
    const byId = new Map(campusBuildings.map((b) => [b.id, b]));
    for (const u of units) {
      const b = byId.get(u.buildingId)!;
      expect(pointInPolygon(u.x, u.z, b.footprint)).toBe(true);
      expect(distanceToPolyline(u.x, u.z, [...b.footprint, b.footprint[0]])).toBeGreaterThan(Math.hypot(u.w, u.d) / 2);
    }
  });
});

describe('tree scattering', () => {
  const trees = scatterTrees(geography, 600);

  it('is deterministic, so every visitor sees the same campus', () => {
    expect(scatterTrees(geography, 600)).toEqual(trees);
  });

  it('places trees only inside the campus outlines', () => {
    const polys = geography.campusAreas.map((a) => a.polygon);
    for (const t of trees) expect(polys.some((p) => pointInPolygon(t.x, t.z, p))).toBe(true);
  });

  it('never places a tree inside a building or on a road', () => {
    for (const t of trees) {
      for (const b of geography.buildings) expect(pointInPolygon(t.x, t.z, b.footprint)).toBe(false);
      for (const r of geography.roads) expect(distanceToPolyline(t.x, t.z, r.points)).toBeGreaterThan(r.width / 2);
    }
  });
});
