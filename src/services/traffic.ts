import type { SurroundingsData, XZ } from '../types/geography';
import { densify } from '../utils/geometry2d';

/**
 * The cars that drive by on the roads round the campus (owner, Prompt 14). Scenery only: they are
 * not traffic data. Like the buses they follow the clock alone, so every device shows the same
 * cars at the same moment; unlike the buses, nothing about them is measured (AI choice, SOURCE_AUDIT §7.4, M6-10).
 */

/** metres between the points a car's height is taken from (the road ribbons use the same) */
export const TRAFFIC_STEP_M = 8;
/** a bridge deck is at least this far above the ground under it */
export const DECK_CLEAR_M = 1.2;
/** cars in a tunnel stay at least this far under the hill */
const TUNNEL_DEPTH_M = 4;

type HeightAt = (x: number, z: number) => number;

function cumulative(pts: XZ[]): number[] {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return s;
}

/** a deck spans dips up to about twice this wide (a road, a stream) and follows broader ground */
const DECK_SPAN_M = 40;
/** clearance over a campus road the bridge crosses */
export const OVER_ROAD_M = 6;

/**
 * Bridge deck heights: the ground's upper envelope (highest ground within DECK_SPAN_M, smoothed),
 * DECK_CLEAR_M above it, meeting the ground at both ends. `minAt` can ask for more room at a point
 * (over a campus road). No source gives deck heights: an AI choice (SOURCE_AUDIT §7.4, M6-10).
 */
export function deckHeights(pts: XZ[], heightAt: HeightAt, minAt?: (x: number, z: number) => number): number[] {
  const s = cumulative(pts);
  const L = s[s.length - 1];
  const g = pts.map(([x, z]) => heightAt(x, z));
  const window = (i: number, f: (j: number) => void) => {
    for (let j = i; j >= 0 && s[i] - s[j] <= DECK_SPAN_M; j--) f(j);
    for (let j = i + 1; j < pts.length && s[j] - s[i] <= DECK_SPAN_M; j++) f(j);
  };
  const floor = minAt ? pts.map(([x, z]) => minAt(x, z)) : g;
  const env = g.map((_, i) => {
    let m = -Infinity;
    window(i, (j) => { m = Math.max(m, g[j], floor[j]); });
    return m;
  });
  return g.map((gi, i) => {
    let sum = 0, n = 0;
    window(i, (j) => { sum += env[j]; n++; });
    const want = Math.max(gi, sum / n) + DECK_CLEAR_M;
    const t = Math.min(1, Math.min(s[i], L - s[i]) / 30);
    return gi + (want - gi) * t * t * (3 - 2 * t);
  });
}

