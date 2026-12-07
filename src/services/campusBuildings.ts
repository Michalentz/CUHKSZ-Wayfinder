import { BUILDING_CATALOG } from '../data/buildings/buildingCatalog';
import type { BuildingBlock, BuildingCategory, CampusBuilding, HeightSource, MappedBuildingRecord } from '../types/buildings';
import type { CampusArea, CampusAreaId, RawBuilding } from '../types/geography';
import { pointInPolygon } from '../utils/geometry2d';
import { blocksFromParts } from './mappedBuildings';

export const METRES_PER_STOREY = 3.8;

const CATEGORY_DEFAULT_LEVELS: Record<BuildingCategory, number> = {
  teaching: 5, college: 12, residence: 10, library: 5, admin: 5, sports: 3, research: 6, music: 4, service: 3, other: 3,
};

function categoryFromOsm(tags: RawBuilding['osmTags']): BuildingCategory {
  if (tags.amenity === 'library') return 'library';
  switch (tags.building) {
    case 'dormitory': return 'college';
    case 'apartments': return 'residence';
    case 'school': case 'university': return 'teaching';
    default: return 'other';
  }
}

function resolveHeight(raw: RawBuilding, category: BuildingCategory, entry?: (typeof BUILDING_CATALOG)[string]): { heightM: number; levels?: number; source: HeightSource } {
  const h = Number.parseFloat(raw.osmTags.height ?? '');
  const lv = Number.parseInt(raw.osmTags['building:levels'] ?? '', 10);
  if (Number.isFinite(h) && h > 0) return { heightM: h, levels: Number.isFinite(lv) ? lv : undefined, source: 'OSM_HEIGHT' };
  if (Number.isFinite(lv) && lv > 0) return { heightM: lv * METRES_PER_STOREY + 1.5, levels: lv, source: 'OSM_LEVELS' };
  if (entry?.heightEstimateM) return { heightM: entry.heightEstimateM, source: 'ESTIMATED_FROM_OFFICIAL_MAP' };
  if (entry?.levelsEstimate) return { heightM: entry.levelsEstimate * METRES_PER_STOREY + 1.5, levels: entry.levelsEstimate, source: 'ESTIMATED_FROM_OFFICIAL_MAP' };
  const d = CATEGORY_DEFAULT_LEVELS[category];
  const small = raw.areaM2 < 200 ? 1 : d; // tiny sheds/kiosks
  return { heightM: small * METRES_PER_STOREY + 1, levels: small, source: 'CATEGORY_DEFAULT' };
}

/**
 * Merge OSM footprints with the curated catalogue into display-ready buildings. A building with
 * OSM building parts (`parts`, by OSM id) is drawn as its parts, and is as tall as its tallest (D41).
 */
export function buildCampusBuildings(raw: RawBuilding[], areas: CampusArea[], parts: Record<string, MappedBuildingRecord[]> = {}): CampusBuilding[] {
  return raw.map((b) => {
    const entry = BUILDING_CATALOG[b.osmId];
    const category = entry?.category ?? categoryFromOsm(b.osmTags);
    const own = resolveHeight(b, category, entry);
    const pieces = parts[b.osmId];
    const blocks: BuildingBlock[] = pieces?.length
      ? blocksFromParts(pieces, own.heightM)
      : [{ footprint: b.footprint, holes: b.holes, baseM: 0, topM: own.heightM }];
    const heightM = Math.max(...blocks.map((k) => k.topM));
    const levels = pieces?.length ? undefined : own.levels;
    const source: HeightSource = pieces?.length ? 'OSM_PARTS' : own.source;
    const campusArea: CampusAreaId | null = areas.find((a) => pointInPolygon(b.centroid[0], b.centroid[1], a.polygon))?.id ?? null;
    const osmName = b.osmTags['name:en'] ?? b.osmTags.name;
    return {
      id: entry?.id ?? `osm-${b.osmId.replace('/', '-')}`,
      osmId: b.osmId,
      nameEn: entry?.nameEn ?? osmName ?? 'Campus building',
      nameZh: entry?.nameZh ?? b.osmTags['name:zh'] ?? b.osmTags.name ?? (entry ? undefined : '校园建筑'),
      aliases: entry?.aliases ?? [],
      category,
      campusArea,
      footprint: b.footprint,
      holes: b.holes,
      centroid: b.centroid,
      areaM2: b.areaM2,
      heightM,
      levels,
      nameSource: entry?.nameSource ?? (osmName ? 'OSM_NAME' : 'UNNAMED'),
      heightSource: source,
      blocks,
      geometrySource: 'OSM_FOOTPRINT',
      note: entry?.note,
      noteZh: entry?.noteZh,
      landmark: entry?.landmark ?? false,
    };
  });
}

/** Case-insensitive search over English, Chinese and alias names. */
export function searchBuildings(buildings: CampusBuilding[], query: string): CampusBuilding[] {
  const q = query.trim().toLowerCase();
  if (!q) return buildings;
  return buildings
    .map((b) => {
      const names = [b.nameEn, b.nameZh ?? '', ...b.aliases].map((s) => s.toLowerCase());
      const score = names.some((n) => n === q) ? 3 : names.some((n) => n.startsWith(q)) ? 2 : names.some((n) => n.includes(q)) ? 1 : 0;
      return { b, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.b.nameEn.localeCompare(b.b.nameEn))
    .map((r) => r.b);
}
