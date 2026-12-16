import { describe, expect, it } from 'vitest';
import { LANDMARKS, PLACES, placeById, walkGraph } from '../data/navigation';
import { walkNetwork } from '../data/geography/walkNetwork';
import { hasPublishedTimes, departuresOn, TEMPLATES } from './busSimulation';
import { campusEpoch } from './campusTime';
import { searchPlaces } from './places';
import { accessesOf, planTrip, PLAN } from './tripPlanner';
import { clockReplanDue } from './routeView';
import { bearing, compassOf, turnOf, walkSteps } from './walkDirections';
import { toblerFactor, WALK } from './walkGraph';
import type { XZ } from '../types/geography';

const place = (id: string) => {
  const p = placeById.get(id);
  if (!p) throw new Error(`no place ${id}`);
  return p;
};
const route = (a: string, b: string) => walkGraph.route(accessesOf(walkGraph, place(a)), accessesOf(walkGraph, place(b)))!;
const near = (p: XZ, q: XZ, m: number) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= m;
/** a Tuesday in term, mid-morning */
const TUESDAY_10 = campusEpoch('2026-12-08', 10 * 60);

describe('walking network (OpenStreetMap)', () => {
  it('is one connected network that reaches all three campus areas', () => {
    const seen = new Set([0]);
    const stack = [0];
    while (stack.length) {
      const n = stack.pop()!;
      for (const e of walkGraph.adj[n]) {
        const m = walkGraph.other(e, n);
        if (!seen.has(m)) { seen.add(m); stack.push(m); }
      }
    }
    expect(seen.size).toBe(walkGraph.nodes.length);
    for (const area of ['upper', 'middle', 'lower']) expect(PLACES.some((p) => p.area === area && accessesOf(walkGraph, p).length)).toBe(true);
  });

  it('uses only mapped ways, each with its OSM id', () => {
    for (const w of walkNetwork.ways) expect(w.osmId).toMatch(/^way\/\d+$/);
    for (const e of walkGraph.edges) expect(e.length).toBeGreaterThan(0);
  });

  it('leaves out the Shaw College - Le Tian road the owner says does not exist (D19)', () => {
    for (const p of [[266.7, 7.8], [258.5, 16], [250.3, 26]] as XZ[]) {
      const hit = walkGraph.edges.some((e) => {
        const a = walkGraph.nodes[e.a]; const b = walkGraph.nodes[e.b];
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (e.length * e.length)));
        return near(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], 3) && walkNetwork.ways[e.way].osmId === 'way/732726574';
      });
      expect(hit, `${p}`).toBe(false);
    }
  });

  it('keeps University Drive pavements and crossings, never the road itself', () => {
    const drive = walkNetwork.ways.filter((w) => w.universityDrive);
    expect(drive.length).toBeGreaterThan(0);
    for (const w of drive) expect(['sidewalk', 'crossing', 'footway', 'steps', 'cycleway']).toContain(w.kind);
  });
});

describe('walking speed', () => {
  it('is 4.5 km/h on the flat, slower uphill and on steep descents', () => {
    expect(toblerFactor(0)).toBeCloseTo(1, 10);
    expect(WALK.flatMps * 3.6).toBeCloseTo(4.5, 10);
    expect(toblerFactor(0.1)).toBeLessThan(0.75);
    expect(toblerFactor(-0.05)).toBeGreaterThan(1);
    expect(toblerFactor(-0.25)).toBeLessThan(1);
    expect(toblerFactor(1)).toBe(toblerFactor(WALK.maxSlope));
  });
});