/** Tunnel heights: a straight line between the portals, kept under the hill. */
export function tunnelHeights(pts: XZ[], heightAt: HeightAt): number[] {
  const s = cumulative(pts);
  const L = s[s.length - 1] || 1;
  const h0 = heightAt(pts[0][0], pts[0][1]);
  const h1 = heightAt(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  return pts.map(([x, z], i) => {
    if (i === 0 || i === pts.length - 1) return heightAt(x, z);
    return Math.min(h0 + ((h1 - h0) * s[i]) / L, heightAt(x, z) - TUNNEL_DEPTH_M);
  });
}

export interface TrafficRoute {
  xs: Float32Array;
  ys: Float32Array;
  zs: Float32Array;
  /** distance along the route at each point */
  s: Float32Array;
  length: number;
  twoWay: boolean;
  major: boolean;
  width: number;
}

/** The drivable routes, densified, with the height of the road surface (or deck, or tunnel floor) at each point. */
export function buildTrafficRoutes(
  data: Pick<SurroundingsData, 'roads' | 'tunnels' | 'traffic'>, heightAt: HeightAt, lift: number, deckMinAt?: (x: number, z: number) => number,
): TrafficRoute[] {
  const routes: TrafficRoute[] = [];
  for (const r of data.traffic) {
    const xs: number[] = [], ys: number[] = [], zs: number[] = [];
    for (const [index, along] of r.parts) {
      const road = index >= 0 ? data.roads[index] : undefined;
      const tunnel = index < 0 ? data.tunnels[-1 - index] : undefined;
      const piece = road ?? tunnel;
      if (!piece) continue;
      const pts = densify(along ? piece.points : [...piece.points].reverse(), TRAFFIC_STEP_M);
      const hs = tunnel ? tunnelHeights(pts, heightAt) : road?.bridge ? deckHeights(pts, heightAt, deckMinAt) : pts.map(([x, z]) => heightAt(x, z));
      pts.forEach(([x, z], i) => {
        if (i === 0 && xs.length) return; // the joint is already there
        xs.push(x); zs.push(z); ys.push(hs[i] + (tunnel ? 0 : lift));
      });
    }
    if (xs.length < 2) continue;
    const pts = xs.map((x, i) => [x, zs[i]] as XZ);
    const s = cumulative(pts);
    routes.push({
      xs: Float32Array.from(xs), ys: Float32Array.from(ys), zs: Float32Array.from(zs), s: Float32Array.from(s),
      length: s[s.length - 1], twoWay: r.twoWay, major: r.class === 'major', width: r.width,
    });
  }
  return routes;
}

/** seconds between cars, metres per second, and the share of slots that have a car */
const FLOW = {
  major: { headwayS: 30, speed: 15, share: 0.55 },
  minor: { headwayS: 90, speed: 10, share: 0.35 },
};
/** a car's departure varies by up to this share of the headway either way (cars never catch up) */
const JITTER = 0.3;

/** A small integer hash to a number in [0, 1). */
export function hash01(a: number, b: number, c: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12; h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export interface CarState {
  route: number;
  /** distance along the route's points */
  s: number;
  /** 1 along the points, -1 against them */
  dir: 1 | -1;
  /** index into the car colours */
  colour: number;
  /** 0 … 1: cars grow in and shrink out at the ends of a route */
  fade: number;
}

/** Every car on the roads at time `tSec` (seconds), deterministic from the clock alone. */
export function carsAt(routes: TrafficRoute[], tSec: number, max = Infinity): CarState[] {
  const out: CarState[] = [];
  routes.forEach((r, ri) => {
    const f = r.major ? FLOW.major : FLOW.minor;
    for (const dir of r.twoWay ? ([1, -1] as const) : ([1] as const)) {
      const d = dir === 1 ? 0 : 1;
      const speed = f.speed * (0.85 + 0.3 * hash01(ri, d, -1));
      const phase = hash01(ri, d, -2) * f.headwayS;
      const travel = r.length / speed;
      const first = Math.floor((tSec - travel - phase) / f.headwayS) - 1;
      const last = Math.floor((tSec - phase) / f.headwayS) + 1;
      for (let n = first; n <= last; n++) {
        if (hash01(ri, d, n) >= f.share) continue;
        const start = phase + n * f.headwayS + (hash01(ri, d, n + 7919) - 0.5) * 2 * JITTER * f.headwayS;
        const along = (tSec - start) * speed;
        if (along < 0 || along > r.length) continue;
        const s = dir === 1 ? along : r.length - along;
        out.push({ route: ri, s, dir, colour: Math.floor(hash01(ri, d, n + 104729) * 1e6), fade: Math.min(1, along / 20, (r.length - along) / 20) });
        if (out.length >= max) return;
      }
    }
  });
  return out.slice(0, max);
}

/** Position, height and direction of travel at distance s along a route. */
export function poseAlong(r: TrafficRoute, s: number, dir: 1 | -1, out = { x: 0, y: 0, z: 0, tx: 1, tz: 0, slope: 0 }) {
  const arr = r.s;
  let lo = 0, hi = arr.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= s) lo = mid; else hi = mid;
  }
  const seg = arr[hi] - arr[lo] || 1;
  const t = Math.min(1, Math.max(0, (s - arr[lo]) / seg));
  out.x = r.xs[lo] + (r.xs[hi] - r.xs[lo]) * t;
  out.y = r.ys[lo] + (r.ys[hi] - r.ys[lo]) * t;
  out.z = r.zs[lo] + (r.zs[hi] - r.zs[lo]) * t;
  out.tx = ((r.xs[hi] - r.xs[lo]) / seg) * dir;
  out.tz = ((r.zs[hi] - r.zs[lo]) / seg) * dir;
  out.slope = ((r.ys[hi] - r.ys[lo]) / seg) * dir;
  return out;
}
