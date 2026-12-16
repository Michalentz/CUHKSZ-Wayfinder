import type { XZ } from '../types/geography';
import type { Access, WalkNetworkData, WalkPath, WalkPiece, WalkWay } from '../types/navigation';
import { pointInPolygon } from '../utils/geometry2d';

/**
 * Walking times (decision D26; the AI's choices, not published figures):
 * 4.5 km/h on the flat, slower uphill and on steep downhill by Tobler's hiking function
 * (W. Tobler, 1993) on the smoothed SRTM terrain, steps at 60 % of that speed, slopes capped at
 * 30 % because the 30 m terrain grid cannot resolve steeper ground.
 */
export const WALK = {
  flatMps: 4.5 / 3.6,
  stepsFactor: 0.6,
  maxSlope: 0.3,
} as const;

/** Tobler's hiking function, scaled so that level ground gives 1. */
export function toblerFactor(slope: number): number {
  const s = Math.max(-WALK.maxSlope, Math.min(WALK.maxSlope, slope));
  return Math.exp(-3.5 * Math.abs(s + 0.05)) / Math.exp(-3.5 * 0.05);
}

interface Edge {
  a: number;
  b: number;
  way: number;
  length: number;
}

/** Shortest-time search from a set of seed points (forward) or towards them (reverse). */
export interface Search {
  reverse: boolean;
  /** seconds from the seeds to each node (reverse: from each node to the seeds) */
  dist: Float64Array;
  /** the edge used to reach each node, -1 at a seed node, -2 if unreached */
  via: Int32Array;
  /** for seed nodes, which access they were seeded from */
  seedOf: Int32Array;
  seeds: Access[];
}

/** Minimal binary heap of [priority, node]. */
class Heap {
  private p: number[] = [];
  private n: number[] = [];
  get size() { return this.p.length; }
  push(pri: number, node: number) {
    const { p, n } = this;
    p.push(pri); n.push(node);
    let i = p.length - 1;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (p[j] <= p[i]) break;
      [p[i], p[j]] = [p[j], p[i]]; [n[i], n[j]] = [n[j], n[i]];
      i = j;
    }
  }
  pop(): [number, number] {
    const { p, n } = this;
    const top: [number, number] = [p[0], n[0]];
    const lp = p.pop()!; const ln = n.pop()!;
    if (p.length) {
      p[0] = lp; n[0] = ln;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1; const r = l + 1;
        let m = i;
        if (l < p.length && p[l] < p[m]) m = l;
        if (r < p.length && p[r] < p[m]) m = r;
        if (m === i) break;
        [p[i], p[m]] = [p[m], p[i]]; [n[i], n[m]] = [n[m], n[i]];
        i = m;
      }
    }
    return top;
  }
}

const lerp = (a: XZ, b: XZ, t: number): XZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const dist = (a: XZ, b: XZ) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Closest point to p on segment ab, as a fraction along it. */
function project(p: XZ, a: XZ, b: XZ): number {
  const dx = b[0] - a[0]; const dz = b[1] - a[1];
  const L = dx * dx + dz * dz;
  return L === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L));
}

/**
 * The pedestrian network from OpenStreetMap, with times from the terrain. Pure: give it the
 * network data and a height function, and the same question always gets the same answer.
 */
export class WalkGraph {
  readonly nodes: readonly XZ[];
  readonly heights: Float64Array;
  readonly ways: readonly WalkWay[];
  readonly edges: Edge[];
  /** edge indices at each node */
  readonly adj: number[][];
  readonly degree: Int32Array;
  /** seconds to walk each edge from a to b, and from b to a */
  private readonly secAB: Float64Array;
  private readonly secBA: Float64Array;
  private readonly heightAt: (x: number, z: number) => number;

