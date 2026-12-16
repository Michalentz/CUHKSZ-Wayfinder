import SunCalc from 'suncalc';
import { geography } from '../data/geography';
import { campusClock, campusEpoch } from './campusTime';

/**
 * Sun and moon over the campus, from SunCalc (Agafonkin, BSD-2-Clause) at the campus
 * coordinates. Pure functions of an epoch-millisecond time: every visitor sees the same sky at
 * the same moment, wherever they are.
 */
export const CAMPUS_LAT = geography.meta.origin.lat;
export const CAMPUS_LON = geography.meta.origin.lon;

const DEG = 180 / Math.PI;

export interface SkyBody {
  /** radians above the horizon (negative below) */
  altitude: number;
  /** radians from south towards west (SunCalc's convention) */
  azimuth: number;
  /** unit vector towards the body in scene axes: x = east, y = up, z = south */
  dir: [number, number, number];
}

/** Scene direction for a SunCalc altitude/azimuth. */
export function directionOf(altitude: number, azimuth: number): [number, number, number] {
  const c = Math.cos(altitude);
  return [-Math.sin(azimuth) * c, Math.sin(altitude), Math.cos(azimuth) * c];
}

export function sunAt(epochMs: number): SkyBody {
  const p = SunCalc.getPosition(new Date(epochMs), CAMPUS_LAT, CAMPUS_LON);
  return { altitude: p.altitude, azimuth: p.azimuth, dir: directionOf(p.altitude, p.azimuth) };
}

export interface MoonState extends SkyBody {
  /** illuminated fraction, 0 (new) … 1 (full) */
  fraction: number;
  /** true between new and full moon */
  waxing: boolean;
}

export function moonAt(epochMs: number): MoonState {
  const d = new Date(epochMs);
  const p = SunCalc.getMoonPosition(d, CAMPUS_LAT, CAMPUS_LON);
  const ill = SunCalc.getMoonIllumination(d);
  return { altitude: p.altitude, azimuth: p.azimuth, dir: directionOf(p.altitude, p.azimuth), fraction: ill.fraction, waxing: ill.phase < 0.5 };
}

export interface SunTimes {
  /** epoch ms; civil dawn and dusk are when the sun is 6° below the horizon */
  dawn: number;
  sunrise: number;
  solarNoon: number;
  sunset: number;
  dusk: number;
}

/** Sun times for a campus date (YYYY-MM-DD, Asia/Shanghai). */
export function sunTimesOn(date: string): SunTimes {
  const t = SunCalc.getTimes(new Date(campusEpoch(date, 12 * 60)), CAMPUS_LAT, CAMPUS_LON);
  return {
    dawn: t.dawn.getTime(), sunrise: t.sunrise.getTime(), solarNoon: t.solarNoon.getTime(),
    sunset: t.sunset.getTime(), dusk: t.dusk.getTime(),
  };
}

export type LightPhase = 'night' | 'dawn' | 'sunrise' | 'morning' | 'afternoon' | 'sunset' | 'dusk';

/**
 * The phase of the day named in the app: night below civil twilight (sun 6° under the horizon),
 * dawn/dusk in civil twilight, sunrise/sunset while the sun is within 6° above the horizon.
 */
export function lightPhase(sun: Pick<SkyBody, 'altitude' | 'azimuth'>): LightPhase {
  const alt = sun.altitude * DEG;
  // SunCalc azimuth: negative = east of south (before solar noon)
  const am = sun.azimuth < 0;
  if (alt < -6) return 'night';
  if (alt < 0) return am ? 'dawn' : 'dusk';
  if (alt < 6) return am ? 'sunrise' : 'sunset';
  return am ? 'morning' : 'afternoon';
}

export type LightingPreview = 'morning' | 'noon' | 'sunset' | 'night';

/**
 * The moment shown by a lighting preview, on the campus date of `epochMs`. Previews only change
 * the lighting; the buses and timetables always use the real clock.
 */
export function previewMoment(kind: LightingPreview, epochMs: number): number {
  const date = campusClock(epochMs).date;
  const t = sunTimesOn(date);
  switch (kind) {
    case 'morning': return t.sunrise + 100 * 60_000;
    case 'noon': return t.solarNoon;
    case 'sunset': return t.sunset - 14 * 60_000;
    case 'night': return t.dusk + 150 * 60_000;
  }
}

export const toDegrees = (rad: number) => rad * DEG;
