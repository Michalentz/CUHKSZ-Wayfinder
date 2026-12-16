import { SIMULATED_LINES } from '../data/transport/routes';
import type { XZ } from '../types/geography';
import type { Access, WalkPath } from '../types/navigation';
import type { LineId, Platform, StopId } from '../types/transport';
import { departuresOn, hasPublishedTimes, lanePose, TEMPLATES, type TripCall, type TripTemplate } from './busSimulation';
import { addDays, campusClock } from './campusTime';
import { lineStatusAt } from './timetable';
import { placeAccesses, platformAccesses, type Place } from './places';
import type { Search, WalkGraph } from './walkGraph';

/**
 * Trip planning (master prompt Parts 15 and 16, decision D27): walking on the OSM network, and
 * walk - shuttle - walk using the published departure times and the simulation's estimated
 * journey times. Everything is computed from the clock; nothing is live.
 */
export const PLAN = {
  /** be at the stop this long before the bus leaves (seconds; the AI's choice) */
  boardMarginS: 60,
  /** look for buses leaving within this time (seconds) */
  horizonS: 3 * 3600,
  /** bus options arriving more than this much later than walking are not shown (seconds) */
  maxLaterThanWalkS: 10 * 60,
  maxBusOptions: 3,
} as const;

export interface BusOption {
  lineId: LineId;
  board: TripCall;
  alight: TripCall;
  walkTo: WalkPath;
  walkFrom: WalkPath;
  /** epoch ms: set off walking, bus leaves the boarding stop, bus reaches the alighting stop, arrival */
  leaveAt: number;
  boardAt: number;
  alightAt: number;
  arriveAt: number;
  /** the boarding time is the printed departure (first stop), or the simulation's estimate */
  boardTimeKind: 'timetable' | 'estimate';
  vehicleId: string;
  /** a call rests on the owner's report against the printed timetable (C12, C13) */
  disputed: boolean;
  ridePoints: XZ[];
  rideM: number;
}

/** A line running now that could carry the trip but publishes no times (Line 1-Support, Line 3). */
export interface UntimedLine {
  lineId: LineId;
  board: StopId;
  alight: StopId;
}

export interface TripPlan {
  fromId: string;
  toId: string;
  at: number;
  walk: WalkPath | null;
  buses: BusOption[];
  untimed: UntimedLine[];
  /** lines that serve the trip but have no departure within the horizon */
  noBusSoon: LineId[];
}

const accessCache = new WeakMap<object, Map<string, Access[]>>();
function cached(graph: WalkGraph, key: string, make: () => Access[]): Access[] {
  let m = accessCache.get(graph);
  if (!m) accessCache.set(graph, (m = new Map()));
  let v = m.get(key);
  if (!v) m.set(key, (v = make()));
  return v;
}

/** "My location" moves, so its accesses are worked out afresh each time. */
export const accessesOf = (graph: WalkGraph, place: Place) =>
  place.kind === 'me' ? placeAccesses(graph, place) : cached(graph, place.id, () => placeAccesses(graph, place));
const accessesOfPlatform = (graph: WalkGraph, p: Platform) => cached(graph, `p:${p.id}`, () => platformAccesses(graph, p));

/** The bus lane between two calls of a trip, for drawing. */
export function ridePath(tpl: TripTemplate, from: TripCall, to: TripCall, step = 4): XZ[] {
  const out: XZ[] = [];
  for (let s = from.at; s < to.at; s += step) {
    const p = lanePose(tpl, s);
    out.push([p.x, p.z]);
  }
  const p = lanePose(tpl, to.at);
  out.push([p.x, p.z]);
  return out;
}

/** Departures of a line from yesterday's service day to tomorrow's, in time order. */
function departuresAround(lineId: LineId, epochMs: number) {
  const today = campusClock(epochMs).date;
  return [addDays(today, -1), today, addDays(today, 1)].flatMap((d) => departuresOn(lineId, d)).sort((a, b) => a.epochMs - b.epochMs);
}

