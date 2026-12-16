import type { LineId } from '../types/transport';
import type { BusState } from './busSimulation';
import type { LocationFix } from './myLocation';

/**
 * "You seem to be on the bus" (owner, Prompt 14, D34): the device's position compared with the
 * SIMULATED buses. The buses are not tracked, so a match means "you are moving with a simulated
 * bus", never that a real bus was seen. The recent fixes are kept in memory for the speed only and
 * go nowhere (D30). Thresholds are AI choices (SOURCE_AUDIT §7.4, M6-11).
 */
export const ON_BUS = {
  /** faster than a brisk walk (m/s) before a match counts */
  minSpeedMps: 2.5,
  /** a bus within max(minRadiusM, accuracy + marginM) metres matches */
  minRadiusM: 30,
  marginM: 15,
  /** speed is measured over fixes 4–20 s old */
  speedWindowS: [4, 20] as const,
  /** fixes in a row that must match the same bus before "on the bus", and miss it before "off" */
  confirmFixes: 2,
  releaseFixes: 3,
};

export interface BusMatch {
  vehicleId: string;
  lineId: LineId;
  distanceM: number;
}

export const matchRadius = (fix: LocationFix) => Math.max(ON_BUS.minRadiusM, fix.accuracyM + ON_BUS.marginM);

/** Speed (m/s) from an older fix in the window to `now`, or null when there is none. */
export function recentSpeed(history: readonly LocationFix[], now: LocationFix): number | null {
  const [lo, hi] = ON_BUS.speedWindowS;
  const old = history.find((f) => now.at - f.at >= lo * 1000 && now.at - f.at <= hi * 1000);
  if (!old) return null;
  return Math.hypot(now.xz[0] - old.xz[0], now.xz[1] - old.xz[1]) / ((now.at - old.at) / 1000);
}

/** The nearest bus in service within the match radius, if the device is moving fast enough. */
export function matchBus(fix: LocationFix, speedMps: number | null, buses: readonly BusState[]): BusMatch | null {
  if (speedMps === null || speedMps < ON_BUS.minSpeedMps) return null;
  const r = matchRadius(fix);
  let best: BusMatch | null = null;
  for (const b of buses) {
    if (b.mode === 'waiting' || b.mode === 'returning') continue;
    const d = Math.hypot(b.x - fix.xz[0], b.z - fix.xz[1]);
    if (d <= r && (!best || d < best.distanceM)) best = { vehicleId: b.vehicleId, lineId: b.lineId, distanceM: d };
  }
  return best;
}

/**
 * Follows the fixes: "on the bus" after `confirmFixes` matches with the same bus, "off" after
 * `releaseFixes` fixes away from it (standing still at a stop keeps you on it).
 */
export function createOnBusTracker() {
  const history: LocationFix[] = [];
  let current: BusMatch | null = null;
  let pending: string | null = null;
  let hits = 0;
  let misses = 0;
  return {
    update(fix: LocationFix, buses: readonly BusState[]): BusMatch | null {
      history.push(fix);
      while (history.length && fix.at - history[0].at > ON_BUS.speedWindowS[1] * 1000 + 5000) history.shift();
      if (current) {
        const id = current.vehicleId;
        const b = buses.find((v) => v.vehicleId === id && v.mode !== 'waiting' && v.mode !== 'returning');
        const d = b ? Math.hypot(b.x - fix.xz[0], b.z - fix.xz[1]) : Infinity;
        if (d <= matchRadius(fix)) {
          misses = 0;
          current = { ...current, distanceM: d };
        } else if (++misses >= ON_BUS.releaseFixes) {
          current = null;
          misses = 0;
        }
        return current;
      }
      const m = matchBus(fix, recentSpeed(history.slice(0, -1), fix), buses);
      if (m && m.vehicleId === pending) hits++;
      else {
        pending = m?.vehicleId ?? null;
        hits = m ? 1 : 0;
      }
      if (m && hits >= ON_BUS.confirmFixes) {
        current = m;
        pending = null;
        hits = 0;
      }
      return current;
    },
    reset() {
      history.length = 0;
      current = null;
      pending = null;
      hits = misses = 0;
    },
  };
}
