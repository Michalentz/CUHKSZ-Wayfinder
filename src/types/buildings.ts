import type { CampusAreaId, XZ } from './geography';

export type BuildingCategory =
  | 'teaching'
  | 'college'
  | 'residence'
  | 'library'
  | 'admin'
  | 'sports'
  | 'research'
  | 'music'
  | 'service'
  | 'other';

/** Where a building's name comes from. */
export type NameSource =
  | 'OFFICIAL_MAP' // official campus map, May 2026 edition
  | 'OSM_NAME' // OpenStreetMap name tag only
  | 'IDENTIFIED_BY_POSITION' // unnamed OSM footprint matched to an official-map label by position/shape
  | 'UNNAMED';

/** Where a building's height comes from. */
export type HeightSource = 'OSM_HEIGHT' | 'OSM_LEVELS' | 'OSM_PARTS' | 'ESTIMATED_FROM_OFFICIAL_MAP' | 'CATEGORY_DEFAULT';

/** One drawn block of a building: its whole footprint, or one of its OSM building parts (D41). */
export interface BuildingBlock {
  footprint: XZ[];
  holes: XZ[][];
  /** bottom and top in metres above the ground at the building's centroid (base 0: on the ground) */
  baseM: number;
  topM: number;
  /** a covered way between buildings, or a roof with no walls: open beneath */
  kind?: 'corridor' | 'roof';
}

/** Where a mapped footprint from tools/build_buildings.py comes from (D40). */
export type FootprintSource = 'O' | 'E'; // OpenStreetMap | EABD via Overture Maps
/**
 * Where its height comes from: OSM height, OSM floors, CNBH-10m, the tagged towers round it, by
 * type, or the host building's own.
 */
export type MappedHeightSource = 'H' | 'L' | 'C' | 'N' | 'T' | 'HOST';

/** A footprint as written by tools/build_buildings.py; rings are flat [x, z, x, z, ...]. */
export interface MappedBuildingRecord {
  id: string;
  f: FootprintSource;
  s: MappedHeightSource;
  /** top and base, metres above the ground (a HOST piece has no top: it keeps its building's) */
  t?: number;
  b?: number;
  k?: 'corridor' | 'roof';
  host?: boolean;
  p: number[];
  h?: number[][];
}

export interface MappedBuildingsMeta {
  generatedBy: string;
  generatedAt: string;
  osmFile: string;
  osmTimestamp: string;
  eabdFile: string;
  heightSources: Record<MappedHeightSource, string>;
  footprintSources: Record<FootprintSource, string>;
  kinds: Record<'corridor' | 'roof', string>;
  typeMediansM: Record<string, number>;
  cnbhCheck: {
    buildings: number; meanTaggedM: number; meanCnbhM: number; biasM: number; rmseM: number; r: number;
    cnbh: { maeM: number; medianErrorM: number };
    withTowerRule: { maeM: number; medianErrorM: number; appliedTo: number };
  } | null;
  attribution: string[];
}

/** OSM building parts of campus buildings, and mapped structures on the campus that OSM leaves out. */
export interface CampusBuildingPartsData {
  meta: MappedBuildingsMeta;
  parts: Record<string, MappedBuildingRecord[]>;
  extras: MappedBuildingRecord[];
}

/** The buildings round the campus: scenery, never selectable, searchable or routable (D40). */
export interface OffCampusBuildingsData {
  meta: MappedBuildingsMeta;
  buildings: MappedBuildingRecord[];
}

/** A mapped structure on the campus with no name or entry of its own (a kiosk, a covered way). */
export interface CampusStructure {
  id: string;
  footprint: XZ[];
  holes: XZ[][];
  centroid: XZ;
  areaM2: number;
  heightM: number;
  blocks: BuildingBlock[];
  footprintSource: FootprintSource;
  heightSource: MappedHeightSource;
}

export interface BuildingCatalogEntry {
  id: string;
  nameEn: string;
  nameZh?: string;
  category: BuildingCategory;
  nameSource: NameSource;
  /** Estimated storeys when OSM has none (from the official illustrated map). */
  levelsEstimate?: number;
  /** Explicit height in metres, for halls/towers where storeys are misleading. */
  heightEstimateM?: number;
  aliases?: string[];
  /** Short evidence note shown in the info card (English / Chinese). */
  note?: string;
  noteZh?: string;
  /** Show the label from far away. */
  landmark?: boolean;
}

export interface CampusBuilding {
  id: string;
  osmId: string;
  nameEn: string;
  nameZh?: string;
  aliases: string[];
  category: BuildingCategory;
  campusArea: CampusAreaId | null;
  footprint: XZ[];
  holes: XZ[][];
  centroid: XZ;
  areaM2: number;
  heightM: number;
  levels?: number;
  nameSource: NameSource;
  heightSource: HeightSource;
  /** what is drawn: the whole footprint, or its OSM building parts */
  blocks: BuildingBlock[];
  geometrySource: 'OSM_FOOTPRINT';
  note?: string;
  noteZh?: string;
  landmark: boolean;
}
