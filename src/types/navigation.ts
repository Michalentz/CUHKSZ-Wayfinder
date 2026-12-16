import type { XZ } from './geography';

/** What a stretch of the walking network is, from its OSM tags (tools/build_walk_network.py). */
export type WayKind = 'footway' | 'sidewalk' | 'crossing' | 'steps' | 'cycleway' | 'road';

export interface WalkWay {
  osmId: string;
  kind: WayKind;
  name?: string;
  nameEn?: string;
  covered?: boolean;
  /** a pavement or crossing along University Drive, outside the campus outlines */
  universityDrive?: boolean;
}

/** src/data/geography/walkNetwork.generated.json */
export interface WalkNetworkData {
  meta: {
    generatedBy: string;
    source: string;
    attribution: string;
    rule: string;
    totalLengthM: number;
    dropped: { nodes: number; lengthM: number; near: [number, number] }[];
    skippedWays: Record<string, number>;
  };
  nodes: XZ[];
  /** [node a, node b, way index] */
  edges: [number, number, number][];
  ways: WalkWay[];
}

/**
 * Where a place meets the walking network: a point on one edge, and the short unmapped stretch
 * from the place to it (from a building's outline, or a stop's kerb). The connector is drawn
 * and counted, but labelled approximate: OSM maps no building entrances on campus.
 */
export interface Access {
  edge: number;
  /** 0 at the edge's node a, 1 at node b */
  t: number;
  point: XZ;
  /** from the place to `point` */
  connector: XZ[];
  connectorM: number;
}

/** One piece of a walking route, in walking order. */
export interface WalkPiece {
  kind: WayKind | 'connector';
  /** index into the network's ways (not for connectors) */
  way?: number;
  points: XZ[];
  /** node index at the end of the piece, if it ends on a network node */
  endNode?: number;
  lengthM: number;
  seconds: number;
  /** metres climbed and descended (from the smoothed terrain model) */
  climbM: number;
  descentM: number;
}

export interface WalkPath {
  pieces: WalkPiece[];
  /** whole route, for drawing */
  points: XZ[];
  distanceM: number;
  seconds: number;
  /** the part not on mapped paths (start and end connectors) */
  connectorM: number;
  climbM: number;
  descentM: number;
}