  constructor(data: WalkNetworkData, heightAt: (x: number, z: number) => number) {
    this.nodes = data.nodes;
    this.ways = data.ways;
    this.heightAt = heightAt;
    this.heights = Float64Array.from(data.nodes, ([x, z]) => heightAt(x, z));
    this.edges = data.edges.map(([a, b, way]) => ({ a, b, way, length: dist(data.nodes[a], data.nodes[b]) }));
    this.adj = data.nodes.map(() => []);
    this.edges.forEach((e, i) => { this.adj[e.a].push(i); this.adj[e.b].push(i); });
    this.degree = Int32Array.from(this.adj, (l) => l.length);
    this.secAB = new Float64Array(this.edges.length);
    this.secBA = new Float64Array(this.edges.length);
    this.edges.forEach((e, i) => {
      const rise = this.heights[e.b] - this.heights[e.a];
      this.secAB[i] = this.walkSeconds(e.length, rise, e.way);
      this.secBA[i] = this.walkSeconds(e.length, -rise, e.way);
    });
  }

  private walkSeconds(length: number, rise: number, way: number): number {
    if (length < 1e-6) return 0;
    const v = WALK.flatMps * toblerFactor(rise / length) * (this.ways[way].kind === 'steps' ? WALK.stepsFactor : 1);
    return length / v;
  }

  /** Seconds to walk the whole edge starting from node `from`. */
  edgeSeconds(e: number, from: number): number {
    return from === this.edges[e].a ? this.secAB[e] : this.secBA[e];
  }

  other(e: number, n: number): number {
    const ed = this.edges[e];
    return ed.a === n ? ed.b : ed.a;
  }

  pointOn(e: number, t: number): XZ {
    const ed = this.edges[e];
    return lerp(this.nodes[ed.a], this.nodes[ed.b], t);
  }

  // ---------- where places meet the network ----------

  /** Access points near a single point (a stop's kerb, a gate). */
  accessesForPoint(p: XZ, slackM = 10, max = 4): Access[] {
    const found = this.edges.map((ed, i) => {
      const t = project(p, this.nodes[ed.a], this.nodes[ed.b]);
      const q = this.pointOn(i, t);
      return { edge: i, t, point: q, connector: [p, q] as XZ[], connectorM: dist(p, q) };
    });
    return pickAccesses(found, slackM, max);
  }

  /** Access points round a building outline: the nearest stretch of each nearby edge. */
  accessesForPolygon(poly: readonly XZ[], slackM = 25, max = 8): Access[] {
    const n = poly.length;
    const found = this.edges.map((ed, i) => {
      const A = this.nodes[ed.a]; const B = this.nodes[ed.b];
      // an edge that passes through the building (a passage) is reached inside it
      for (const t of [0, 0.5, 1]) {
        const q = lerp(A, B, t);
        if (pointInPolygon(q[0], q[1], poly)) return { edge: i, t, point: q, connector: [q, q] as XZ[], connectorM: 0 };
      }
      let best = { d: Infinity, t: 0, from: A as XZ };
      for (let k = 0; k < n; k++) {
        const v = poly[k];
        const t = project(v, A, B);
        const d = dist(v, lerp(A, B, t));
        if (d < best.d) best = { d, t, from: v };
      }
      for (const [t, q] of [[0, A], [1, B]] as const) {
        for (let k = 0; k < n; k++) {
          const u = project(q, poly[k], poly[(k + 1) % n]);
          const w = lerp(poly[k], poly[(k + 1) % n], u);
          const d = dist(q, w);
          if (d < best.d) best = { d, t, from: w };
        }
      }
      const q = lerp(A, B, best.t);
      return { edge: i, t: best.t, point: q, connector: [best.from, q] as XZ[], connectorM: best.d };
    });
    return pickAccesses(found, slackM, max);
  }

  // ---------- search ----------

