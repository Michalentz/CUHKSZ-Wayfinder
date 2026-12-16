import type { CampusGeography, XZ } from '../types/geography';
import { distanceToPolyline, pointInPolygon, seededRandom } from '../utils/geometry2d';

/**
 * Small plants for the close-up views (owner, Prompt 15, D37): grass tufts round the trees and
 * across the open ground, and beds of flowers beside the buildings. Decoration only: no source
 * maps them, so where they grow is the AI's (SOURCE_AUDIT §7.5, P15-3), on free ground inside the
 * campus outlines, never on a building, road, path, pitch, car park or water. Deterministic, so
 * every visitor sees the same ones.
 */
export interface Plant {
  x: number;
  z: number;
  /** 0 = grass tuft, 1 = flower */
  kind: 0 | 1;
  scale: number;
  /** turn about the vertical (radians) */
  yaw: number;
  /** 0..1: picks a shade (tufts) or a flower colour; flowers in one bed share one */
  tint: number;
}

const CELL = 25;

/** A fast "is this spot free?" for many points: the blocking shapes are filed in a 25 m grid. */
export function freeGround(geo: CampusGeography, clear = { building: 1.5, road: 0.8, path: 0.4 }) {
  type Item = { kind: 'poly' | 'line'; pts: XZ[]; clear: number };
  const grid = new Map<string, Item[]>();
  const file = (item: Item, pad: number) => {
    const xs = item.pts.map((p) => p[0]), zs = item.pts.map((p) => p[1]);
    for (let cx = Math.floor((Math.min(...xs) - pad) / CELL); cx <= Math.floor((Math.max(...xs) + pad) / CELL); cx++) {
      for (let cz = Math.floor((Math.min(...zs) - pad) / CELL); cz <= Math.floor((Math.max(...zs) + pad) / CELL); cz++) {
        const k = `${cx},${cz}`;
        const list = grid.get(k);
        if (list) list.push(item);
        else grid.set(k, [item]);
      }
    }
  };
  for (const b of geo.buildings) file({ kind: 'poly', pts: b.footprint, clear: clear.building }, clear.building);
  for (const r of geo.roads) file({ kind: 'line', pts: r.points, clear: r.width / 2 + clear.road }, r.width / 2 + clear.road);
  for (const p of geo.paths) file({ kind: 'line', pts: p.points, clear: p.width / 2 + clear.path }, p.width / 2 + clear.path);
  for (const a of geo.areas) {
    if (a.kind === 'grass' || a.kind === 'garden' || a.kind === 'sports_centre') continue;
    file({ kind: 'poly', pts: a.polygon, clear: 0.5 }, 0.5);
  }
  const campus = geo.campusAreas.map((a) => a.polygon);
  return (x: number, z: number) => {
    if (!campus.some((p) => pointInPolygon(x, z, p))) return false;
    for (const it of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      if (it.kind === 'line') {
        if (distanceToPolyline(x, z, it.pts) < it.clear) return false;
      } else if (pointInPolygon(x, z, it.pts) || distanceToPolyline(x, z, [...it.pts, it.pts[0]]) < it.clear) return false;
    }
    return true;
  };
}

/**
 * Tufts round the trees (`trees`: their positions) and scattered over the open ground, and beds
 * of 8-20 flowers a few metres from the buildings.
 */
export function scatterPlants(geo: CampusGeography, trees: readonly { x: number; z: number }[], opts = { tufts: 5000, beds: 150 }, seed = 20261207): Plant[] {
  const rand = seededRandom(seed);
  const free = freeGround(geo);
  const plants: Plant[] = [];
  const tuft = (x: number, z: number) => plants.push({ x, z, kind: 0, scale: 0.8 + rand() * 0.9, yaw: rand() * Math.PI * 2, tint: rand() });

  // 1. grass round the foot of the trees (half the tufts)
  const nearTrees = Math.round(opts.tufts / 2);
  for (let tries = 0; plants.length < nearTrees && tries < nearTrees * 4 && trees.length; tries++) {
    const t = trees[Math.floor(rand() * trees.length)];
    const a = rand() * Math.PI * 2, r = 2 + rand() * 5;
    const x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r;
    if (free(x, z)) tuft(x, z);
  }

  // 2. the rest over the open ground
  const pts = geo.campusAreas.flatMap((a) => a.polygon);
  const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
  const [z0, z1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  for (let tries = 0; plants.length < opts.tufts && tries < opts.tufts * 12; tries++) {
    const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0);
    if (free(x, z)) tuft(x, z);
  }

  // 3. flower beds beside the buildings
  const buildings = geo.buildings.filter((b) => b.footprint.length >= 3);
  for (let bed = 0, tries = 0; bed < opts.beds && tries < opts.beds * 20 && buildings.length; tries++) {
    const b = buildings[Math.floor(rand() * buildings.length)];
    const i = Math.floor(rand() * b.footprint.length);
    const [ax, az] = b.footprint[i];
    const [bx, bz] = b.footprint[(i + 1) % b.footprint.length];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 6) continue;
    // a point a few metres out from the middle part of a wall, on whichever side is outside
    const s = 0.2 + rand() * 0.6, out = 3.5 + rand() * 3;
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    let cx = ax + (bx - ax) * s + nx * out, cz = az + (bz - az) * s + nz * out;
    if (pointInPolygon(cx, cz, b.footprint) || !free(cx, cz)) {
      cx = ax + (bx - ax) * s - nx * out;
      cz = az + (bz - az) * s - nz * out;
      if (pointInPolygon(cx, cz, b.footprint) || !free(cx, cz)) continue;
    }
    bed++;
    const tint = rand();
    const n = 8 + Math.floor(rand() * 13);
    for (let k = 0; k < n; k++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 2.6;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (free(x, z)) plants.push({ x, z, kind: 1, scale: 0.85 + rand() * 0.4, yaw: rand() * Math.PI * 2, tint });
    }
  }
  return plants;
}
