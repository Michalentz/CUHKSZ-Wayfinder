import type { XZ } from '../types/geography';
import type { WalkPath, WalkPiece, WayKind } from '../types/navigation';
import { distanceToPolygonEdge, pointInPolygon } from '../utils/geometry2d';
import type { WalkGraph } from './walkGraph';

export type Turn = 'straight' | 'slight-left' | 'slight-right' | 'left' | 'right' | 'sharp-left' | 'sharp-right';
export type Compass = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';
/** How a stretch is described: paths (footways, pavements, cycle paths), roads, steps, crossings. */
export type Along = 'path' | 'road' | 'steps' | 'crossing';

export interface WalkStep {
  kind: 'depart' | 'turn' | 'steps' | 'cross' | 'arrive';
  turn?: Turn;
  /** compass direction at the start (depart) */
  heading?: Compass;
  along?: Along;
  /** OSM name of the way, where it has one */
  name?: string;
  nameEn?: string;
  universityDrive?: boolean;
  covered?: boolean;
  distanceM: number;
  seconds: number;
  /** where the step begins */
  at: XZ;
  points: XZ[];
  /** a named building next to the turn, as a landmark */
  landmarkId?: string;
  /** unmapped stretch at the start (depart) or end (arrive) */
  connectorM?: number;
}

export interface Landmark {
  id: string;
  footprint: readonly XZ[];
}

/** turns sharper than this at a junction get their own instruction (degrees) */
const TURN_DEG = 35;
/** stretches shorter than this are folded into the one before (metres) */
const MIN_RUN_M = 8;
/** a landmark must be this close to the turn (metres) */
const LANDMARK_M = 35;

const alongOf = (k: WayKind): Along => (k === 'steps' ? 'steps' : k === 'crossing' ? 'crossing' : k === 'road' ? 'road' : 'path');

