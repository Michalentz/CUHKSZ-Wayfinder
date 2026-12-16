import { describe, expect, it } from 'vitest';
import { distanceToPolygonEdge, distanceToPolyline, pointInPolygon } from '../../utils/geometry2d';
import { geography } from './index';
import { walkNetwork } from './walkNetwork';

const polys = geography.campusAreas.map((a) => a.polygon);
const nearCampus = (x: number, z: number, buffer: number) =>
  polys.some((p) => pointInPolygon(x, z, p) || distanceToPolygonEdge(x, z, p) <= buffer);

describe('generated campus geography (scope rules from docs/SOURCE_AUDIT.md D3)', () => {
  it('has the three campus areas', () => {
    expect(geography.campusAreas.map((a) => a.id).sort()).toEqual(['lower', 'middle', 'upper']);
  });

  it('keeps every building inside a campus outline', () => {
    for (const b of geography.buildings) expect(nearCampus(b.centroid[0], b.centroid[1], 0), b.osmId).toBe(true);
  });

  it('keeps campus roads and paths inside the outlines (12 m buffer for gates)', () => {
    for (const r of geography.roads.filter((r) => r.kind === 'campus'))
      for (const [x, z] of r.points) expect(nearCampus(x, z, 12.01), r.osmId).toBe(true);
    for (const p of geography.paths) for (const [x, z] of p.points) expect(nearCampus(x, z, 12.01), p.osmId).toBe(true);
  });

  it('allows only University Drive (大学道) and its one-way junction ways outside the outlines', () => {
    const corridor = geography.roads.filter((r) => r.kind === 'corridor');
    const drive = corridor.filter((r) => r.name === '大学道');
    expect(drive.length).toBeGreaterThan(0);
    // a junction way must be unnamed, one-way, and share a point with University Drive or another junction way
    const junctions = corridor.filter((r) => r.name !== '大学道');
    for (const r of junctions) {
      expect(r.name, r.osmId).toBeNull();
      expect(r.oneway, r.osmId).toBe(true);
      const touches = corridor.some((o) => o !== r && r.points.some(([x, z]) => distanceToPolyline(x, z, o.points) < 1));
      expect(touches, r.osmId).toBe(true);
    }
  });

  it('has a terrain grid matching its declared size', () => {
    const t = geography.terrain;
    expect(t.heights.length).toBe(t.cols * t.rows);
    expect(Math.min(...t.heights)).toBeGreaterThan(-30);
  });

  it('leaves out the road from Shaw College Block D to Le Tian Building, which the owner says does not exist (D19)', () => {
    // points along the removed link of way/732726574, between its two junctions
    for (const [x, z] of [[266.7, 7.8], [258.5, 16], [250.3, 26]]) {
      const near = geography.roads.filter((r) => distanceToPolyline(x, z, r.points) < 5).map((r) => r.osmId);
      expect(near, `${x},${z}`).toEqual([]);
    }
    // the rest of that way, past Le Tian Building, stays
    expect(geography.roads.find((r) => r.osmId === 'way/732726574')?.points[0]).toEqual([242.12, 35.88]);
  });

  it('carries OpenStreetMap attribution', () => {
    expect(geography.meta.attribution.join(' ')).toMatch(/OpenStreetMap contributors/);
  });

  it('draws the ground between Liwen Hall and the Teaching Complex as one paved area with the carving (owner, D47)', () => {
    const paved = geography.areas.filter((a) => a.kind === 'paved');
    expect(paved.map((a) => a.osmId)).toEqual(['way/732726584+way/1551981934']);
    const [a] = paved;
    // the ramp and the steps are inside it, not drawn as paths of their own
    expect(geography.paths.some((p) => p.osmId === 'way/732726584' || p.osmId === 'way/1551981934')).toBe(false);
    expect(a.carving?.kind).toBe('university-logo');
    const [cx, cz] = a.carving!.centre;
    expect(pointInPolygon(cx, cz, a.polygon)).toBe(true);
    expect(distanceToPolygonEdge(cx, cz, a.polygon)).toBeGreaterThan(a.carving!.diameterM / 2);
    expect(Math.hypot(...a.carving!.up)).toBeCloseTo(1, 2);
    expect(a.source).toMatch(/Owner, 2026-12-16/);
  });

  it('still walks the ramp and the steps as OpenStreetMap maps them (the paved area is display only, D25)', () => {
    const ways = new Set(walkNetwork.ways.map((w) => w.osmId));
    expect(ways.has('way/732726584')).toBe(true);
    expect(ways.has('way/1551981934')).toBe(true);
  });
});
