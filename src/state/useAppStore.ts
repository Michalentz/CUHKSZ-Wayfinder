import { create } from 'zustand';
import { geography } from '../data/geography';
import { placeById, walkGraph } from '../data/navigation';
import { appNow } from '../services/appClock';
import { areaViewPoints, type ViewPoint } from '../services/cameraViews';
import { MY_LOCATION_ID, myLocationPlace, onCampus, REPLAN_MIN_S, REPLAN_MOVE_M, type LocationFix } from '../services/myLocation';
import type { Place } from '../services/places';
import { routeViewPoints } from '../services/routeView';
import { planTrip, type TripPlan } from '../services/tripPlanner';
import type { LightingPreview } from '../services/solar';
import type { BusMatch } from '../services/onBus';
import type { CampusAreaId } from '../types/geography';
import type { LineId } from '../types/transport';

export type Language = 'en' | 'zh';
export type PanelTab = 'buildings' | 'directions' | 'shuttles' | 'about';
/** -1 = walk all the way; k = bus option k of the plan */
export type RouteChoice = number;
/** "My location" (services/deviceLocation.ts): off until the visitor asks for it. */
export type LocStatus = 'off' | 'locating' | 'on' | 'denied' | 'unavailable' | 'insecure' | 'error';

/**
 * A request for the camera to fly somewhere; `nonce` makes repeated requests distinct.
 * 'fit' frames a set of points in the part of the screen not covered by panels; with
 * `overview` the camera may also turn to the heading that shows them largest.
 */
export type FlyToRequest =
  | { kind: 'point'; target: ViewPoint; distance: number; nonce: number }
  | { kind: 'fit'; points: ViewPoint[]; overview: boolean; minDistance: number; nonce: number }
  | { kind: 'north'; nonce: number };

interface AppState {
  language: Language;
  selectedBuildingId: string | null;
  hoveredBuildingId: string | null;
  /** a stop marker (see stopMarkers.ts); selecting one clears the building selection and vice versa */
  selectedStopKey: string | null;
  /** a simulated bus (vehicle id, e.g. "L1-SIM-03"); selecting one clears the building and stop selection */
  selectedBusId: string | null;
  /** the camera keeps the selected bus in the middle of the view */
  followBus: boolean;
  /** a line shown on its own on the map; the others are faded */
  highlightedLine: LineId | null;
  /** the shuttle routes drawn on the roads (on by default; a line picked with "Show on map" still shows) */
  showRouteLines: boolean;
  panelTab: PanelTab;
  panelOpen: boolean;
  flyTo: FlyToRequest | null;
  /** screen brightness (tone-mapping exposure), 0.5–1.5; never touches the clock */
  brightness: number;
  /** show the lighting of another time of today; buses and timetables keep the real time */
  lightingPreview: LightingPreview | null;
  /** "Play the day": the light runs through a day in about 90 s; buses keep the real time (D37) */
  timelapse: boolean;
  /** the camera looks up at the sun or the moon and follows it (D37) */
  skyLook: 'sun' | 'moon' | null;
  /** stop the passive animations (clouds, birds, swaying trees, water); buses still move */
  reducedMotion: boolean;
  /** walking and shuttle directions: place ids (see services/places.ts) and the plan between them */
  routeFromId: string | null;
  routeToId: string | null;
  routePlan: TripPlan | null;
  routeChoice: RouteChoice;
  /** the device's position; it never leaves the device (D30) */
  myStatus: LocStatus;
  myFix: LocationFix | null;
  /** riding with a simulated bus, by position (services/onBus.ts, D34) */
  onBus: BusMatch | null;
  /** turn-by-turn navigation (D34): live from "my location", or a step-by-step preview without it */
  navActive: boolean;
  /** the step shown in the preview */
  navStep: number;
  /** spoken directions (the device's own speech, offline; off by default) */
  navVoice: boolean;
  /** compass heading of the device (degrees from north), when it has a compass */
  myHeading: number | null;
  /** the camera keeps "my location" in view */
  followMe: boolean;
  setMyStatus: (s: LocStatus) => void;
  /** a new position: routes from or to "my location" are planned again as it moves */
  setMyFix: (fix: LocationFix | null) => void;
  setMyHeading: (h: number | null) => void;
  setFollowMe: (f: boolean) => void;
  setRouteEnd: (which: 'from' | 'to', placeId: string | null) => void;
  swapRouteEnds: () => void;
  clearRoute: () => void;
  /** keepView: change the route but leave the camera (and following) as it is, as in navigation */
  chooseRoute: (choice: RouteChoice, opts?: { keepView?: boolean }) => void;
  /** plan again at the current time (bus options move on with the clock); keeps the camera still */
  refreshRoute: () => void;
  setBrightness: (b: number) => void;
  setLightingPreview: (p: LightingPreview | null) => void;
  setTimelapse: (on: boolean) => void;
  setSkyLook: (body: 'sun' | 'moon' | null) => void;
  setReducedMotion: (r: boolean) => void;
  setLanguage: (l: Language) => void;
  selectBuilding: (id: string | null) => void;
  hoverBuilding: (id: string | null) => void;
  selectStop: (key: string | null) => void;
  selectBus: (id: string | null) => void;
  setFollowBus: (follow: boolean) => void;
  clearSelection: () => void;
  highlightLine: (id: LineId | null) => void;
  setShowRouteLines: (on: boolean) => void;
  setOnBus: (m: BusMatch | null) => void;
  setNav: (patch: Partial<Pick<AppState, 'navActive' | 'navStep' | 'navVoice'>>) => void;
  setPanelTab: (t: PanelTab) => void;
  setPanelOpen: (open: boolean) => void;
  requestFlyTo: (target: ViewPoint, distance: number) => void;
  requestFit: (points: ViewPoint[], opts?: { overview?: boolean; minDistance?: number }) => void;
  requestArea: (area: CampusAreaId | 'all') => void;
  /** Turn the camera so north is up, keeping the target, distance and tilt. */
  requestNorth: () => void;
}

