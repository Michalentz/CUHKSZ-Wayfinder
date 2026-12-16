import { terrain } from '../../data/campus';
import { geography } from '../../data/geography';
import { OVER_ROAD_M } from '../../services/traffic';
import { distanceToPolyline } from '../../utils/geometry2d';
import { smoothstep } from '../../services/skyPalette';

const inner = geography.terrain;
const IX0 = inner.originX, IZ0 = inner.originZ;
const IX1 = inner.originX + (inner.cols - 1) * inner.stepX, IZ1 = inner.originZ + (inner.rows - 1) * inner.stepZ;

/** Distance inside the campus terrain grid's rectangle (negative outside). */
export const insideInner = (x: number, z: number) => Math.min(x - IX0, IX1 - x, z - IZ0, IZ1 - z);

/**
 * Scenery roads lie under the campus roads (CONFIG.roadLift 0.25), so where one joins a campus
 * road the campus road, with its markings, is drawn over the end.
 */
export const SCENERY_ROAD_LIFT = 0.12;

/**
 * Extra lift beyond the campus grid, where the ground mesh is coarser (30 m) and could otherwise
 * show through a road on a curving hillside.
 */
export const sceneryLift = (x: number, z: number) => 0.6 * smoothstep(0, 60, -insideInner(x, z));

/** Over a campus road a bridge deck stays OVER_ROAD_M above it (and gets there smoothly). */
export function overCampusRoad(x: number, z: number): number {
  let best = -Infinity;
  for (const r of geography.roads) {
    const d = distanceToPolyline(x, z, r.points) - r.width / 2;
    if (d < 12) best = Math.max(best, terrain.heightAt(x, z) + OVER_ROAD_M * (1 - Math.max(0, d) / 12));
  }
  return best;
}