  /**
   * Dijkstra from the accesses (forward: times from them; reverse: times to them). The graph is
   * small (under a thousand nodes), so plain Dijkstra answers in well under a millisecond.
   */
  search(seeds: Access[], reverse = false): Search {
    const N = this.nodes.length;
    const d = new Float64Array(N).fill(Infinity);
    const via = new Int32Array(N).fill(-2);
    const seedOf = new Int32Array(N).fill(-1);
    const heap = new Heap();
    seeds.forEach((s, k) => {
      const e = this.edges[s.edge];
      const c = s.connectorM / WALK.flatMps;
      // forward: from the access point along the edge to a node; reverse: from the node to it
      const toA = c + s.t * (reverse ? this.secAB[s.edge] : this.secBA[s.edge]);
      const toB = c + (1 - s.t) * (reverse ? this.secBA[s.edge] : this.secAB[s.edge]);
      for (const [n, v] of [[e.a, toA], [e.b, toB]] as const) {
        if (v < d[n]) { d[n] = v; via[n] = -1; seedOf[n] = k; heap.push(v, n); }
      }
    });
    while (heap.size) {
      const [dn, n] = heap.pop();
      if (dn > d[n]) continue;
      for (const e of this.adj[n]) {
        const m = this.other(e, n);
        // reverse search: the walker goes from m to n
        const w = reverse ? this.edgeSeconds(e, m) : this.edgeSeconds(e, n);
        const v = dn + w;
        if (v < d[m]) { d[m] = v; via[m] = e; seedOf[m] = -1; heap.push(v, m); }
      }
    }
    return { reverse, dist: d, via, seedOf, seeds };
  }

  /**
   * Best way to reach access `acc` in a search: through node a or b of its edge, or straight
   * along the edge from a seed on the same edge. Seconds include both connectors.
   */
  finish(s: Search, acc: Access): { seconds: number; node: number | null; seed: number } {
    const e = this.edges[acc.edge];
    const c = acc.connectorM / WALK.flatMps;
    // forward: node -> access point; reverse: access point -> node
    const fromA = acc.t * (s.reverse ? this.secBA[acc.edge] : this.secAB[acc.edge]);
    const fromB = (1 - acc.t) * (s.reverse ? this.secAB[acc.edge] : this.secBA[acc.edge]);
    let best = { seconds: Infinity, node: null as number | null, seed: -1 };
    if (s.dist[e.a] + fromA < best.seconds) best = { seconds: s.dist[e.a] + fromA, node: e.a, seed: -1 };
    if (s.dist[e.b] + fromB < best.seconds) best = { seconds: s.dist[e.b] + fromB, node: e.b, seed: -1 };
    s.seeds.forEach((sd, k) => {
      if (sd.edge !== acc.edge) return;
      const forwardAlong = s.reverse ? acc.t < sd.t : sd.t < acc.t; // walking from a towards b
      const along = Math.abs(sd.t - acc.t) * (forwardAlong ? this.secAB[acc.edge] : this.secBA[acc.edge]);
      const v = sd.connectorM / WALK.flatMps + along;
      if (v < best.seconds) best = { seconds: v, node: null, seed: k };
    });
    if (best.seconds < Infinity) best.seconds += c;
    return best;
  }

  /** The best of several accesses (for example the entrances round a building). */
  finishAny(s: Search, accs: Access[]): { seconds: number; access: number } {
    let best = { seconds: Infinity, access: -1 };
    accs.forEach((a, i) => {
      const f = this.finish(s, a);
      if (f.seconds < best.seconds) best = { seconds: f.seconds, access: i };
    });
    return best;
  }

  /** Walking route between two sets of accesses, or null if none connects. */
  route(from: Access[], to: Access[]): WalkPath | null {
    if (!from.length || !to.length) return null;
    const s = this.search(from);
    const { access } = this.finishAny(s, to);
    return access < 0 ? null : this.pathTo(s, to[access]);
  }

