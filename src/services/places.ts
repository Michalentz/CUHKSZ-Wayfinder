import type { BuildingCategory, CampusBuilding } from '../types/buildings';
import type { CampusArea, CampusAreaId, GateFeature, XZ } from '../types/geography';
import type { Access } from '../types/navigation';
import type { Platform, Stop, StopId } from '../types/transport';
import { distanceToPolygonEdge, pointInPolygon } from '../utils/geometry2d';
import type { WalkGraph } from './walkGraph';

/** 'me' is the device's position (services/myLocation.ts), never in PLACES or search results. */
export type PlaceKind = 'building' | 'stop' | 'gate' | 'me';

/**
 * Somewhere a walk can start or end: a named building, a shuttle stop (both of its platforms) or
 * a named gate. Ids: "b:<building id>", "s:<stop id>", "g:<OSM node>".
 */
export interface Place {
  id: string;
  kind: PlaceKind;
  nameEn: string;
  nameZh?: string;
  aliases: string[];
  area: CampusAreaId | null;
  /** where the camera looks and the pin stands */
  anchor: XZ;
  category?: BuildingCategory;
  buildingId?: string;
  stopId?: StopId;
  footprint?: XZ[];
  /** kerb positions of a stop's platforms */
  platforms?: Platform[];
}

const centroidOf = (pts: readonly XZ[]): XZ => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

export function buildPlaces(
  buildings: readonly CampusBuilding[],
  stops: readonly Stop[],
  platforms: readonly Platform[],
  gates: readonly GateFeature[],
  areas: readonly CampusArea[],
): Place[] {
  // gates stand on the outline itself: take the nearest area within 30 m
  const areaOf = (p: XZ) => {
    const inside = areas.find((a) => pointInPolygon(p[0], p[1], a.polygon));
    if (inside) return inside.id;
    let best: CampusAreaId | null = null;
    let bestD = 30;
    for (const a of areas) {
      const d = distanceToPolygonEdge(p[0], p[1], a.polygon);
      if (d < bestD) { bestD = d; best = a.id; }
    }
    return best;
  };
  const out: Place[] = [];
  for (const b of buildings) {
    if (b.nameSource === 'UNNAMED') continue;
    out.push({
      id: `b:${b.id}`, kind: 'building', nameEn: b.nameEn, nameZh: b.nameZh, aliases: b.aliases, area: b.campusArea,
      anchor: b.centroid, category: b.category, buildingId: b.id, footprint: b.footprint,
    });
  }
  for (const s of stops) {
    const own = platforms.filter((p) => p.stopId === s.id);
    if (!own.length) continue;
    const anchor = centroidOf(own.map((p) => p.position));
    out.push({
      id: `s:${s.id}`, kind: 'stop', nameEn: s.nameEn, nameZh: s.nameZh, aliases: s.aliases, area: areaOf(anchor),
      anchor, stopId: s.id, platforms: own,
    });
  }
  for (const g of gates) {
    if (!g.nameEn && !g.name) continue;
    out.push({
      id: `g:${g.osmId}`, kind: 'gate', nameEn: g.nameEn ?? g.name ?? 'Gate', nameZh: g.name ?? undefined, aliases: [],
      area: areaOf(g.position), anchor: g.position,
    });
  }
  return out;
}

/** Where a place meets the walking network. */
export function placeAccesses(graph: WalkGraph, place: Place): Access[] {
  if (place.footprint) return graph.accessesForPolygon(place.footprint);
  if (place.platforms) return place.platforms.flatMap((p) => graph.accessesForPoint(p.position, 8, 3));
  return graph.accessesForPoint(place.anchor);
}

/** Where one stop platform meets the walking network. */
export function platformAccesses(graph: WalkGraph, platform: Platform): Access[] {
  return graph.accessesForPoint(platform.position, 8, 3);
}

/**
 * Case-insensitive search over English, Chinese and alias names (buildings, stops, gates).
 * Exact names first, then names that start with the query, then names with a word that does (or
 * where every word typed starts a word of the name), then names that contain it; buildings before stops before gates, shorter names first.
 */
export function searchPlaces(places: readonly Place[], query: string, limit = 12): Place[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const kindOrder: Record<PlaceKind, number> = { building: 0, stop: 1, gate: 2, me: 3 };
  return places
    .map((p) => {
      const names = [p.nameEn, p.nameZh ?? '', ...p.aliases].map((s) => s.toLowerCase());
      const words = names.flatMap((n) => n.split(/[\s\-/·]+/));
      // every word typed starts a word of one name ("muse a", "staff 3")
      const tokens = q.split(/[\s\-/·]+/).filter(Boolean);
      const allWords = names.some((n) => {
        const w = n.split(/[\s\-/·]+/);
        return tokens.every((tk) => w.some((x) => x.startsWith(tk)));
      });
      const score = names.some((n) => n === q) ? 4 : names.some((n) => n.startsWith(q)) ? 3 : words.some((w) => w.startsWith(q)) || (tokens.length > 1 && allWords) ? 2 : names.some((n) => n.includes(q)) ? 1 : 0;
      return { p, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || kindOrder[a.p.kind] - kindOrder[b.p.kind] || a.p.nameEn.length - b.p.nameEn.length || a.p.nameEn.localeCompare(b.p.nameEn))
    .slice(0, limit)
    .map((r) => r.p);
}
