import type { XZ } from '../types/geography';

/**
 * Where the tunnel portals stand, in plan (D33; owner, Prompt 16: "fix these colliding tunnels").
 * Each end of a tunnel gets a dark arched mouth in a concrete headwall. Where two one-way bores run
 * side by side, their own headwalls would cut through each other, and OSM often ends the two
 * bores a few metres apart along the road. So bores whose headwalls would touch, facing the same
 * way, share one headwall, at the deeper of their mouths, with a concrete pillar of at least
 * PILLAR_M between the arches; a bore that ends short of it gets a short concrete hood out to its
 * own mouth. The numbers are AI choices (SOURCE_AUDIT §7.4, M6-10).
 */
export interface PortalMouth {
  /** index of the tunnel, and which end (0 = its first point) */
  tunnel: number;
  end: 0 | 1;
  /** the end of the tunnel (where the road goes in) */
  at: XZ;
  /** metres along the portal's direction (into the hill) and across it (to its left), from its origin */
  along: number;
  across: number;
  /** half the width of the arched mouth */
  half: number;
  /** a hood from the mouth back to the headwall, with the width of concrete on each side; null if the mouth is in the headwall */
  hood: { left: number; right: number } | null;
}

export interface PortalWall {
  origin: XZ;
  /** unit direction into the hill; `across` is measured along (-dir.z, dir.x) */
  dir: XZ;
  /** the face of the headwall, metres along `dir` from the origin; the wall is WALL_THICK_M deep behind it */
  along: number;
  /** the headwall's extent across */
  from: number;
  to: number;
  mouths: PortalMouth[];
}

/** headwall beyond the outermost mouth, each side */
export const WALL_MARGIN_M = 3.5;
export const WALL_THICK_M = 1.4;
/** concrete between two arches in one headwall */
export const PILLAR_M = 1.2;
/** side walls of a hood, at most */
const HOOD_SIDE_M = 0.8;
/** mouths this far in front of the headwall get a hood */
const HOOD_MIN_M = 0.3;
/** headwalls closer than this side by side share one … */
const JOIN_GAP_M = 6;
/** … if their mouths are at most this far apart along the road … */
const JOIN_STAGGER_M = 15;
/** … and they face within this many degrees of each other */
const JOIN_TURN_DEG = 20;
/** the mouth is a little wider than the road */
const MOUTH_EXTRA_M = 1.5;

interface End { tunnel: number; end: 0 | 1; at: XZ; dir: XZ; half: number }

export function layoutPortals(tunnels: readonly { points: readonly XZ[]; width: number }[]): PortalWall[] {
  const ends: End[] = [];
  tunnels.forEach((t, tunnel) => {
    const n = t.points.length;
    if (n < 2) return;
    for (const end of [0, 1] as const) {
      const at = t.points[end === 0 ? 0 : n - 1];
      const next = t.points[end === 0 ? 1 : n - 2];
      const len = Math.hypot(next[0] - at[0], next[1] - at[1]) || 1;
      ends.push({ tunnel, end, at, dir: [(next[0] - at[0]) / len, (next[1] - at[1]) / len], half: (t.width + MOUTH_EXTRA_M) / 2 });
    }
  });

  // join ends whose own headwalls would touch, facing the same way
  const parent = ends.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  const minCos = Math.cos((JOIN_TURN_DEG * Math.PI) / 180);
  for (let i = 0; i < ends.length; i++) {
    for (let j = i + 1; j < ends.length; j++) {
      const a = ends[i], b = ends[j];
      if (a.tunnel === b.tunnel || a.dir[0] * b.dir[0] + a.dir[1] * b.dir[1] < minCos) continue;
      const vx = b.at[0] - a.at[0], vz = b.at[1] - a.at[1];
      const along = vx * a.dir[0] + vz * a.dir[1];
      const across = Math.abs(-vx * a.dir[1] + vz * a.dir[0]);
      const gap = across - (a.half + WALL_MARGIN_M) - (b.half + WALL_MARGIN_M);
      if (Math.abs(along) <= JOIN_STAGGER_M && gap < JOIN_GAP_M) parent[root(j)] = root(i);
    }
  }
  const groups = new Map<number, End[]>();
  ends.forEach((e, i) => {
    const k = root(i);
    const g = groups.get(k);
    if (g) g.push(e);
    else groups.set(k, [e]);
  });

  return [...groups.values()].map((group) => {
    const sx = group.reduce((s, e) => s + e.dir[0], 0), sz = group.reduce((s, e) => s + e.dir[1], 0);
    const len = Math.hypot(sx, sz) || 1;
    const dir: XZ = [sx / len, sz / len];
    const origin: XZ = [group.reduce((s, e) => s + e.at[0], 0) / group.length, group.reduce((s, e) => s + e.at[1], 0) / group.length];
    const mouths = group
      .map((e): PortalMouth => {
        const vx = e.at[0] - origin[0], vz = e.at[1] - origin[1];
        return { tunnel: e.tunnel, end: e.end, at: e.at, along: vx * dir[0] + vz * dir[1], across: -vx * dir[1] + vz * dir[0], half: e.half, hood: null };
      })
      .sort((a, b) => a.across - b.across);
    // narrow the arches where two would be closer than a pillar
    mouths.forEach((m, i) => {
      if (i > 0) m.half = Math.min(m.half, (m.across - mouths[i - 1].across - PILLAR_M) / 2);
      if (i < mouths.length - 1) m.half = Math.min(m.half, (mouths[i + 1].across - m.across - PILLAR_M) / 2);
    });
    const along = Math.max(...mouths.map((m) => m.along));
    mouths.forEach((m, i) => {
      if (along - m.along < HOOD_MIN_M) return;
      const room = (k: number) => (k < 0 || k >= mouths.length ? 2 * HOOD_SIDE_M : Math.abs(mouths[k].across - m.across) - mouths[k].half - m.half);
      m.hood = { left: Math.min(HOOD_SIDE_M, room(i - 1) / 2), right: Math.min(HOOD_SIDE_M, room(i + 1) / 2) };
    });
    return {
      origin, dir, along, mouths,
      from: Math.min(...mouths.map((m) => m.across - m.half)) - WALL_MARGIN_M,
      to: Math.max(...mouths.map((m) => m.across + m.half)) + WALL_MARGIN_M,
    };
  });
}

/** A point of a portal, from its along/across coordinates. */
export function portalPoint(w: Pick<PortalWall, 'origin' | 'dir'>, along: number, across: number): XZ {
  return [w.origin[0] + w.dir[0] * along - w.dir[1] * across, w.origin[1] + w.dir[1] * along + w.dir[0] * across];
}

/** The portal's concrete in plan, as quadrilaterals: the headwall, then a hood per mouth that has one. */
export function portalFootprints(w: PortalWall): XZ[][] {
  const quad = (a0: number, a1: number, c0: number, c1: number) => [portalPoint(w, a0, c0), portalPoint(w, a1, c0), portalPoint(w, a1, c1), portalPoint(w, a0, c1)];
  const out = [quad(w.along, w.along + WALL_THICK_M, w.from, w.to)];
  for (const m of w.mouths) if (m.hood) out.push(quad(m.along, w.along, m.across - m.half - m.hood.left, m.across + m.half + m.hood.right));
  return out;
}