/** Compass bearing in degrees (0 = north, clockwise) from a to b; z points south. */
export function bearing(a: XZ, b: XZ): number {
  return ((Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / Math.PI + 360) % 360;
}

export function compassOf(deg: number): Compass {
  return (['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const)[Math.round(deg / 45) % 8];
}

/** Turn from one bearing to another; positive = clockwise = to the right on a north-up map. */
export function turnOf(from: number, to: number): Turn {
  const d = ((to - from + 540) % 360) - 180;
  const a = Math.abs(d);
  if (a < 20) return 'straight';
  const side = d > 0 ? 'right' : 'left';
  if (a < 55) return `slight-${side}`;
  if (a < 135) return side;
  return `sharp-${side}`;
}

/** Point `m` metres along a polyline from its start (or from its end, backwards). */
function pointAlong(pts: readonly XZ[], m: number, fromEnd = false): XZ {
  const p = fromEnd ? [...pts].reverse() : pts;
  let left = m;
  for (let i = 1; i < p.length; i++) {
    const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (d >= left) {
      const t = d ? left / d : 0;
      return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t];
    }
    left -= d;
  }
  return p[p.length - 1];
}

/** Direction of travel at the start or the end of a polyline, smoothed over about 10 m. */
function headingAt(pts: readonly XZ[], end: boolean): number {
  return end ? bearing(pointAlong(pts, 10, true), pts[pts.length - 1]) : bearing(pts[0], pointAlong(pts, 10));
}

interface Run {
  along: Along;
  pieces: WalkPiece[];
  points: XZ[];
  lengthM: number;
  seconds: number;
}

function joinPoints(pieces: WalkPiece[]): XZ[] {
  const out: XZ[] = [];
  for (const p of pieces) for (const q of p.points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(last[0] - q[0], last[1] - q[1]) > 0.01) out.push(q);
  }
  return out;
}

function makeRun(pieces: WalkPiece[], along: Along): Run {
  return {
    along, pieces, points: joinPoints(pieces),
    lengthM: pieces.reduce((s, p) => s + p.lengthM, 0), seconds: pieces.reduce((s, p) => s + p.seconds, 0),
  };
}

/**
 * Step-by-step directions for a walk: where to set off, each turn at a junction, steps and road
 * crossings, and the arrival. Turns at bends in a path with no junction are not announced.
 */
export function walkSteps(path: WalkPath, graph: WalkGraph, landmarks: readonly Landmark[] = []): WalkStep[] {
  const pcs = path.pieces;
  const startConn = pcs[0]?.kind === 'connector' ? pcs[0] : undefined;
  const endConn = pcs.length > 1 && pcs[pcs.length - 1].kind === 'connector' ? pcs[pcs.length - 1] : undefined;
  const mid = pcs.filter((p) => p !== startConn && p !== endConn);
  const steps: WalkStep[] = [];
  const startAt = (startConn?.points[0] ?? mid[0]?.points[0] ?? path.points[0]) as XZ;

  if (!mid.length) {
    // the two places meet the network at the same point: only the unmapped connectors remain
    steps.push({ kind: 'depart', heading: compassOf(bearing(path.points[0], path.points[path.points.length - 1])), distanceM: path.distanceM, seconds: path.seconds, at: startAt, points: path.points, connectorM: path.connectorM });
    steps.push({ kind: 'arrive', distanceM: 0, seconds: 0, at: path.points[path.points.length - 1], points: [], connectorM: 0 });
    return steps;
  }

  // ---- split the mapped part into runs at junction turns and changes of kind ----
  const runs: Run[] = [];
  let cur: WalkPiece[] = [mid[0]];
  let curAlong = alongOf(mid[0].kind as WayKind);
  for (let i = 1; i < mid.length; i++) {
    const p = mid[i];
    const along = alongOf(p.kind as WayKind);
    const node = mid[i - 1].endNode;
    const junction = node !== undefined && graph.degree[node] >= 3;
    const prevPts = joinPoints(cur);
    const turn = Math.abs(((headingAt(joinPoints(mid.slice(i, i + 8)), false) - headingAt(prevPts, true) + 540) % 360) - 180);
    if (along !== curAlong || (junction && turn >= TURN_DEG)) {
      runs.push(makeRun(cur, curAlong));
      cur = [p];
      curAlong = along;
    } else cur.push(p);
  }
  runs.push(makeRun(cur, curAlong));

  // ---- fold very short path and road stretches into their neighbours ----
  const merged: Run[] = [];
  for (const r of runs) {
    const prev = merged[merged.length - 1];
    const short = r.lengthM < MIN_RUN_M && (r.along === 'path' || r.along === 'road');
    if (prev && (short || (prev.along === r.along && prev.lengthM < MIN_RUN_M))) {
      merged[merged.length - 1] = makeRun([...prev.pieces, ...r.pieces], prev.lengthM >= r.lengthM || short ? prev.along : r.along);
    } else merged.push(r);
  }
  // a short first stretch is folded forwards instead
  if (merged.length > 1 && merged[0].lengthM < MIN_RUN_M && (merged[0].along === 'path' || merged[0].along === 'road')) {
    const [a, b] = merged;
    merged.splice(0, 2, makeRun([...a.pieces, ...b.pieces], b.along));
  }

  const describe = (r: Run) => {
    const longest = [...r.pieces].sort((a, b) => b.lengthM - a.lengthM)[0];
    const w = longest.way !== undefined ? graph.ways[longest.way] : undefined;
    return {
      along: r.along, name: w?.name, nameEn: w?.nameEn,
      universityDrive: r.pieces.some((p) => p.way !== undefined && graph.ways[p.way].universityDrive) || undefined,
      covered: r.pieces.every((p) => p.way !== undefined && graph.ways[p.way].covered) || undefined,
      distanceM: r.lengthM, seconds: r.seconds, points: r.points,
    };
  };

  merged.forEach((r, k) => {
    if (k === 0) {
      steps.push({
        kind: 'depart', heading: compassOf(headingAt(r.points, false)), at: startAt, connectorM: startConn?.lengthM ?? 0,
        ...describe(r), distanceM: r.lengthM + (startConn?.lengthM ?? 0), seconds: r.seconds + (startConn?.seconds ?? 0),
      });
      return;
    }
    const prev = merged[k - 1];
    const turn = turnOf(headingAt(prev.points, true), headingAt(r.points, false));
    const at = r.points[0];
    const landmark = nearestLandmark(at, landmarks);
    steps.push({
      kind: r.along === 'steps' ? 'steps' : r.along === 'crossing' ? 'cross' : 'turn',
      turn, at, landmarkId: landmark, ...describe(r),
    });
  });

  steps.push({
    kind: 'arrive', at: path.points[path.points.length - 1], points: endConn?.points ?? [],
    distanceM: endConn?.lengthM ?? 0, seconds: endConn?.seconds ?? 0, connectorM: endConn?.lengthM ?? 0,
  });
  return steps;
}

function nearestLandmark(p: XZ, landmarks: readonly Landmark[]): string | undefined {
  let best: { id: string; d: number } | undefined;
  for (const l of landmarks) {
    const d = pointInPolygon(p[0], p[1], l.footprint) ? 0 : distanceToPolygonEdge(p[0], p[1], l.footprint);
    if (d <= LANDMARK_M && (!best || d < best.d)) best = { id: l.id, d };
  }
  return best?.id;
}
