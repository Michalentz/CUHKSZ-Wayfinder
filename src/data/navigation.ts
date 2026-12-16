import { buildPlaces, type Place } from '../services/places';
import { createTerrainSampler } from '../services/terrain';
import { WalkGraph } from '../services/walkGraph';
import type { Landmark } from '../services/walkDirections';
import { campusBuildings } from './campus';
import { namedGates } from './gates';
import { geography } from './geography';
import { walkNetwork } from './geography/walkNetwork';
import { network } from './transport/network';
import { STOPS } from './transport/stops';

/** The walking network with times from the true-scale terrain (no visual exaggeration). */
export const walkGraph = new WalkGraph(walkNetwork, createTerrainSampler(geography.terrain, 1).heightAt);

/** OSM gates with the names of the gate catalogue (D29). */
export const GATES = namedGates(geography.gates);

/** Everywhere a route can start or end: named buildings, shuttle stops, named gates. */
export const PLACES: Place[] = buildPlaces(campusBuildings, Object.values(STOPS), network.platforms, GATES, geography.campusAreas);
export const placeById = new Map(PLACES.map((p) => [p.id, p]));

/** Named buildings, used as landmarks at turns. */
export const LANDMARKS: Landmark[] = campusBuildings.filter((b) => b.nameSource !== 'UNNAMED').map((b) => ({ id: b.id, footprint: b.footprint }));