describe('places', () => {
  it('put the East Gate on the road between Liwen Hall and the Teaching Complex (owner, D29)', () => {
    const gate = placeById.get('g:node/6861210166')!;
    expect(gate.nameEn).toBe('East Gate');
    expect(gate.nameZh).toBe('东门');
    expect(gate.area).toBe('lower');
    const liwen = placeById.get('b:liwen-hall')!;
    const tx = placeById.get('b:teaching-complex')!;
    // east of both buildings' centres, and between them north to south
    expect(gate.anchor[0]).toBeGreaterThan(Math.max(liwen.anchor[0], tx.anchor[0]));
    expect(gate.anchor[1]).toBeGreaterThan(liwen.anchor[1]);
    expect(gate.anchor[1]).toBeLessThan(tx.anchor[1]);
    expect(searchPlaces(PLACES, 'east gate')[0].id).toBe(gate.id);
    expect(searchPlaces(PLACES, '东门')[0].id).toBe(gate.id);
  });

  it('include the named buildings, the ten stops and the named gates', () => {
    expect(PLACES.filter((p) => p.kind === 'stop')).toHaveLength(10);
    expect(PLACES.filter((p) => p.kind === 'gate').map((p) => p.nameEn).sort()).toEqual(['East Gate', 'School of Music North Gate', 'School of Music South Gate']);
    expect(PLACES.some((p) => p.id === 'b:university-library')).toBe(true);
  });

  it('all meet the network within 60 m', () => {
    for (const p of PLACES) {
      const acc = accessesOf(walkGraph, p);
      expect(acc.length, p.id).toBeGreaterThan(0);
      expect(acc[0].connectorM, p.id).toBeLessThan(60);
    }
  });

  it('can be found in English, Chinese and by alias', () => {
    // the building and the stop of the same name both come first
    expect(searchPlaces(PLACES, 'library').slice(0, 2).map((p) => p.id).sort()).toEqual(['b:university-library', 's:university-library']);
    expect(searchPlaces(PLACES, '图书馆').map((p) => p.id)).toContain('b:university-library');
    expect(searchPlaces(PLACES, 'TD').slice(0, 2).map((p) => p.id)).toContain('b:zhang-ling-bin-building');
    expect(searchPlaces(PLACES, 'south gate')[0].kind).toBe('gate');
    expect(searchPlaces(PLACES, 'staff residence').map((p) => p.id)).toContain('s:staff-residence');
    expect(searchPlaces(PLACES, 'harmonia college a')[0].id).toBe('b:harmonia-college-a');
    expect(searchPlaces(PLACES, 'staff 3')[0].id).toBe('b:staff-residence-3');
    expect(searchPlaces(PLACES, '')).toEqual([]);
  });
});

describe('walking routes', () => {
  it('follow the network: never shorter than the straight line, at a walking pace', () => {
    const pairs = [['b:muse-college-a', 'b:university-library'], ['b:teaching-a', 'b:university-sports-hall'], ['b:school-of-music', 'b:teaching-complex'], ['s:college', 'b:harmonia-college-a']];
    for (const [a, b] of pairs) {
      const r = route(a, b);
      const straight = Math.hypot(place(a).anchor[0] - place(b).anchor[0], place(a).anchor[1] - place(b).anchor[1]);
      expect(r.distanceM, `${a}-${b}`).toBeGreaterThan(straight * 0.8);
      const mps = r.distanceM / r.seconds;
      expect(mps).toBeGreaterThan(0.7);
      expect(mps).toBeLessThan(1.45);
      // the drawn line is continuous
      for (let i = 1; i < r.points.length; i++) expect(Math.hypot(r.points[i][0] - r.points[i - 1][0], r.points[i][1] - r.points[i - 1][1])).toBeLessThan(200);
    }
  });

  it('are the same length both ways; uphill takes longer', () => {
    const down = route('b:muse-college-a', 'b:university-library');
    const up = route('b:university-library', 'b:muse-college-a');
    expect(Math.abs(down.distanceM - up.distanceM)).toBeLessThan(25);
    expect(down.descentM).toBeGreaterThan(down.climbM);
    expect(up.seconds).toBeGreaterThan(down.seconds);
  });

  it('label the unmapped part: only the short links to the buildings', () => {
    const r = route('b:teaching-a', 'b:university-sports-hall');
    const unmapped = r.pieces.filter((p) => p.kind === 'connector');
    expect(unmapped.length).toBeLessThanOrEqual(2);
    expect(r.connectorM).toBe(unmapped.reduce((s, p) => s + p.lengthM, 0));
    expect(r.connectorM).toBeLessThan(60);
  });
});

describe('step-by-step directions', () => {
  it('start, end, and add up to the route', () => {
    const r = route('b:muse-college-a', 'b:university-library');
    const steps = walkSteps(r, walkGraph, LANDMARKS);
    expect(steps[0].kind).toBe('depart');
    expect(steps.at(-1)!.kind).toBe('arrive');
    expect(steps.reduce((s, x) => s + x.distanceM, 0)).toBeCloseTo(r.distanceM, 3);
    expect(steps.some((s) => s.universityDrive)).toBe(true);
    expect(steps.some((s) => s.kind === 'cross')).toBe(true);
    for (const s of steps) if (s.landmarkId) expect(LANDMARKS.some((l) => l.id === s.landmarkId)).toBe(true);
  });

  it('name turns and compass directions consistently', () => {
    expect(bearing([0, 0], [0, -10])).toBeCloseTo(0);
    expect(bearing([0, 0], [10, 0])).toBeCloseTo(90);
    expect(compassOf(bearing([0, 0], [-10, 10]))).toBe('sw');
    expect(turnOf(0, 90)).toBe('right');
    expect(turnOf(0, 270)).toBe('left');
    expect(turnOf(355, 5)).toBe('straight');
    expect(turnOf(0, 40)).toBe('slight-right');
    expect(turnOf(0, 170)).toBe('sharp-right');
  });
});

