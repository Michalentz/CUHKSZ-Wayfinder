import { CONFIG } from '../config';
import { buildCampusBuildings } from '../services/campusBuildings';
import { structuresFrom } from '../services/mappedBuildings';
import { blendSamplers, createTerrainSampler, flatsFor, withFlats, withRelief } from '../services/terrain';
import { geography } from './geography';
import { campusBuildingParts } from './geography/buildingParts';
import { surroundings } from './geography/surroundings';
import type { CampusGeography } from '../types/geography';

/** Ground of the campus grid on its own (exaggerated like the rendered ground). */
export const campusTerrain = createTerrainSampler(geography.terrain, CONFIG.terrainExaggeration);
/** Ground of the surroundings (D28), coarser, round the campus grid. */
export const surroundTerrain = createTerrainSampler(surroundings.terrain, CONFIG.terrainExaggeration);
/** The measured ground: the campus grid, handing over to the surroundings over its outer 90 m. */
export const measuredTerrain = blendSamplers(campusTerrain, surroundTerrain, 90);
/** sports pitches and the track are level (D35) */
const levelled = withFlats(measuredTerrain, flatsFor(geography.areas.filter((a) => a.kind.startsWith('pitch:')).map((a) => a.polygon), measuredTerrain));
/**
 * Shared, immutable campus data (built once at module load). The rendered ground: the measured
 * ground, with the pitches levelled (D35) and the hills away from the campus drawn taller (D33).
 */
export const terrain = withRelief(levelled, surroundings.relief);
export const campusBuildings = buildCampusBuildings(geography.buildings, geography.campusAreas, campusBuildingParts.parts);
/** Mapped structures on the campus with no entry of their own (D41): drawn, never selectable or searchable. */
export const campusStructures = structuresFrom(campusBuildingParts.extras);
/** The campus geography with those structures among its buildings, so decoration keeps clear of them. */
export const decorGeography: CampusGeography = {
  ...geography,
  buildings: [
    ...geography.buildings,
    ...campusStructures.map((s) => ({ osmId: s.id, footprint: s.footprint, holes: s.holes, centroid: s.centroid, areaM2: s.areaM2, osmTags: {} })),
  ],
};
export const buildingById = new Map(campusBuildings.map((b) => [b.id, b]));

const { minX, maxX, minZ, maxZ } = geography.bounds;
export const campusCentre: [number, number] = [(minX + maxX) / 2, (minZ + maxZ) / 2];
