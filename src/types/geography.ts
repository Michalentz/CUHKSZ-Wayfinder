/** Local campus coordinates in metres: x = east, z = south (north is -z), y = up. */
export type XZ = [x: number, z: number];

export type CampusAreaId = 'upper' | 'middle' | 'lower';

export interface CampusArea {
  id: CampusAreaId;
  nameEn: string;
  nameZh: string;
  osmId: string;
  polygon: XZ[];
}

export interface RawBuilding {
  osmId: string;
  footprint: XZ[];
  holes: XZ[][];
  centroid: XZ;
  areaM2: number;
  osmTags: Partial<Record<'building' | 'name' | 'name:en' | 'name:zh' | 'building:levels' | 'height' | 'amenity', string>>;
}

export interface RoadFeature {
  osmId: string;
  /** campus = inside a campus outline; corridor = University Drive between campus areas */
  kind: 'campus' | 'corridor';
  highway: string;
  name?: string | null;
  nameEn?: string;
  oneway: boolean;
  width: number;
  points: XZ[];
}

export interface PathFeature {
  osmId: string;
  kind: 'footway' | 'pedestrian' | 'steps' | 'path' | 'cycleway';
  width: number;
  covered: boolean;
  points: XZ[];
}

export interface AreaFeature {
  /** OSM way, or for an owner-reported paved area its ways joined by "+" */
  osmId: string;
  /** water | grass | garden | parking | sports_centre | pitch:<sport> | paved (owner, D47) */
  kind: string;
  name?: string | null;
  polygon: XZ[];
  /** where an owner-reported area comes from (data-raw/osm/owner_corrections.json) */
  source?: string;
  /** a carving in the paving (D47): drawn only, never selectable */
  carving?: { kind: 'university-logo'; centre: XZ; diameterM: number; up: XZ };
}

export interface GateFeature {
  osmId: string;
  kind: 'gate' | 'entrance';
  name?: string | null;
  nameEn?: string | null;
  access?: string | null;
  position: XZ;
}

export interface TerrainGrid {
  source: string;
  note: string;
  baseElevationM: number;
  /** local x/z of the north-west grid sample */
  originX: number;
  originZ: number;
  stepX: number;
  stepZ: number;
  cols: number;
  rows: number;
  /** row-major, north row first, metres above baseElevationM */
  heights: number[];
}

export interface CampusGeography {
  meta: {
    generatedBy: string;
    generatedAt: string;
    origin: { lat: number; lon: number };
    metresPerDegree: number;
    axes: string;
    osmTimestamp?: string;
    attribution: string[];
    scope: string;
  };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  campusAreas: CampusArea[];
  buildings: RawBuilding[];
  roads: RoadFeature[];
  paths: PathFeature[];
  areas: AreaFeature[];
  gates: GateFeature[];
  terrain: TerrainGrid;
}

/** Scenery round the campus (tools/build_surroundings.py, decision D28): never selectable or routable. */
/** How much taller the hills are drawn, by distance from the campus (D33). */
export interface ReliefGrid {
  note: string;
  /** heights above the campus base are multiplied by up to this */
  factor: number;
  nearM: number;
  farM: number;
  /** no extra height below lowM above the campus base, the full factor above highM (rendered metres) */
  lowM: number;
  highM: number;
  step: number;
  originX: number;
  originZ: number;
  cols: number;
  rows: number;
  /** one letter per cell, 0-9a-z = 0..1 in 35 steps; rows north to south */
  mask: string[];
}

export interface SurroundingsData {
  meta: { generatedBy: string; generatedAt: string; scope: string; osmFile: string; osmTimestamp?: string; attribution: string[] };
  /** everything fades into cloud between `clear` and `fogged` (fractions of the radii) */
  frontier: { centre: XZ; radii: [number, number]; clear: number; fogged: number };
  terrain: TerrainGrid;
  /** land cover per cell: see `note` for the letters */
  cover: { note: string; originX: number; originZ: number; step: number; cols: number; rows: number; rows_: string[] };
  /** hills drawn taller away from the campus (D33); see services/terrain.ts withRelief */
  relief: ReliefGrid;
  roads: { osmId: string; highway: string; name: string | null; nameEn: string | null; width: number; bridge: boolean; oneway: boolean; points: XZ[] }[];
  /** roads under the hills: not drawn, but they have portals and cars drive through them */
  tunnels: { osmId: string; highway: string; name: string | null; width: number; oneway: boolean; points: XZ[] }[];
  /** named greenways and the hill trail */
  trails: { osmId: string; kind: 'greenway' | 'trail'; name: string | null; width: number; points: XZ[] }[];
  /**
   * Long routes for the passing cars: road pieces joined end to end. Each part is an index into
   * `roads` (>= 0) or `tunnels` (-1 - index) and 1 if it is driven along its points, 0 against them.
   */
  traffic: { parts: [number, 0 | 1][]; width: number; twoWay: boolean; class: 'major' | 'minor' }[];
  /**
   * Where cloudMask.png lies (row 0 at originZ, the north edge). Since Prompt 18 (D43) the cloud lies
   * only towards the frontier: none inside `clearWithin` of the frontier radii.
   */
  clouds: { note: string; clearWithin: number; originX: number; originZ: number; width: number; depth: number; cols: number; rows: number };
  water: { osmId: string; name: string | null; polygon: XZ[] }[];
  rivers: { osmId: string; waterway: string; name: string | null; width: number; points: XZ[] }[];
  /** ponds that ESA WorldCover maps and OSM does not (Prompt 18, D43) */
  ponds: { id: string; areaM2: number; polygon: XZ[] }[];
}

/** The trees round the campus (Prompt 18, D43), made by tools/build_surroundings.py. Scenery only. */
export interface OffCampusTreesData {
  meta: {
    generatedBy: string; generatedAt: string; scope: string; note: string; attribution: string[]; forest: number; park: number;
    /** share of the clear tree-cover cells inside the clear area that have a tree, on low ground and on the hills */
    keptShare: { low: number; hill: number };
  };
  /** flat [x, z, code, ...]: metres; code 0-9 a forest tree, 10-19 a park tree, the last digit its size */
  trees: number[];
}
