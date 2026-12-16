import type { CampusArea, CampusAreaId, XZ } from '../types/geography';
import { distanceToPolygonEdge, pointInPolygon } from '../utils/geometry2d';
import { latLonToLocal } from '../utils/coordinates';
import type { Place } from './places';
import { bearing } from './walkDirections';
import type { WalkGraph } from './walkGraph';

/**
 * "My location": the device's position (W3C Geolocation, WGS-84) as a place routes can start or
 * end at. The position stays on the device; nothing here sends it anywhere (D30).
 */
export const MY_LOCATION_ID = 'me';

/** Farther than this from every mapped path, the app gives no walking route, only the direction. */
export const MAX_CONNECTOR_M = 250;
/**
 * "My location" counts as on the campus within this distance of a campus outline (gates stand on
 * the outlines, and the position may be tens of metres out)...
 */
export const ON_CAMPUS_MARGIN_M = 50;
/** ...or this close to the mapped walking network (University Drive's pavements between the areas). */
export const ON_NETWORK_M = 20;
/** Plan again once the walker has moved this far... */
export const REPLAN_MOVE_M = 10;
/** ...but not more often than this. */
export const REPLAN_MIN_S = 3;

export interface LocationFix {
  lat: number;
  lon: number;
  xz: XZ;
  /** radius (m) of 95 % confidence the browser reports */
  accuracyM: number;
  /** epoch ms of the reading */
  at: number;
  /** set by the page link (?loc=), not by the device */
  demo: boolean;
}

export function fixFrom(lat: number, lon: number, accuracyM: number, at: number, demo = false): LocationFix {
  return { lat, lon, xz: latLonToLocal(lat, lon), accuracyM: Math.max(0, accuracyM), at, demo };
}

/**
 * ?loc=LAT,LON puts "my location" at that point, for demonstrations away from the campus; the
 * app labels it. Only points within about 10 km of the campus are accepted.
 */
/**
 * ?loc=bus:L2 makes "my location" ride along with a simulated bus of that line, to show the
 * "on the bus" message without riding one (labelled as a demonstration).
 */
export function parseDemoBus(search: string): string | null {
  const v = new URLSearchParams(search).get('loc');
  const m = v?.match(/^\s*bus:\s*([A-Za-z0-9-]+)\s*$/);
  return m ? m[1].toUpperCase().replace(/^L1-?SUPPORT$/, 'L1S') : null;
}

export function parseDemoLocation(search: string): { lat: number; lon: number } | null {
  const v = new URLSearchParams(search).get('loc');
  const m = v?.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (Math.abs(lat - 22.69) > 0.1 || Math.abs(lon - 114.2) > 0.1) return null;
  return { lat, lon };
}

export function areaAt(areas: readonly CampusArea[], p: XZ): CampusAreaId | null {
  return areas.find((a) => pointInPolygon(p[0], p[1], a.polygon))?.id ?? null;
}

/** Straight-line distance (m) to the nearest campus outline; 0 inside one. */
export function distanceToCampus(areas: readonly CampusArea[], p: XZ): number {
  if (areaAt(areas, p)) return 0;
  return Math.min(...areas.map((a) => distanceToPolygonEdge(p[0], p[1], a.polygon)));
}

/** The device's position as a place. */
export function myLocationPlace(fix: LocationFix, areas: readonly CampusArea[]): Place {
  return { id: MY_LOCATION_ID, kind: 'me', nameEn: 'My location', nameZh: '我的位置', aliases: [], area: areaAt(areas, fix.xz), anchor: fix.xz };
}

/** How far (m) the position is from the nearest mapped path, and whether a route can start there. */
export function reachOf(graph: WalkGraph, p: XZ): { connectorM: number; routable: boolean } {
  const acc = graph.accessesForPoint(p, 0, 1)[0];
  const connectorM = acc ? acc.connectorM : Infinity;
  return { connectorM, routable: connectorM <= MAX_CONNECTOR_M };
}

/**
 * Whether a route can start (or end) at the position: only on the campus (owner, Prompt 15, D38).
 * Off the campus the app says so and asks for a starting point on the campus instead.
 */