export function planTrip(graph: WalkGraph, from: Place, to: Place, epochMs: number, templates: Record<string, TripTemplate> = TEMPLATES): TripPlan {
  const plan: TripPlan = { fromId: from.id, toId: to.id, at: epochMs, walk: null, buses: [], untimed: [], noBusSoon: [] };
  if (from.id === to.id) return plan;
  const fromAcc = accessesOf(graph, from);
  const toAcc = accessesOf(graph, to);
  if (!fromAcc.length || !toAcc.length) return plan;

  const fwd: Search = graph.search(fromAcc);
  const rev: Search = graph.search(toAcc, true);
  const toEnd = graph.finishAny(fwd, toAcc);
  plan.walk = toEnd.access >= 0 ? graph.pathTo(fwd, toAcc[toEnd.access]) : null;
  const walkS = plan.walk?.seconds ?? Infinity;

  const walkToPlatform = new Map<string, { seconds: number; access: number }>();
  const walkFromPlatform = new Map<string, { seconds: number; access: number }>();
  const legTo = (p: Platform) => {
    let v = walkToPlatform.get(p.id);
    if (!v) walkToPlatform.set(p.id, (v = graph.finishAny(fwd, accessesOfPlatform(graph, p))));
    return v;
  };
  const legFrom = (p: Platform) => {
    let v = walkFromPlatform.get(p.id);
    if (!v) walkFromPlatform.set(p.id, (v = graph.finishAny(rev, accessesOfPlatform(graph, p))));
    return v;
  };

  for (const line of SIMULATED_LINES) {
    const tpl = templates[line.id];
    if (!tpl) continue;
    const timed = hasPublishedTimes(line.id);
    // lines without times are mentioned only during their printed service periods
    if (!timed && !lineStatusAt(line.id, epochMs).runningNow) continue;
    const pairs: { i: number; j: number; walk: number }[] = [];
    tpl.calls.forEach((ci, i) => {
      tpl.calls.forEach((cj, j) => {
        if (j <= i || ci.stopId === cj.stopId) return;
        const walk = legTo(ci.platform).seconds + legFrom(cj.platform).seconds;
        // the bus cannot help if walking to and from the stops already takes as long as the walk
        if (!(walk < walkS)) return;
        pairs.push({ i, j, walk });
      });
    });
    if (!pairs.length) continue;

    if (!timed) {
      const best = pairs.reduce((a, b) => (b.walk + tpl.calls[b.j].arrive - tpl.calls[b.i].depart < a.walk + tpl.calls[a.j].arrive - tpl.calls[a.i].depart ? b : a));
      plan.untimed.push({ lineId: line.id, board: tpl.calls[best.i].stopId, alight: tpl.calls[best.j].stopId });
      continue;
    }

    const deps = departuresAround(line.id, epochMs);
    let best: BusOption | null = null;
    for (const { i, j } of pairs) {
      const ci = tpl.calls[i];
      const cj = tpl.calls[j];
      const w1 = legTo(ci.platform);
      const w2 = legFrom(cj.platform);
      const ready = epochMs + (w1.seconds + PLAN.boardMarginS) * 1000;
      // be at the stop when the bus pulls in (at its first stop: when it leaves, the printed time)
      const boardOffset = (i === 0 ? ci.depart : ci.arrive) * 1000;
      const d = deps.find((x) => x.epochMs + boardOffset >= ready);
      if (!d) continue;
      const boardAt = d.epochMs + boardOffset;
      if (boardAt - epochMs > PLAN.horizonS * 1000) continue;
      const alightAt = d.epochMs + cj.arrive * 1000;
      const arriveAt = alightAt + w2.seconds * 1000;
      const walking = w1.seconds + w2.seconds;
      if (best && (arriveAt > best.arriveAt || (arriveAt === best.arriveAt && walking >= best.walkTo.seconds + best.walkFrom.seconds))) continue;
      const toAcc1 = accessesOfPlatform(graph, ci.platform)[w1.access];
      const fromAcc2 = accessesOfPlatform(graph, cj.platform)[w2.access];
      const ride = ridePath(tpl, ci, cj);
      best = {
        lineId: line.id, board: ci, alight: cj,
        walkTo: graph.pathTo(fwd, toAcc1), walkFrom: graph.pathTo(rev, fromAcc2),
        leaveAt: Math.max(epochMs, boardAt - (w1.seconds + PLAN.boardMarginS) * 1000),
        boardAt, alightAt, arriveAt,
        boardTimeKind: i === 0 ? 'timetable' : 'estimate',
        vehicleId: d.vehicleId,
        disputed: ci.disputed || cj.disputed,
        ridePoints: ride, rideM: cj.at - ci.at,
      };
    }
    if (best) plan.buses.push(best);
    else plan.noBusSoon.push(line.id);
  }

  const walkArrive = epochMs + walkS * 1000;
  plan.buses = plan.buses
    .filter((b) => b.arriveAt <= walkArrive + PLAN.maxLaterThanWalkS * 1000)
    .sort((a, b) => a.arriveAt - b.arriveAt)
    .slice(0, PLAN.maxBusOptions);
  return plan;
}
