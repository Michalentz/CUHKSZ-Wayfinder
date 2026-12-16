/**
 * Colours and light levels for a given solar altitude. The keyframes are artistic choices (the
 * semi-cartoon look of the master prompt, Part 11): soft light and long shadows after sunrise,
 * bright light at midday, orange and pink skies at sunset, dark blue nights that stay readable.
 * Pure data and maths, so it is the same for every visitor and can be tested.
 */

/** sRGB, 0–1 per channel */
export type RGB = [number, number, number];

export interface SkyPalette {
  /** sky straight up */
  zenith: RGB;
  /** horizon on the sun's side and on the opposite side */
  horizonSun: RGB;
  horizonAway: RGB;
  /** distance fog and the backdrop below the horizon */
  fog: RGB;
  /** sunlight colour and intensity (0 when the sun is down) */
  sun: RGB;
  sunIntensity: number;
  /** sky and ground bounce light */
  hemiSky: RGB;
  hemiGround: RGB;
  hemiIntensity: number;
  ambient: number;
}

interface Key extends SkyPalette {
  alt: number;
}

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

const key = (alt: number, c: Record<'zenith' | 'horizonSun' | 'horizonAway' | 'fog' | 'sun' | 'hemiSky' | 'hemiGround', string>, sunIntensity: number, hemiIntensity: number, ambient: number): Key => ({
  alt,
  zenith: hex(c.zenith), horizonSun: hex(c.horizonSun), horizonAway: hex(c.horizonAway), fog: hex(c.fog),
  sun: hex(c.sun), hemiSky: hex(c.hemiSky), hemiGround: hex(c.hemiGround),
  sunIntensity, hemiIntensity, ambient,
});

/** Keyframes by solar altitude in degrees, ascending. */
export const SKY_KEYS: readonly Key[] = [
  key(-18, { zenith: '#070c1d', horizonSun: '#18223f', horizonAway: '#121a33', fog: '#141c36', sun: '#ff7a45', hemiSky: '#7389cc', hemiGround: '#232a3b' }, 0, 1.05, 0.1),
  key(-9, { zenith: '#0d1633', horizonSun: '#3a3560', horizonAway: '#1b2547', fog: '#1e2848', sun: '#ff7a45', hemiSky: '#7a8bc6', hemiGround: '#272d3e' }, 0, 1.05, 0.1),
  key(-4, { zenith: '#1d2b5a', horizonSun: '#c4706a', horizonAway: '#4b4a7a', fog: '#56567f', sun: '#ff7a45', hemiSky: '#b4a3d6', hemiGround: '#4a4050' }, 0, 1.0, 0.08),
  key(0, { zenith: '#35589a', horizonSun: '#ff9c6b', horizonAway: '#b392b5', fog: '#c6a2b3', sun: '#ff8c4d', hemiSky: '#d9c3e6', hemiGround: '#756f78' }, 1.9, 1.0, 0.05),
  key(4, { zenith: '#5486c8', horizonSun: '#ffbe85', horizonAway: '#e3c6c9', fog: '#e8cfc8', sun: '#ffa860', hemiSky: '#eddbe8', hemiGround: '#8c9077' }, 2.8, 0.95, 0.04),
  key(10, { zenith: '#6ea4dc', horizonSun: '#ffe2c0', horizonAway: '#dbe7ef', fog: '#dfe8ec', sun: '#ffd6a8', hemiSky: '#e6ecf6', hemiGround: '#97ad7d' }, 3.2, 0.78, 0.04),
  key(25, { zenith: '#64a3e4', horizonSun: '#e6f1f8', horizonAway: '#d4e8f5', fog: '#d6e9f5', sun: '#fff1de', hemiSky: '#e3f0fb', hemiGround: '#9cbf83' }, 3.4, 0.62, 0.04),
  key(60, { zenith: '#5a9de6', horizonSun: '#dbedf9', horizonAway: '#cfe6f5', fog: '#cfe6f5', sun: '#fff8ef', hemiSky: '#e3f2ff', hemiGround: '#9cbf83' }, 3.5, 0.6, 0.04),
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** The palette at a solar altitude (degrees), interpolated between keyframes and clamped at the ends. */
export function paletteAt(altDeg: number): SkyPalette {
  const keys = SKY_KEYS;
  if (altDeg <= keys[0].alt) return keys[0];
  if (altDeg >= keys[keys.length - 1].alt) return keys[keys.length - 1];
  let i = 0;
  while (keys[i + 1].alt < altDeg) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const t = smoothstep(0, 1, (altDeg - a.alt) / (b.alt - a.alt));
  return {
    zenith: mix(a.zenith, b.zenith, t), horizonSun: mix(a.horizonSun, b.horizonSun, t), horizonAway: mix(a.horizonAway, b.horizonAway, t),
    fog: mix(a.fog, b.fog, t), sun: mix(a.sun, b.sun, t), sunIntensity: lerp(a.sunIntensity, b.sunIntensity, t),
    hemiSky: mix(a.hemiSky, b.hemiSky, t), hemiGround: mix(a.hemiGround, b.hemiGround, t), hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity, t),
    ambient: lerp(a.ambient, b.ambient, t),
  };
}

/** 0 by day … 1 at night: windows light up gradually from just before sunset. */
export const windowGlowAt = (altDeg: number) => smoothstep(8, -4, altDeg);
/** 0 by day … 1 once it is dark: bus headlights, light pools. */
export const nightAt = (altDeg: number) => smoothstep(3, -6, altDeg);
/** stars fade in during nautical twilight */
export const starsAt = (altDeg: number) => smoothstep(-5, -12, altDeg);

/**
 * Streetlights switch on one by one as the sun sets (and off as it rises): each lamp has its own
 * threshold in this range of solar altitude, degrees.
 */
export const LAMP_ON_RANGE: readonly [number, number] = [-1, 3];
export const lampThreshold = (unit: number) => LAMP_ON_RANGE[0] + unit * (LAMP_ON_RANGE[1] - LAMP_ON_RANGE[0]);

/** Moonlight intensity: brighter with a fuller moon, none when it is below the horizon. */
export const moonlightAt = (moonAltDeg: number, fraction: number) => smoothstep(-1, 12, moonAltDeg) * (0.12 + 0.38 * fraction);
