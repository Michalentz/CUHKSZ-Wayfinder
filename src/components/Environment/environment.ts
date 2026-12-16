import * as THREE from 'three';
import { moonlightAt, nightAt, paletteAt, smoothstep, starsAt, windowGlowAt, type RGB } from '../../services/skyPalette';
import { moonAt, sunAt, toDegrees } from '../../services/solar';

/**
 * The lighting environment shared by every part of the scene. `env` holds the values on screen;
 * the controller (EnvironmentController) recomputes a target from the clock (or the lighting
 * preview) and eases `env` towards it, so changes are always smooth.
 */
export interface EnvState {
  sunAltDeg: number;
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  moonFraction: number;
  moonUp: number;
  sunUp: number;
  /** the shadow-casting light: the sun by day, the moon (or a dim light from above) at night */
  keyDir: THREE.Vector3;
  keyColor: THREE.Color;
  keyIntensity: number;
  shadowIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  ambient: number;
  zenith: THREE.Color;
  horizonSun: THREE.Color;
  horizonAway: THREE.Color;
  fog: THREE.Color;
  sunColor: THREE.Color;
  stars: number;
  /** 0 by day … 1 at night (headlights, light pools) */
  night: number;
  /** 0 … 1 lit windows */
  windows: number;
}

const make = (): EnvState => ({
  sunAltDeg: 45, sunDir: new THREE.Vector3(0, 1, 0), moonDir: new THREE.Vector3(0, -1, 0), moonFraction: 0, moonUp: 0, sunUp: 1,
  keyDir: new THREE.Vector3(-0.4, 0.8, 0.4).normalize(), keyColor: new THREE.Color('#fff8ef'), keyIntensity: 2.6, shadowIntensity: 1,
  hemiSky: new THREE.Color('#e3f2ff'), hemiGround: new THREE.Color('#9cbf83'), hemiIntensity: 1.2, ambient: 0.18,
  zenith: new THREE.Color('#5a9de6'), horizonSun: new THREE.Color('#cfe6f5'), horizonAway: new THREE.Color('#cfe6f5'),
  fog: new THREE.Color('#cfe6f5'), sunColor: new THREE.Color('#fff8ef'), stars: 0, night: 0, windows: 0,
});

export const env = make();
const target = make();
let primed = false;

/** Animation clock and sway strength for the shader-animated scenery (stops with reduced motion). */
export const envUniforms = { uTime: { value: 0 }, uSway: { value: 1 } };

/** The moment the light shows when it is not now (a preview or the time-lapse), for the panel. */
export const lightingClock = { shownAt: null as number | null };

/** The breeze (services/wind.ts, D37), eased by the controller; shared by every wind shader. */
export const windUniforms = { uWindDir: { value: new THREE.Vector2(-0.7, 0.7) }, uWindStrength: { value: 0.6 } };

const srgb = (c: THREE.Color, rgb: RGB) => c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
const MIN_KEY_ELEVATION = Math.sin(THREE.MathUtils.degToRad(12));
const NIGHT_KEY = new THREE.Vector3(0.35, 1, 0.45).normalize();
const MOON_COLOUR = new THREE.Color('#9fb4ff');

/**
 * Keep the light at least 12° up: shadows stay long but sensible at sunrise and sunset, and the
 * ground still catches the warm light.
 */
function clampElevation(v: THREE.Vector3) {
  if (v.y >= MIN_KEY_ELEVATION) return v;
  const h = Math.hypot(v.x, v.z) || 1;
  const c = Math.sqrt(1 - MIN_KEY_ELEVATION * MIN_KEY_ELEVATION);
  return v.set((v.x / h) * c, MIN_KEY_ELEVATION, (v.z / h) * c);
}

/** The environment at a moment (epoch ms). */
export function computeTarget(epochMs: number, out: EnvState = target): EnvState {
  const sun = sunAt(epochMs);
  const moon = moonAt(epochMs);
  const alt = toDegrees(sun.altitude);
  const moonAlt = toDegrees(moon.altitude);
  const p = paletteAt(alt);
  out.sunAltDeg = alt;
  out.sunDir.set(...sun.dir);
  out.moonDir.set(...moon.dir);
  out.moonFraction = moon.fraction;
  out.moonUp = smoothstep(-1, 3, moonAlt);
  out.sunUp = smoothstep(-1.5, 1, alt);
  srgb(out.zenith, p.zenith);
  srgb(out.horizonSun, p.horizonSun);
  srgb(out.horizonAway, p.horizonAway);
  srgb(out.fog, p.fog);
  srgb(out.sunColor, p.sun);
  srgb(out.hemiSky, p.hemiSky);
  srgb(out.hemiGround, p.hemiGround);
  out.hemiIntensity = p.hemiIntensity;
  out.ambient = p.ambient;
  out.stars = starsAt(alt);
  out.night = nightAt(alt);
  out.windows = windowGlowAt(alt);
  if (alt > -5) {
    clampElevation(out.keyDir.copy(out.sunDir));
    out.keyColor.copy(out.sunColor);
    out.keyIntensity = p.sunIntensity;
  } else {
    // moonlight fades in as the sky darkens
    const fade = smoothstep(-5, -10, alt);
    const moonI = moonlightAt(moonAlt, moon.fraction) * fade;
    if (moonAlt > 1) clampElevation(out.keyDir.copy(out.moonDir));
    else out.keyDir.copy(NIGHT_KEY);
    out.keyColor.copy(MOON_COLOUR);
    out.keyIntensity = moonAlt > 1 ? moonI : 0.06 * fade;
  }
  // soft-edged, never fully black (semi-cartoon); fading with the light at dusk
  out.shadowIntensity = Math.min(0.92, out.keyIntensity / 1.2) * (alt > -5 ? 1 : 0.6);
  return out;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Ease the on-screen environment towards the target; `k` = 1 jumps straight there. */
export function easeEnvironment(epochMs: number | null, k: number) {
  if (epochMs !== null) computeTarget(epochMs);
  if (!primed) {
    k = 1;
    primed = true;
  }
  const e = env;
  const t = target;
  e.sunAltDeg = lerp(e.sunAltDeg, t.sunAltDeg, k);
  for (const key of ['sunDir', 'moonDir', 'keyDir'] as const) e[key].lerp(t[key], k).normalize();
  for (const key of ['keyColor', 'hemiSky', 'hemiGround', 'zenith', 'horizonSun', 'horizonAway', 'fog', 'sunColor'] as const) e[key].lerp(t[key], k);
  for (const key of ['moonFraction', 'moonUp', 'sunUp', 'keyIntensity', 'shadowIntensity', 'hemiIntensity', 'ambient', 'stars', 'night', 'windows'] as const) {
    e[key] = lerp(e[key], t[key], k);
  }
}