export function onCampus(areas: readonly CampusArea[], graph: WalkGraph, p: XZ): boolean {
  if (distanceToCampus(areas, p) <= ON_CAMPUS_MARGIN_M) return true;
  return reachOf(graph, p).connectorM <= ON_NETWORK_M;
}

/** The point `d` metres along a polyline (its end if shorter). */
export function pointAlong(points: readonly XZ[], d: number): XZ {
  let left = d;
  for (let i = 1; i < points.length; i++) {
    const [x0, z0] = points[i - 1];
    const [x1, z1] = points[i];
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (L >= left && L > 0) return [x0 + ((x1 - x0) * left) / L, z0 + ((z1 - z0) * left) / L];
    left -= L;
  }
  return points[points.length - 1];
}

/** Length of a polyline (m). */
export const lengthOf = (points: readonly XZ[]) => points.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);

/**
 * Which way to go from `me` along a route that starts there: the compass bearing (0 = north,
 * clockwise) towards the point `lookAheadM` along it.
 */
export function headingAlong(route: readonly XZ[], me: XZ, lookAheadM = 20): number {
  const ahead = pointAlong(route, lookAheadM);
  if (Math.hypot(ahead[0] - me[0], ahead[1] - me[1]) < 1) return bearing(me, pointAlong(route, lookAheadM * 3));
  return bearing(me, ahead);
}

/** How far (m) along a polyline its nearest point to `p` lies. */
export function progressAlong(points: readonly XZ[], p: XZ): number {
  let best = Infinity;
  let at = 0;
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, z0] = points[i - 1];
    const dx = points[i][0] - x0;
    const dz = points[i][1] - z0;
    const L2 = dx * dx + dz * dz;
    const L = Math.sqrt(L2);
    const t = L2 > 0 ? Math.min(1, Math.max(0, ((p[0] - x0) * dx + (p[1] - z0) * dz) / L2)) : 0;
    const d = Math.hypot(x0 + dx * t - p[0], z0 + dz * t - p[1]);
    if (d < best - 1e-9) {
      best = d;
      at = walked + t * L;
    }
    walked += L;
  }
  return at;
}

/**
 * Which way the route runs just ahead of `me` (compass bearing), for a heading-up map: along the
 * route from `fromM` to `toM` beyond the nearest point on it, so a short way onto the path at the
 * start does not turn the map away from the path itself.
 */
export function routeDirection(route: readonly XZ[], me: XZ, fromM = 8, toM = 35): number {
  const s = progressAlong(route, me);
  const a = pointAlong(route, s + fromM);
  const b = pointAlong(route, s + toM);
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1) return headingAlong(route, me);
  return bearing(a, b);
}

/** Rotation (degrees clockwise) of an "ahead" arrow on a phone facing `headingDeg`. */
export function arrowRelative(bearingDeg: number, headingDeg: number): number {
  return (((bearingDeg - headingDeg) % 360) + 360) % 360;
}

/** The nearest place of a kind, by straight line (for directions to the campus from outside it). */
export function nearestPlace(places: readonly Place[], p: XZ, kind: Place['kind']): { place: Place; distanceM: number } | null {
  let best: { place: Place; distanceM: number } | null = null;
  for (const q of places) {
    if (q.kind !== kind) continue;
    const d = Math.hypot(q.anchor[0] - p[0], q.anchor[1] - p[1]);
    if (!best || d < best.distanceM) best = { place: q, distanceM: d };
  }
  return best;
}

/** Compass heading of the device from a DeviceOrientation event, corrected for screen rotation. */
export function headingFromOrientation(
  e: { alpha: number | null; absolute?: boolean; webkitCompassHeading?: number },
  screenAngleDeg: number,
): number | null {
  let h: number | null = null;
  if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) h = e.webkitCompassHeading;
  else if (e.absolute && e.alpha !== null) h = 360 - e.alpha;
  if (h === null) return null;
  return (((h + screenAngleDeg) % 360) + 360) % 360;
}
