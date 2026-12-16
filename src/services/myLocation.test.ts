import { describe, expect, it } from 'vitest';
import { geography } from '../data/geography';
import { placeById, PLACES, walkGraph } from '../data/navigation';
import { localToLatLon } from '../utils/coordinates';
import type { XZ } from '../types/geography';
import {
  arrowRelative, distanceToCampus, fixFrom, headingAlong, headingFromOrientation, lengthOf, MAX_CONNECTOR_M,
  myLocationPlace, nearestPlace, ON_CAMPUS_MARGIN_M, onCampus, parseDemoLocation, pointAlong, progressAlong, reachOf, routeDirection,
} from './myLocation';
import { planTrip } from './tripPlanner';
import { campusEpoch } from './campusTime';

const at = ([x, z]: XZ) => {
  const { lat, lon } = localToLatLon(x, z);
  return fixFrom(lat, lon, 10, 0);
};

describe('my location', () => {
  it('turns a WGS-84 reading into the campus frame', () => {
    const f = at([700, -230]);
    expect(f.xz[0]).toBeCloseTo(700, 3);
    expect(f.xz[1]).toBeCloseTo(-230, 3);
    expect(f.demo).toBe(false);
  });

  it('reads a demo position from the page link, near the campus only', () => {
    expect(parseDemoLocation('?loc=22.6925,114.2103')).toEqual({ lat: 22.6925, lon: 114.2103 });
    expect(parseDemoLocation('?at=2026-12-08T10:00&loc=22.69, 114.21')).toEqual({ lat: 22.69, lon: 114.21 });
    expect(parseDemoLocation('?loc=39.9,116.4')).toBeNull(); // Beijing
    expect(parseDemoLocation('?loc=abc')).toBeNull();
    expect(parseDemoLocation('')).toBeNull();
  });

  it('knows when the position is on the campus', () => {
    const p = myLocationPlace(at([700, -230]), geography.campusAreas);
    expect(p.id).toBe('me');
    expect(p.area).toBe('lower');
    expect(distanceToCampus(geography.campusAreas, [700, -230])).toBe(0);
    expect(distanceToCampus(geography.campusAreas, [1600, -1170])).toBeGreaterThan(500);
  });

  it('routes from a position on campus, re-planned from wherever the walker is', () => {
    const lib = placeById.get('b:university-library')!;
    const t = campusEpoch('2026-12-08', 10 * 60);
    const a = planTrip(walkGraph, myLocationPlace(at([690, -215]), geography.campusAreas), lib, t);
    const b = planTrip(walkGraph, myLocationPlace(at([660, -245]), geography.campusAreas), lib, t);
    expect(a.walk).not.toBeNull();
    expect(b.walk).not.toBeNull();
    // the walker moved about 40 m towards the library: the new route is shorter
    expect(b.walk!.distanceM).toBeLessThan(a.walk!.distanceM);
    // and it starts where the walker is (through the short unmapped link)
    expect(b.walk!.points[0][0]).toBeCloseTo(660, 0);
    expect(b.walk!.points[0][1]).toBeCloseTo(-245, 0);
  });

  it('gives no walking route far from the mapped paths, only the nearest gate in a straight line', () => {
    expect(reachOf(walkGraph, [700, -230]).routable).toBe(true);
    const far = reachOf(walkGraph, [1600, -1170]);
    expect(far.routable).toBe(false);
    expect(far.connectorM).toBeGreaterThan(MAX_CONNECTOR_M);
    const gate = nearestPlace(PLACES, [1600, -1170], 'gate')!;
    expect(gate.place.nameEn).toBe('East Gate');
    expect(gate.distanceM).toBeCloseTo(Math.hypot(1600 - gate.place.anchor[0], -1170 - gate.place.anchor[1]), 6);
  });

  it('starts routes from "my location" only on the campus (D38)', () => {
    const areas = geography.campusAreas;
    expect(onCampus(areas, walkGraph, [700, -230])).toBe(true);
    expect(onCampus(areas, walkGraph, [1600, -1170])).toBe(false);
    // just outside an outline (a gate, or a poor fix) still counts; 100-200 m out does not, even
    // where the mapped paths are near enough for the old 250 m rule
    let near = 0, out = 0;
    for (let x = -1500; x <= 1500; x += 37) {
      for (let z = -1200; z <= 1200; z += 37) {
        const d = distanceToCampus(areas, [x, z]);
        if (d > 0 && d < ON_CAMPUS_MARGIN_M - 5) { expect(onCampus(areas, walkGraph, [x, z])).toBe(true); near++; }
        if (d > 100 && d < 200 && reachOf(walkGraph, [x, z]).routable && reachOf(walkGraph, [x, z]).connectorM > 30) {
          expect(onCampus(areas, walkGraph, [x, z])).toBe(false);
          out++;
        }
      }
    }
    expect(near).toBeGreaterThan(20);
    expect(out).toBeGreaterThan(20);
  });

  it('measures and walks along a polyline', () => {
    const line: XZ[] = [[0, 0], [0, -30], [40, -30]];
    expect(lengthOf(line)).toBe(70);
    expect(pointAlong(line, 10)).toEqual([0, -10]);
    expect(pointAlong(line, 50)).toEqual([20, -30]);
    expect(pointAlong(line, 500)).toEqual([40, -30]);
  });

  it('points the arrow along the route ahead (routes from "my location" start there)', () => {
    // north (z decreasing) for 30 m, then east
    expect(headingAlong([[0, 0], [0, -30], [40, -30]], [0, 0], 20)).toBeCloseTo(0, 6);
    // 10 m before the corner, looking 20 m ahead: towards the north-east
    expect(headingAlong([[0, -20], [0, -30], [40, -30]], [0, -20], 20)).toBeCloseTo(45, 6);
    expect(headingAlong([[0, -30], [40, -30]], [0, -30], 20)).toBeCloseTo(90, 6);
  });

  it('finds how far along the route you are, between plans', () => {
    const line: XZ[] = [[0, 0], [0, -30], [40, -30]];
    expect(progressAlong(line, [0, 0])).toBeCloseTo(0, 6);
    expect(progressAlong(line, [2, -12])).toBeCloseTo(12, 6);
    expect(progressAlong(line, [10, -33])).toBeCloseTo(40, 6);
    expect(progressAlong(line, [99, -30])).toBeCloseTo(70, 6);
  });

  it('turns the navigation map along the path, not along the short way onto it', () => {
    // 12 m south-east onto a path that runs north-east (as from the Teaching buildings to the library stop)
    const route: XZ[] = [[0, 0], [8.5, 8.5], [58, -41]];
    expect(headingAlong(route, [0, 0], 20)).toBeGreaterThan(90);
    const d = routeDirection(route, [0, 0]);
    expect(d).toBeGreaterThan(30);
    expect(d).toBeLessThan(60);
    // once on the path, straight along it
    expect(routeDirection(route, [20, -3])).toBeCloseTo(45, 0);
  });

  it('turns the arrow by the phone heading', () => {
    expect(arrowRelative(90, 0)).toBe(90);
    expect(arrowRelative(90, 90)).toBe(0);
    expect(arrowRelative(10, 350)).toBe(20);
    expect(arrowRelative(350, 10)).toBe(340);
  });

  it('reads the compass heading from orientation events', () => {
    // iOS: webkitCompassHeading is already a compass heading
    expect(headingFromOrientation({ alpha: 12, webkitCompassHeading: 75 }, 0)).toBe(75);
    // absolute alpha turns anticlockwise: facing east is alpha 270
    expect(headingFromOrientation({ alpha: 270, absolute: true }, 0)).toBe(90);
    // in landscape the screen is turned by 90°
    expect(headingFromOrientation({ alpha: 0, absolute: true }, 90)).toBe(90);
    // a relative (non-absolute) alpha is no compass
    expect(headingFromOrientation({ alpha: 30, absolute: false }, 0)).toBeNull();
  });
});