  /**
   * The walk found by a search to access `acc`, in walking order: from the seed to `acc` for a
   * forward search, from `acc` to the seed for a reverse one.
   */
  pathTo(s: Search, acc: Access): WalkPath {
    const f = this.finish(s, acc);
    if (f.seconds === Infinity) throw new Error('access not reached');
    // walk back from acc to the seed, collecting pieces (in seed -> acc order, reversed later)
    const back: WalkPiece[] = [];
    let seed: Access;
    if (f.node === null) {
      seed = s.seeds[f.seed];
      back.push(this.partial(acc.edge, seed.t, acc.t));
    } else {
      back.push(this.partial(acc.edge, f.node === this.edges[acc.edge].a ? 0 : 1, acc.t));
      let n = f.node;
      while (s.via[n] >= 0) {
        const e = s.via[n];
        const m = this.other(e, n);
        back.push(this.partial(e, m === this.edges[e].a ? 0 : 1, n === this.edges[e].a ? 0 : 1, n));
        n = m;
      }
      seed = s.seeds[s.seedOf[n]];
      back.push(this.partial(seed.edge, seed.t, n === this.edges[seed.edge].a ? 0 : 1, n));
    }
    // seed -> acc order, with the connectors at both ends
    const mid = back.reverse();
    let pieces: WalkPiece[] = [this.connector(seed.connector), ...mid, this.connector([...acc.connector].reverse())];
    if (s.reverse) pieces = pieces.reverse().map((p) => this.reversePiece(p));
    pieces = pieces.filter((p) => p.lengthM > 0.05);
    return summarise(pieces);
  }

  private connector(points: XZ[]): WalkPiece {
    const lengthM = dist(points[0], points[points.length - 1]);
    return { kind: 'connector', points, lengthM, seconds: lengthM / WALK.flatMps, climbM: 0, descentM: 0 };
  }

  /** Edge e from fraction t0 to fraction t1 (seed -> acc order). */
  private partial(e: number, t0: number, t1: number, endNode?: number): WalkPiece {
    const ed = this.edges[e];
    const p0 = this.pointOn(e, t0); const p1 = this.pointOn(e, t1);
    const h0 = this.heights[ed.a] + (this.heights[ed.b] - this.heights[ed.a]) * t0;
    const h1 = this.heights[ed.a] + (this.heights[ed.b] - this.heights[ed.a]) * t1;
    const frac = Math.abs(t1 - t0);
    const seconds = frac * (t1 >= t0 ? this.secAB[e] : this.secBA[e]);
    const end = endNode ?? (t1 === 0 ? ed.a : t1 === 1 ? ed.b : undefined);
    return {
      kind: this.ways[ed.way].kind, way: ed.way, points: [p0, p1], endNode: end,
      lengthM: frac * ed.length, seconds, climbM: Math.max(0, h1 - h0), descentM: Math.max(0, h0 - h1),
    };
  }

  /** The same piece walked the other way (its time recomputed for the opposite slope). */
  private reversePiece(p: WalkPiece): WalkPiece {
    const points = [...p.points].reverse();
    const startNode = this.nodeAt(p.points[0]);
    if (p.kind === 'connector') return { ...p, points, endNode: undefined };
    const rise = p.descentM - p.climbM;
    return {
      ...p, points, endNode: startNode,
      seconds: this.walkSeconds(p.lengthM, rise, p.way!), climbM: p.descentM, descentM: p.climbM,
    };
  }

  private nodeAt(q: XZ): number | undefined {
    // pieces start on a node when they start at an end of their edge; nodes are 0.1 m apart at least
    for (let i = 0; i < this.nodes.length; i++) if (dist(this.nodes[i], q) < 0.01) return i;
    return undefined;
  }

  /** Height of the ground at a point, for drawing. */
  height(p: XZ): number {
    return this.heightAt(p[0], p[1]);
  }
}

function pickAccesses(found: Access[], slackM: number, max: number): Access[] {
  found.sort((a, b) => a.connectorM - b.connectorM);
  const best = found[0]?.connectorM ?? Infinity;
  return found.filter((a) => a.connectorM <= best + slackM).slice(0, max);
}

function summarise(pieces: WalkPiece[]): WalkPath {
  const points: XZ[] = [];
  for (const p of pieces) {
    for (const q of p.points) {
      const last = points[points.length - 1];
      if (!last || dist(last, q) > 0.01) points.push(q);
    }
  }
  const sum = (k: 'lengthM' | 'seconds' | 'climbM' | 'descentM') => pieces.reduce((s, p) => s + p[k], 0);
  return {
    pieces, points,
    distanceM: sum('lengthM'), seconds: sum('seconds'),
    connectorM: pieces.filter((p) => p.kind === 'connector').reduce((s, p) => s + p.lengthM, 0),
    climbM: sum('climbM'), descentM: sum('descentM'),
  };
}