const initialLanguage: Language =
  typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('zh') ? 'zh' : 'en';

const stored = (key: string): string | null => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
};
const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode or storage disabled: the setting lasts for this visit only
  }
};
const initialBrightness = Math.min(1.5, Math.max(0.5, Number(stored('wf-brightness')) || 1));
const prefersReduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const initialReduced = stored('wf-reduced-motion') === null ? prefersReduced : stored('wf-reduced-motion') === '1';

/** The fastest option; a bus only if it arrives at least a minute before walking would. */
function bestChoice(plan: TripPlan): RouteChoice {
  let best = -1;
  let t = plan.walk ? plan.at + plan.walk.seconds * 1000 : Infinity;
  plan.buses.forEach((b, i) => {
    if (b.arriveAt < t - 60_000) { best = i; t = b.arriveAt; }
  });
  return best;
}

/** A place id as a place; "my location" only while it is near enough to the mapped paths. */
function resolve(id: string | null, fix: LocationFix | null): Place | undefined {
  if (id === MY_LOCATION_ID) return fix && onCampus(geography.campusAreas, walkGraph, fix.xz) ? myLocationPlace(fix, geography.campusAreas) : undefined;
  return id ? placeById.get(id) : undefined;
}

function plan(fromId: string | null, toId: string | null): TripPlan | null {
  const fix = useAppStore.getState().myFix;
  const from = resolve(fromId, fix);
  const to = resolve(toId, fix);
  return from && to && from.id !== to.id ? planTrip(walkGraph, from, to, appNow()) : null;
}

/** where and when a route from or to "my location" was last planned */
let lastPlanned: { xz: [number, number]; at: number } | null = null;