describe('trip planning with the shuttles', () => {
  const plan = planTrip(walkGraph, place('b:muse-college-a'), place('b:university-library'), TUESDAY_10);

  it('offers walking and timed buses, never inventing times', () => {
    expect(plan.walk).not.toBeNull();
    expect(plan.buses.length).toBeGreaterThan(0);
    for (const b of plan.buses) {
      expect(hasPublishedTimes(b.lineId)).toBe(true);
      expect(b.leaveAt).toBeGreaterThanOrEqual(TUESDAY_10);
      expect(b.boardAt).toBeGreaterThanOrEqual(b.leaveAt + b.walkTo.seconds * 1000);
      expect(b.alightAt).toBeGreaterThan(b.boardAt);
      expect(b.arriveAt).toBeCloseTo(b.alightAt + b.walkFrom.seconds * 1000, 0);
      // the boarding time is a real departure shifted by the template's estimate
      const tpl = TEMPLATES[b.lineId];
      const i = tpl.calls.indexOf(b.board);
      const offset = (i === 0 ? b.board.depart : b.board.arrive) * 1000;
      expect(departuresOn(b.lineId, '2026-12-08').some((d) => d.epochMs + offset === b.boardAt)).toBe(true);
      expect(b.arriveAt).toBeLessThanOrEqual(TUESDAY_10 + (plan.walk!.seconds + PLAN.maxLaterThanWalkS) * 1000);
    }
    // sorted by arrival
    for (let i = 1; i < plan.buses.length; i++) expect(plan.buses[i].arriveAt).toBeGreaterThanOrEqual(plan.buses[i - 1].arriveAt);
  });

  it('lists lines without published times separately, with no times', () => {
    for (const u of plan.untimed) expect(hasPublishedTimes(u.lineId)).toBe(false);
    expect(plan.untimed.map((u) => u.lineId)).toContain('L3');
  });

  it('mentions lines without times only while they run', () => {
    const late = planTrip(walkGraph, place('b:muse-college-a'), place('b:university-library'), campusEpoch('2026-12-08', 23 * 60 + 40));
    expect(late.untimed).toEqual([]);
  });

  it('suggests no bus for a short walk', () => {
    const p = planTrip(walkGraph, place('s:college'), place('b:harmonia-college-a'), TUESDAY_10);
    expect(p.buses).toEqual([]);
    expect(p.walk!.distanceM).toBeLessThan(400);
  });

  it('gives nothing for a trip to the same place', () => {
    const p = planTrip(walkGraph, place('b:teaching-a'), place('b:teaching-a'), TUESDAY_10);
    expect(p.walk).toBeNull();
    expect(p.buses).toEqual([]);
  });

  it('during navigation, follows the clock while walking or once the chosen bus has gone, not while waiting for it (Prompt 21)', () => {
    const b = plan.buses[0];
    expect(clockReplanDue(plan, -1, TUESDAY_10)).toBe(true);
    expect(clockReplanDue(plan, 0, b.boardAt - 30_000)).toBe(false);
    expect(clockReplanDue(plan, 0, b.boardAt)).toBe(false);
    expect(clockReplanDue(plan, 0, b.boardAt + 1000)).toBe(true);
    // an option that is no longer in the plan counts as walking
    expect(clockReplanDue(plan, plan.buses.length, TUESDAY_10)).toBe(true);
  });

  it('is deterministic', () => {
    const again = planTrip(walkGraph, place('b:muse-college-a'), place('b:university-library'), TUESDAY_10);
    expect(again.buses.map((b) => [b.lineId, b.boardAt, b.arriveAt])).toEqual(plan.buses.map((b) => [b.lineId, b.boardAt, b.arriveAt]));
    expect(again.walk!.distanceM).toBe(plan.walk!.distanceM);
  });
});
