import { describe, expect, it } from 'vitest';
import { buildingById } from '../campus';
import { geography } from '../geography';
import { distanceToPolygonEdge, distanceToPolyline, pointInPolygon } from '../../utils/geometry2d';
import type { LegPoint, PathId } from '../../types/transport';
import { network } from './network';
import { ALIASES } from './routeAliases';
import { LINES, SIMULATED_LINES } from './routes';
import { SCHEDULES } from './schedules';
import { STOP_IDS, STOP_RECORDS, STOPS } from './stops';

const legRange = (path: PathId, p: LegPoint) =>
  p === 'begin' ? 0 : p === 'end' ? network.paths[path].lengthM : network.markers[p][network.paths[path].direction];

describe('stops and lines (current official timetable S4, 2026-09-01)', () => {
  it('has exactly the ten stops printed in the timetable', () => {
    expect(STOP_IDS.sort()).toEqual([
      'college', 'conference-complex', 'dao-yuan-east', 'research-sports-hall', 'school-of-music',
      'staff-residence', 'student-centre-shaw', 'teaching-complex', 'university-library', 'zhang-ling-bin',
    ]);
    for (const s of Object.values(STOPS)) expect(s.status).toContain('VERIFIED_IN_PRIMARY_TIMETABLE');
  });

  it('does not omit Line 3, and simulates it from the current timetable', () => {
    expect(LINES.L3.simulated).toBe(true);
    expect(LINES.L3.status).toContain('VERIFIED_IN_PRIMARY_TIMETABLE');
    expect(SCHEDULES.L3.patterns.every((p) => p.kind === 'flexible')).toBe(true);
  });

  it('keeps Line 1A as a separate provisional record, never simulated or merged', () => {
    expect(LINES.L1A.simulated).toBe(false);
    expect(LINES.L1A.status).toEqual(expect.arrayContaining(['SOURCE_UNREACHABLE', 'REQUIRES_MANUAL_CONFIRMATION']));
    expect(LINES.L1A.dashed).toBe(true);
    expect(ALIASES.filter((a) => a.alias === 'Line 1A').every((a) => !a.confirmed)).toBe(true);
  });

  it('keeps superseded and unreachable lines as records only', () => {
    expect(LINES.L4.simulated).toBe(false);
    expect(LINES.L4.status).toEqual(['SUPERSEDED']);
    expect(LINES.L3X.simulated).toBe(false);
  });

  it('records every non-current stop name separately, without merging it into a current stop', () => {
    for (const r of STOP_RECORDS) {
      expect(STOP_IDS).not.toContain(r.id);
      expect(r.status.some((s) => s === 'SUPERSEDED' || s === 'SOURCE_UNREACHABLE')).toBe(true);
    }
  });

  it('links each stop to buildings that exist in the campus model', () => {
    for (const s of Object.values(STOPS)) for (const b of s.nearBuildings) expect(buildingById.has(b), `${s.id}: ${b}`).toBe(true);
  });

  it('gives every simulated line a schedule with a departure stop it actually serves', () => {
    for (const l of SIMULATED_LINES) {
      for (const p of SCHEDULES[l.id].patterns) {
        expect(p.from, l.id).toBeDefined();
        expect(l.legs![0].calls[0], l.id).toBe(p.from);
      }
    }
  });
});