let nonce = 0;
export const useAppStore = create<AppState>((set, get) => ({
  brightness: initialBrightness,
  lightingPreview: null,
  timelapse: false,
  skyLook: null,
  reducedMotion: initialReduced,
  setBrightness: (brightness) => {
    const b = Math.min(1.5, Math.max(0.5, brightness));
    store('wf-brightness', String(b));
    set({ brightness: b });
  },
  setLightingPreview: (lightingPreview) => set({ lightingPreview, timelapse: false }),
  setTimelapse: (timelapse) => set(timelapse ? { timelapse, lightingPreview: null } : { timelapse }),
  setSkyLook: (skyLook) => set(skyLook ? { skyLook, followBus: false, followMe: false } : { skyLook }),
  setReducedMotion: (reducedMotion) => {
    store('wf-reduced-motion', reducedMotion ? '1' : '0');
    set({ reducedMotion });
  },
  onBus: null,
  setOnBus: (onBus) => {
    const was = get().onBus;
    if (was?.vehicleId !== onBus?.vehicleId || (was === null) !== (onBus === null)) set({ onBus });
  },
  navActive: false,
  navStep: 0,
  navVoice: false,
  setNav: (patch) => set(patch),
  myStatus: 'off',
  myFix: null,
  myHeading: null,
  followMe: false,
  setMyStatus: (myStatus) => set({ myStatus }),
  setMyHeading: (myHeading) => set({ myHeading }),
  setFollowMe: (followMe) => set(followMe ? { followMe, followBus: false } : { followMe }),
  setMyFix: (myFix) => {
    set(myFix ? { myFix, myStatus: 'on' } : { myFix });
    const { routeFromId, routeToId, routePlan: had } = get();
    if (!myFix || (routeFromId !== MY_LOCATION_ID && routeToId !== MY_LOCATION_ID)) return;
    // riding a bus: keep the plan (with its stop to get off at) until off the bus
    if (get().onBus && had) return;
    const moved = lastPlanned ? Math.hypot(myFix.xz[0] - lastPlanned.xz[0], myFix.xz[1] - lastPlanned.xz[1]) : Infinity;
    const waited = lastPlanned ? myFix.at - lastPlanned.at : Infinity;
    if (had && (moved < REPLAN_MOVE_M || waited < REPLAN_MIN_S * 1000)) return;
    lastPlanned = { xz: myFix.xz, at: myFix.at };
    get().refreshRoute();
    const p = get().routePlan;
    // the first plan once the position is known: show the route
    if (!had && p) get().requestFit(routeViewPoints(p, get().routeChoice), { minDistance: 90 });
  },
  routeFromId: null,
  routeToId: null,
  routePlan: null,
  routeChoice: -1,
  setRouteEnd: (which, placeId) => {
    const { routeFromId, routeToId, myFix, myStatus } = get();
    // with the position known, a destination on its own starts from "my location"
    const fromId = which === 'from' ? placeId : routeFromId ?? (placeId && myFix && myStatus === 'on' ? MY_LOCATION_ID : null);
    const toId = which === 'to' ? placeId : routeToId;
    const p = plan(fromId, toId);
    if (fromId === MY_LOCATION_ID || toId === MY_LOCATION_ID) lastPlanned = myFix ? { xz: myFix.xz, at: myFix.at } : null;
    const routeChoice = p ? bestChoice(p) : -1;
    // the route takes over the map: close any card and stop following a bus or "my location"
    set({ routeFromId: fromId, routeToId: toId, routePlan: p, routeChoice, selectedBuildingId: null, selectedStopKey: null, selectedBusId: null, followBus: false, followMe: false });
    if (p) get().requestFit(routeViewPoints(p, routeChoice), { minDistance: 90 });
  },
  swapRouteEnds: () => {
    const { routeFromId, routeToId } = get();
    const p = plan(routeToId, routeFromId);
    const routeChoice = p ? bestChoice(p) : -1;
    set({ routeFromId: routeToId, routeToId: routeFromId, routePlan: p, routeChoice, followBus: false, followMe: false });
    if (p) get().requestFit(routeViewPoints(p, routeChoice), { minDistance: 90 });
  },
  clearRoute: () => set({ routeFromId: null, routeToId: null, routePlan: null, routeChoice: -1 }),
  chooseRoute: (routeChoice, opts = {}) => {
    if (opts.keepView) return set({ routeChoice });
    const p = get().routePlan;
    set({ routeChoice, followBus: false, followMe: false });
    if (p) get().requestFit(routeViewPoints(p, routeChoice), { minDistance: 90 });
  },
  refreshRoute: () => {
    const { routeFromId, routeToId, routePlan: old, routeChoice } = get();
    const p = plan(routeFromId, routeToId);
    if (!p) return set({ routePlan: null, routeChoice: -1 });
    // keep the chosen line if it still has an option; otherwise the fastest
    const line = old && routeChoice >= 0 ? old.buses[routeChoice]?.lineId : undefined;
    const keep = line ? p.buses.findIndex((b) => b.lineId === line) : -1;
    set({ routePlan: p, routeChoice: line ? (keep >= 0 ? keep : bestChoice(p)) : routeChoice === -1 && old ? -1 : bestChoice(p) });
  },
  language: initialLanguage,
  selectedBuildingId: null,
  hoveredBuildingId: null,
  selectedStopKey: null,
  selectedBusId: null,
  followBus: false,
  highlightedLine: null,
  showRouteLines: true,
  setShowRouteLines: (showRouteLines) => set({ showRouteLines }),
  panelTab: 'buildings',
  // open beside the map on laptops and landscape tablets; closed where it would cover the map
  panelOpen: typeof window !== 'undefined' ? window.innerWidth >= 768 && window.innerWidth > window.innerHeight : true,
  flyTo: null,
  setLanguage: (language) => set({ language }),
  selectBuilding: (selectedBuildingId) =>
    set(selectedBuildingId ? { selectedBuildingId, selectedStopKey: null, selectedBusId: null, followBus: false } : { selectedBuildingId }),
  hoverBuilding: (hoveredBuildingId) => set({ hoveredBuildingId }),
  selectStop: (selectedStopKey) =>
    set(selectedStopKey ? { selectedStopKey, selectedBuildingId: null, selectedBusId: null, followBus: false } : { selectedStopKey }),
  selectBus: (selectedBusId) =>
    set(selectedBusId ? { selectedBusId, selectedBuildingId: null, selectedStopKey: null, followBus: false } : { selectedBusId, followBus: false }),
  setFollowBus: (followBus) => set(followBus ? { followBus, followMe: false } : { followBus }),
  clearSelection: () => set({ selectedBuildingId: null, selectedStopKey: null, selectedBusId: null, followBus: false }),
  highlightLine: (highlightedLine) => set({ highlightedLine }),
  setPanelTab: (panelTab) => set({ panelTab, panelOpen: true }),
  setPanelOpen: (panelOpen) => set({ panelOpen }),
  requestFlyTo: (target, distance) => set({ flyTo: { kind: 'point', target, distance, nonce: ++nonce } }),
  requestFit: (points, opts = {}) =>
    set({ flyTo: { kind: 'fit', points, overview: opts.overview ?? false, minDistance: opts.minDistance ?? 60, nonce: ++nonce } }),
  requestArea: (area) =>
    set({ flyTo: { kind: 'fit', points: areaViewPoints(area), overview: area === 'all', minDistance: 150, nonce: ++nonce } }),
  requestNorth: () => set({ flyTo: { kind: 'north', nonce: ++nonce } }),
}));
