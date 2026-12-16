import { describe, expect, it } from 'vitest';
import { localToLatLon } from '../utils/coordinates';
import type { XZ } from '../types/geography';
import { busesAt, type BusState } from './busSimulation';
import { campusEpoch } from './campusTime';
import { fixFrom, parseDemoBus } from './myLocation';
import { createOnBusTracker, matchBus, ON_BUS, recentSpeed } from './onBus';

const fix = ([x, z]: XZ, at: number, acc = 10) => {
  const { lat, lon } = localToLatLon(x, z);
  return fixFrom(lat, lon, acc, at);
};

describe('on the bus', () => {
  // a working-day morning with Line 1 and 2 buses on the road
  const t0 = campusEpoch('2026-12-08', 8 * 60 + 2);
  const running = (t: number) => busesAt(t).filter((b) => b.mode === 'running');

  it('measures speed over the recent fixes', () => {
    const a = fix([0, 0], 0);
    const b = fix([50, 0], 10_000);
    expect(recentSpeed([a], b)).toBeCloseTo(5, 3);
    expect(recentSpeed([], b)).toBeNull();
    expect(recentSpeed([fix([0, 0], 9_000)], b)).toBeNull(); // only 1 s old
  });

  it('matches a moving device to a simulated bus beside it, not a walker', () => {
    const bus = running(t0)[0];
    expect(bus).toBeDefined();
    const me = fix([bus.x + 8, bus.z], t0);
    expect(matchBus(me, 8, [bus])?.vehicleId).toBe(bus.vehicleId);
    expect(matchBus(me, 1.3, [bus])).toBeNull(); // walking pace
    expect(matchBus(fix([bus.x + 200, bus.z], t0), 8, [bus])).toBeNull(); // too far
    const waiting: BusState = { ...bus, mode: 'waiting' };
    expect(matchBus(me, 8, [waiting])).toBeNull();
  });

  it('says "on the bus" only after riding along, and "off" after leaving it', () => {
    const tr = createOnBusTracker();
    const id = running(t0)[0].vehicleId;
    const pos = (t: number): XZ => {
      const b = busesAt(t).find((v) => v.vehicleId === id)!;
      return [b.x, b.z];
    };
    let state = null;
    for (let k = 0; k <= 12; k++) state = tr.update(fix(pos(t0 + k * 2000), t0 + k * 2000), busesAt(t0 + k * 2000));
    expect(state?.vehicleId).toBe(id);
    // standing still beside the bus (at a stop) keeps the match; walking away ends it
    const end = t0 + 12 * 2000;
    const away = [pos(end)[0] + 300, pos(end)[1]] as XZ;
    for (let k = 1; k < ON_BUS.releaseFixes; k++) expect(tr.update(fix(away, end + k * 2000), busesAt(end + k * 2000))).not.toBeNull();
    expect(tr.update(fix(away, end + ON_BUS.releaseFixes * 2000), busesAt(end + ON_BUS.releaseFixes * 2000))).toBeNull();
  });

  it('reads the ride-along demo from the page link', () => {
    expect(parseDemoBus('?loc=bus:L2')).toBe('L2');
    expect(parseDemoBus('?loc=bus:l1')).toBe('L1');
    expect(parseDemoBus('?loc=22.69,114.21')).toBeNull();
  });
});