describe('stop calls follow the timetable', () => {
  it('calls only at stops printed for the line, honouring "Return Only", unless the call is marked as disputed', () => {
    for (const l of SIMULATED_LINES) {
      const printed = new Map(l.timetableStops.map((t) => [t.stopId, t]));
      for (const leg of l.legs!) {
        const direction = network.paths[leg.path].direction;
        for (const stop of leg.calls) {
          if (leg.disputed?.includes(stop)) continue;
          expect(printed.has(stop), `${l.id} calls at ${stop}`).toBe(true);
          expect(Boolean(printed.get(stop)!.returnOnly) && direction === 'down', `${l.id} ${stop} is return only`).toBe(false);
        }
      }
      for (const t of l.timetableStops) expect(l.legs!.some((leg) => leg.calls.includes(t.stopId as never)), `${l.id} never calls at ${t.stopId}`).toBe(true);
    }
  });

  it('flags every line with an owner-reported call as conflicting, and lists the call among its stops', () => {
    for (const l of SIMULATED_LINES) {
      for (const leg of l.legs!) {
        for (const stop of leg.disputed ?? []) {
          expect(leg.calls, `${l.id} ${leg.path}`).toContain(stop);
          expect(l.status, l.id).toContain('CONFLICTING_INFORMATION');
        }
      }
    }
    expect(LINES.L2.legs!.flatMap((x) => x.disputed ?? [])).toEqual(['student-centre-shaw']); // C12
    expect(LINES.L3.legs!.flatMap((x) => x.disputed ?? [])).toHaveLength(4); // C13
  });

  it('has a platform for every call, inside the leg, in travel order', () => {
    for (const l of SIMULATED_LINES) {
      for (const leg of l.legs!) {
        const [from, to] = [legRange(leg.path, leg.from), legRange(leg.path, leg.to)];
        const s = leg.calls.map((stop) => {
          const p = network.platforms.find((q) => q.stopId === stop && q.pathId === leg.path);
          expect(p, `${l.id}: no platform for ${stop} on ${leg.path}`).toBeDefined();
          expect(p!.s).toBeGreaterThanOrEqual(from - 1);
          expect(p!.s).toBeLessThanOrEqual(to + 1);
          return p!.s;
        });
        expect(s, `${l.id} ${leg.path}`).toEqual([...s].sort((a, b) => a - b));
      }
    }
  });

  it('puts the Student Centre and Shaw College platforms in different places (owner, D9)', () => {
    const ps = network.platforms.filter((p) => p.stopId === 'student-centre-shaw');
    expect(ps.map((p) => `${p.direction}:${p.nameEn}`).sort()).toEqual(['down:Student Centre', 'up:Shaw College']);
    expect(Math.hypot(ps[0].position[0] - ps[1].position[0], ps[0].position[1] - ps[1].position[1])).toBeGreaterThan(50);
  });

  it('puts both School of Music stops just before the North Gate of MUS & The Eighth College, on its Upper Campus side, facing each other (owner, D18, D22)', () => {
    // where the gate road (OSM way/1551689201) meets University Drive: node/14114498107
    const [jx, jz] = [-228.7, 288.1];
    const ps = network.platforms.filter((q) => q.stopId === 'school-of-music');
    expect(ps.map((p) => p.direction).sort()).toEqual(['down', 'up']);
    // across the road from each other: the same road point, about a road's width apart
    expect(Math.hypot(ps[0].roadPoint[0] - ps[1].roadPoint[0], ps[0].roadPoint[1] - ps[1].roadPoint[1])).toBeLessThan(0.5);
    expect(Math.hypot(ps[0].position[0] - ps[1].position[0], ps[0].position[1] - ps[1].position[1])).toBeLessThan(12);
    for (const p of ps) {
      const c = network.paths[p.pathId].centreline;
      let s = 0;
      let junction = { d: Infinity, s: 0 };
      c.forEach((q, i) => {
        if (i) s += Math.hypot(q[0] - c[i - 1][0], q[1] - c[i - 1][1]);
        const d = Math.hypot(q[0] - jx, q[1] - jz);
        if (d < junction.d) junction = { d, s };
      });
      expect(junction.d, p.id).toBeLessThan(0.5);
      // before the junction going down; so, going up, just after it
      const ahead = p.direction === 'down' ? junction.s - p.s : p.s - junction.s;
      expect(ahead, p.id).toBeGreaterThan(0);
      expect(ahead, p.id).toBeLessThan(40);
    }
  });

  it('gives every trunk stop a platform on each side of the road (owner, D8)', () => {
    for (const stop of LINES.L1.timetableStops) {
      const ps = network.platforms.filter((p) => p.stopId === stop.stopId);
      expect(ps.map((p) => p.direction).sort(), stop.stopId).toEqual(['down', 'up']);
    }
  });
});

describe('route geometry', () => {
  it('runs only along roads drawn in the 3D campus (every 2 m checked)', () => {
    for (const [id, p] of Object.entries(network.paths)) {
      const c = p.centreline;
      for (let i = 1; i < c.length; i++) {
        const steps = Math.ceil(Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]) / 2);
        for (let j = 0; j <= steps; j++) {
          const x = c[i - 1][0] + ((c[i][0] - c[i - 1][0]) * j) / steps;
          const z = c[i - 1][1] + ((c[i][1] - c[i - 1][1]) * j) / steps;
          const off = Math.min(...geography.roads.map((r) => distanceToPolyline(x, z, r.points)));
          expect(off, `${id} at ${x.toFixed(0)},${z.toFixed(0)}`).toBeLessThan(0.5);
        }
      }
    }
  });

  it('joins up: the Line 2 branch starts where it leaves the shared route', () => {
    const branch = network.paths['l2-down'].centreline[0];
    const trunk = network.paths['trunk-down'].centreline;
    expect(distanceToPolyline(branch[0], branch[1], trunk)).toBeLessThan(1);
    const end = network.paths['trunk-down'].centreline.at(-1)!;
    const start = network.paths['trunk-up'].centreline[0];
    expect(Math.hypot(end[0] - start[0], end[1] - start[1])).toBeLessThan(1);
  });

  it('stays on campus except along University Drive (scope rule D3)', () => {
    const polys = geography.campusAreas.map((a) => a.polygon);
    const corridor = geography.roads.filter((r) => r.kind === 'corridor');
    for (const [id, p] of Object.entries(network.paths)) {
      for (const [x, z] of p.centreline) {
        const onCampus = polys.some((poly) => pointInPolygon(x, z, poly) || distanceToPolygonEdge(x, z, poly) < 30);
        const onDrive = corridor.some((r) => distanceToPolyline(x, z, r.points) < 25);
        expect(onCampus || onDrive, `${id} at ${x},${z}`).toBe(true);
      }
    }
  });
});
