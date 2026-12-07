import type { BuildingBlock, CampusStructure, MappedBuildingRecord } from '../types/buildings';
import type { XZ } from '../types/geography';

/** A flat [x, z, x, z, ...] ring as points. */
export function ringOf(flat: readonly number[]): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
  return out;
}

/** Area (always positive) and area-weighted centroid of a ring. */
export function ringAreaCentroid(ring: readonly XZ[]): { area: number; centroid: XZ } {
  let a = 0, cx = 0, cz = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, z0] = ring[i];
    const [x1, z1] = ring[(i + 1) % ring.length];
    const c = x0 * z1 - x1 * z0;
    a += c;
    cx += (x0 + x1) * c;
    cz += (z0 + z1) * c;
  }
  if (Math.abs(a) < 1e-9) {
    const n = ring.length || 1;
    return { area: 0, centroid: [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n] };
  }
  return { area: Math.abs(a / 2), centroid: [cx / (3 * a), cz / (3 * a)] };
}

/**
 * The blocks of a campus building drawn from its OSM building parts (D41). A HOST piece, the part
 * of the footprint no OSM part covers, keeps the building's own height.
 */
export function blocksFromParts(records: readonly MappedBuildingRecord[], ownHeightM: number): BuildingBlock[] {
  return records.map((r) => ({
    footprint: ringOf(r.p),
    holes: (r.h ?? []).map(ringOf),
    baseM: r.host ? 0 : r.b ?? 0,
    topM: r.host ? ownHeightM : r.t ?? ownHeightM,
    ...(r.k ? { kind: r.k } : {}),
  }));
}

/** Mapped structures on the campus with no entry of their own (D41), one block each. */
export function structuresFrom(records: readonly MappedBuildingRecord[]): CampusStructure[] {
  return records.map((r) => {
    const footprint = ringOf(r.p);
    const holes = (r.h ?? []).map(ringOf);
    const { area, centroid } = ringAreaCentroid(footprint);
    const block: BuildingBlock = { footprint, holes, baseM: r.b ?? 0, topM: r.t ?? 0, ...(r.k ? { kind: r.k } : {}) };
    return {
      id: r.id, footprint, holes, centroid, areaM2: Math.round(area), heightM: block.topM, blocks: [block],
      footprintSource: r.f, heightSource: r.s,
    };
  });
}
