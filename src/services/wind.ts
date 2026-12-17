import { campusClock } from './campusTime';

/**
 * The breeze that moves the trees, grass, flowers, leaves, wind streaks and cloud (owner, Prompt
 * 15, D37). It is illustrative, not weather data: the app has no weather feed and works offline.
 * It blows from the north-east in the cool months and from the south-east in the warm ones (the
 * usual monsoon directions on this coast), swings slowly round that over the hours and comes in
 * gusts that roll across the campus. Like the buses it comes from the clock alone, so every
 * visitor sees the same breeze. The numbers are AI choices (SOURCE_AUDIT §7.5, P15-1).
 */
export interface Wind {
  /** unit vector the wind blows towards, in the local frame (x east, z south) */
  dirX: number;
  dirZ: number;
  /** 0 calm … 1 a lively breeze */
  strength: number;
}

const TAU = Math.PI * 2;
const HOUR = 3600;

/** Compass bearing (degrees) the wind comes from on a campus date (YYYY-MM-DD). */
export function seasonalFromDeg(date: string): number {
  const month = Number(date.slice(5, 7));
  return month >= 4 && month <= 9 ? 135 : 45;
}

/** The breeze at a moment (epoch ms). */
export function windAt(epochMs: number): Wind {
  const t = epochMs / 1000;
  const from =
    seasonalFromDeg(campusClock(epochMs).date) +
    25 * Math.sin((TAU * t) / (3.1 * HOUR)) +
    10 * Math.sin((TAU * t) / (0.78 * HOUR) + 1.1);
  // blowing towards the opposite of where it comes from; bearings are clockwise from north (-z)
  const to = ((from + 180) * Math.PI) / 180;
  const strength = Math.min(1, Math.max(0.2, 0.58 + 0.22 * Math.sin((TAU * t) / (2.3 * HOUR) + 1.3) + 0.12 * Math.sin((TAU * t) / (0.52 * HOUR))));
  return { dirX: Math.sin(to), dirZ: -Math.cos(to), strength };
}

/** metres per second the gusts roll across the campus (for the look, not a wind speed) */
export const GUST_SPEED = 40;

/**
 * Gust strength (0 … wind strength) at a point and animation time, the same formula as the GLSL
 * below: two waves rolling downwind, bent a little across it.
 */
export function gustAt(x: number, z: number, timeS: number, w: Wind): number {
  const along = x * w.dirX + z * w.dirZ;
  const across = -x * w.dirZ + z * w.dirX;
  const a = Math.sin(along * 0.03 - timeS * 0.03 * GUST_SPEED + Math.sin(across * 0.02) * 1.5) * 0.5 + 0.5;
  const b = Math.sin(along * 0.011 - timeS * 0.011 * GUST_SPEED + across * 0.006) * 0.5 + 0.5;
  return w.strength * (0.35 + 0.65 * a * b);
}

/** GLSL for the same gusts; needs `uniform float uTime;` declared by the shader. */
export const WIND_GLSL = /* glsl */ `
uniform vec2 uWindDir;
uniform float uWindStrength;
float windGust(vec2 xz) {
  float along = dot(xz, uWindDir);
  float across = dot(xz, vec2(-uWindDir.y, uWindDir.x));
  float a = sin(along * 0.03 - uTime * ${(0.03 * GUST_SPEED).toFixed(3)} + sin(across * 0.02) * 1.5) * 0.5 + 0.5;
  float b = sin(along * 0.011 - uTime * ${(0.011 * GUST_SPEED).toFixed(3)} + across * 0.006) * 0.5 + 0.5;
  return uWindStrength * (0.35 + 0.65 * a * b);
}
// transpose() is GLSL ES 3.0 only; this one also works in WebGL 1 (the WeChat Mini Program draws with WebGL 1)
mat3 wfTranspose(mat3 m) {
  return mat3(m[0].x, m[1].x, m[2].x, m[0].y, m[1].y, m[2].y, m[0].z, m[1].z, m[2].z);
}
`;
