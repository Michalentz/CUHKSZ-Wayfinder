import type { CampusGeography, XZ } from '../types/geography';
import { distanceToPolyline, pointInPolygon, seededRandom } from '../utils/geometry2d';

export interface TreeInstance {
  x: number;
  z: number;
  scale: number;
  /** 0 = round broadleaf, 1 = conical */
  kind: 0 | 1;
  /** 0..1, picks a shade of green */
  tint: number;
}

interface Box { minX: number; maxX: number; minZ: number; maxZ: number }
const boxOf = (pts: XZ[], pad: number): Box => ({
  minX: Math.min(...pts.map((p) => p[0])) - pad, maxX: Math.max(...pts.map((p) => p[0])) + pad,
  minZ: Math.min(...pts.map((p) => p[1])) - pad, maxZ: Math.max(...pts.map((p) => p[1])) + pad,
});
const inBox = (b: Box, x: number, z: number) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;

/**
 * Scatter decorative trees deterministically (same seed => same trees for every visitor):
 * inside a campus outline, clear of buildings, roads, paths, pitches, parking and water.
 * Roughly a third are street trees lining the roads.
 */
export function scatterTrees(geo: CampusGeography, count: number, seed = 20261204): TreeInstance[] {
  const rand = seededRandom(seed);
  const buildings = geo.buildings.map((b) => ({ poly: b.footprint, box: boxOf(b.footprint, 4) }));
  const lines = [
    ...geo.roads.map((r) => ({ pts: r.points, clear: r.width / 2 + 2.2 })),
    ...geo.paths.map((p) => ({ pts: p.points, clear: p.width / 2 + 1.2 })),
  ].map((l) => ({ ...l, box: boxOf(l.pts, l.clear) }));
  const blocked = geo.areas.filter((a) => a.kind !== 'grass' && a.kind !== 'garden' && a.kind !== 'sports_centre')
    .map((a) => ({ poly: a.polygon, box: boxOf(a.polygon, 2) }));
  const campus = geo.campusAreas.map((a) => a.polygon);

  const isFree = (x: number, z: number) => {
    if (!campus.some((p) => pointInPolygon(x, z, p))) return false;
    for (const b of buildings) {
      if (!inBox(b.box, x, z)) continue;
      if (pointInPolygon(x, z, b.poly) || distanceToPolyline(x, z, [...b.poly, b.poly[0]]) < 4) return false;
    }
    for (const l of lines) if (inBox(l.box, x, z) && distanceToPolyline(x, z, l.pts) < l.clear) return false;
    for (const a of blocked) if (inBox(a.box, x, z) && pointInPolygon(x, z, a.poly)) return false;
    return true;
  };

  const trees: TreeInstance[] = [];
  const make = (x: number, z: number): TreeInstance => ({
    x, z, scale: 0.8 + rand() * 0.6, kind: rand() < 0.28 ? 1 : 0, tint: rand(),
  });

  // 1. street trees along campus roads, both sides, every ~16 m
  const streetTarget = Math.round(count * 0.35);
  for (const r of geo.roads) {
    if (trees.length >= streetTarget) break;
    const off = r.width / 2 + 3.2;
    for (let i = 0; i < r.points.length - 1 && trees.length < streetTarget; i++) {
      const [x1, z1] = r.points[i];
      const [x2, z2] = r.points[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const nx = -(z2 - z1) / (len || 1);
      const nz = (x2 - x1) / (len || 1);
      for (let s = 8; s < len && trees.length < streetTarget; s += 16) {
        const t = s / len;
        for (const side of [1, -1]) {
          const x = x1 + (x2 - x1) * t + nx * off * side;
          const z = z1 + (z2 - z1) * t + nz * off * side;
          if (isFree(x, z)) trees.push(make(x, z));
        }
      }
    }
  }

  // 2. random fill inside the campus outlines
  const box = boxOf(campus.flat(), 0);
  let attempts = 0;
  while (trees.length < count && attempts < count * 40) {
    attempts++;
    const x = box.minX + rand() * (box.maxX - box.minX);
    const z = box.minZ + rand() * (box.maxZ - box.minZ);
    if (isFree(x, z)) trees.push(make(x, z));
  }
  return trees;
}

export interface StreetLamp {
  x: number;
  z: number;
  /** heading of the lamp arm, over the road (radians about +y, 0 = east) */
  yaw: number;
  /** 0..1: when this lamp switches on in the dusk (see lampThreshold) */
  unit: number;
}

/**
 * Decorative streetlights along the campus roads (not University Drive, which is outside the
 * campus outlines): one side of the road, about every `spacing` metres, just off the kerb.
 * Lamps are kept off other roads, out of buildings and away from bus shelters. Deterministic.
 * The positions are illustrative: no source maps the real lamp posts.
 */
export function placeStreetLamps(geo: CampusGeography, avoid: XZ[] = [], spacing = 34, seed = 20261206): StreetLamp[] {
  const rand = seededRandom(seed);
  const campus = geo.campusAreas.map((a) => a.polygon);
  const buildings = geo.buildings.map((b) => ({ poly: b.footprint, box: boxOf(b.footprint, 3) }));
  const roads = geo.roads.map((r) => ({ pts: r.points, clear: r.width / 2 + 0.6, box: boxOf(r.points, r.width / 2 + 1) }));
  const lamps: StreetLamp[] = [];
  const free = (x: number, z: number) => {
    if (!campus.some((p) => pointInPolygon(x, z, p))) return false;
    for (const b of buildings) {
      if (!inBox(b.box, x, z)) continue;
      if (pointInPolygon(x, z, b.poly) || distanceToPolyline(x, z, [...b.poly, b.poly[0]]) < 2) return false;
    }
    for (const r of roads) if (inBox(r.box, x, z) && distanceToPolyline(x, z, r.pts) < r.clear) return false;
    for (const [ax, az] of avoid) if (Math.hypot(ax - x, az - z) < 10) return false;
    for (const l of lamps) if (Math.abs(l.x - x) < 14 && Math.abs(l.z - z) < 14 && Math.hypot(l.x - x, l.z - z) < 14) return false;
    return true;
  };
  for (const r of geo.roads) {
    if (r.kind !== 'campus') continue;
    const off = r.width / 2 + 1.1;
    let carry = spacing / 2;
    for (let i = 0; i < r.points.length - 1; i++) {
      const [x1, z1] = r.points[i];
      const [x2, z2] = r.points[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 1e-6) continue;
      const tx = (x2 - x1) / len, tz = (z2 - z1) / len;
      // the right-hand side of the way, as drawn in OpenStreetMap
      const nx = -tz, nz = tx;
      let s = carry;
      for (; s < len; s += spacing) {
        for (const side of [1, -1]) {
          const x = x1 + tx * s + nx * off * side;
          const z = z1 + tz * s + nz * off * side;
          if (free(x, z)) {
            lamps.push({ x, z, yaw: Math.atan2(nz * side, -nx * side), unit: rand() });
            break;
          }
        }
      }
      carry = s - len;
    }
  }
  return lamps;
}

export interface RoofUnit {
  x: number;
  z: number;
  /** size along its own x and z, and height (m) */
  w: number;
  d: number;
  h: number;
  yaw: number;
  buildingId: string;
}

/**
 * Decorative plant on flat roofs (air-handling units, stair housings): a few boxes per roof,
 * scaled to its area, kept clear of the roof edge and of courtyards. Deterministic.
 */
export function placeRoofUnits(
  buildings: { id: string; footprint: XZ[]; holes: XZ[][]; areaM2: number }[],
  seed = 20261207,
): RoofUnit[] {
  const rand = seededRandom(seed);
  const out: RoofUnit[] = [];
  for (const b of buildings) {
    if (b.areaM2 < 250) continue;
    // the longest edge sets the orientation, so units line up with the building
    let yaw = 0;
    let best = 0;
    for (let i = 0; i < b.footprint.length - 1; i++) {
      const [x1, z1] = b.footprint[i];
      const [x2, z2] = b.footprint[i + 1];
      const l = Math.hypot(x2 - x1, z2 - z1);
      if (l > best) { best = l; yaw = Math.atan2(-(z2 - z1), x2 - x1); }
    }
    const ring = [...b.footprint, b.footprint[0]];
    const bb = boxOf(b.footprint, 0);
    const want = Math.min(6, Math.max(1, Math.round(b.areaM2 / 900)));
    let placed = 0;
    for (let tries = 0; tries < want * 30 && placed < want; tries++) {
      const x = bb.minX + rand() * (bb.maxX - bb.minX);
      const z = bb.minZ + rand() * (bb.maxZ - bb.minZ);
      const w = 2 + rand() * 3;
      const d = 1.6 + rand() * 2;
      const h = 1 + rand() * 1.3;
      const margin = Math.hypot(w, d) / 2 + 1.6;
      if (!pointInPolygon(x, z, b.footprint) || distanceToPolyline(x, z, ring) < margin) continue;
      if (b.holes.some((hole) => pointInPolygon(x, z, hole) || distanceToPolyline(x, z, [...hole, hole[0]]) < margin)) continue;
      if (out.some((u) => u.buildingId === b.id && Math.hypot(u.x - x, u.z - z) < margin + Math.hypot(u.w, u.d) / 2)) continue;
      out.push({ x, z, w, d, h, yaw, buildingId: b.id });
      placed++;
    }
  }
  return out;
}
