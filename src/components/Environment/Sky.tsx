import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { appNow } from '../../services/appClock';
import { previewMoment } from '../../services/solar';
import { useAppStore } from '../../state/useAppStore';
import { allWallMaterials } from '../Buildings/buildingMaterials';
import { windAt } from '../../services/wind';
import { easeEnvironment, env, envUniforms, lightingClock, windUniforms } from './environment';

const RECOMPUTE_MS = 250;
/** "Play the day" (D37): a whole day of light in this many milliseconds */
export const TIMELAPSE_DAY_MS = 90_000;
const DAY_MS = 86_400_000;
let lapse: { startAt: number; elapsedMs: number } | null = null;
const windTarget = new THREE.Vector2(-0.7, 0.7);
let windStrength = 0.6;
let windPrimed = false;

/**
 * Runs before everything else each frame: works out the light for the current moment (or the
 * lighting preview), eases the shared environment towards it and applies the global parts (fog,
 * exposure, lit windows, animation clock).
 */
export function EnvironmentController() {
  const last = useRef(-Infinity);
  useFrame((state, dt) => {
    const s = useAppStore.getState();
    const step = Math.min(dt, 0.1);
    if (!s.reducedMotion) envUniforms.uTime.value += step;
    envUniforms.uSway.value += ((s.reducedMotion ? 0 : 1) - envUniforms.uSway.value) * Math.min(1, step * 2);

    const now = performance.now();
    let at: number | null = null;
    // the time-lapse runs from the moment it was started, and pauses with reduced motion
    if (s.timelapse) {
      lapse ??= { startAt: appNow(), elapsedMs: 0 };
      if (!s.reducedMotion) lapse.elapsedMs += step * 1000;
    } else lapse = null;
    if (now - last.current > (lapse ? 100 : RECOMPUTE_MS)) {
      last.current = now;
      at = lapse
        ? lapse.startAt + (lapse.elapsedMs / TIMELAPSE_DAY_MS) * DAY_MS
        : s.lightingPreview ? previewMoment(s.lightingPreview, appNow()) : appNow();
      lightingClock.shownAt = lapse || s.lightingPreview ? at : null;
    }
    easeEnvironment(at, Math.min(1, step * 2.5));
    // the breeze follows the real clock, even in a lighting preview or time-lapse
    if (at !== null || !windPrimed) {
      const w = windAt(appNow());
      windTarget.set(w.dirX, w.dirZ);
      windStrength = w.strength;
    }
    const kw = windPrimed ? Math.min(1, step * 0.5) : 1;
    windPrimed = true;
    windUniforms.uWindDir.value.lerp(windTarget, kw).normalize();
    windUniforms.uWindStrength.value += (windStrength - windUniforms.uWindStrength.value) * kw;

    const fog = state.scene.fog as THREE.Fog | null;
    if (fog) fog.color.copy(env.fog);
    state.gl.toneMappingExposure = s.brightness;
    for (const m of allWallMaterials()) m.emissiveIntensity = env.windows * 1.5;
  }, -1);
  return null;
}

const vertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w; // on the far plane, behind everything
}`;

const fragment = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizonSun;
uniform vec3 uHorizonAway;
uniform vec3 uFog;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uMoonDir;
uniform float uSunUp;
uniform float uMoonUp;
uniform float uMoonFraction;
uniform float uStars;
uniform float uTime;
varying vec3 vDir;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  // horizon warmer on the sun's side (orange at sunset, pink and violet opposite)
  float toward = dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz + 1e-5)) * 0.5 + 0.5;
  vec3 horizon = mix(uHorizonAway, uHorizonSun, toward * toward);
  vec3 col = mix(horizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.5));

  // sun: soft glow and a disc
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(sd, 18.0) * 0.18 + pow(sd, 300.0) * 0.5) * uSunUp;
  col = mix(col, uSunColor * 1.6 + 0.4, smoothstep(0.99955, 0.9997, sd) * uSunUp);

  // stars, fixed to the sky; a slow twinkle
  if (uStars > 0.001 && h > 0.0) {
    vec3 p = d * 260.0;
    vec3 cell = floor(p);
    float r = hash(cell);
    if (r > 0.986) {
      vec3 c = cell + 0.5 + (vec3(hash(cell + 1.7), hash(cell + 3.1), hash(cell + 5.3)) - 0.5) * 0.6;
      float s = smoothstep(0.22, 0.0, length(p - c));
      float tw = 0.75 + 0.25 * sin(uTime * 1.7 + r * 90.0);
      col += vec3(0.85, 0.9, 1.0) * s * tw * uStars * (0.4 + (r - 0.986) * 40.0) * smoothstep(0.0, 0.15, h);
    }
  }

  // moon: a disc lit on the sun's side, showing its phase
  float md = dot(d, uMoonDir);
  if (uMoonUp > 0.001 && md > 0.9993) {
    vec3 up = abs(uMoonDir.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 right = normalize(cross(uMoonDir, up));
    vec3 top = cross(right, uMoonDir);
    float R = 0.0262; // about 1.5 degrees, larger than life so it can be seen
    vec2 uv = vec2(dot(d, right), dot(d, top)) / R;
    float r2 = dot(uv, uv);
    if (r2 < 1.0) {
      vec2 toSun = vec2(dot(uSunDir, right), dot(uSunDir, top));
      toSun = length(toSun) > 1e-4 ? normalize(toSun) : vec2(1.0, 0.0);
      float x = dot(uv, toSun);
      float y = dot(uv, vec2(-toSun.y, toSun.x));
      float edge = (1.0 - 2.0 * uMoonFraction) * sqrt(max(0.0, 1.0 - y * y));
      float lit = smoothstep(edge - 0.06, edge + 0.06, x);
      float rim = smoothstep(1.0, 0.92, r2);
      vec3 moon = mix(col * 0.9 + vec3(0.03), vec3(0.96, 0.94, 0.86), lit);
      col = mix(col, moon, rim * uMoonUp);
    }
  }
  col += vec3(0.75, 0.8, 0.95) * pow(max(md, 0.0), 900.0) * 0.25 * uMoonUp * uMoonFraction;

  // below the horizon: exactly the fog colour, which the off-campus ground fades into
  col = mix(uFog, col, smoothstep(-0.015, 0.04, h));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Gradient sky dome with sun, moon and stars, centred on the camera. */
export function Sky() {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uZenith: { value: env.zenith },
          uHorizonSun: { value: env.horizonSun },
          uHorizonAway: { value: env.horizonAway },
          uFog: { value: env.fog },
          uSunDir: { value: env.sunDir },
          uSunColor: { value: env.sunColor },
          uMoonDir: { value: env.moonDir },
          uSunUp: { value: 1 },
          uMoonUp: { value: 0 },
          uMoonFraction: { value: 0 },
          uStars: { value: 0 },
          uTime: envUniforms.uTime,
        },
      }),
    [],
  );
  const geometry = useMemo(() => new THREE.SphereGeometry(5000, 48, 24), []);

  useFrame(({ camera }) => {
    mesh.current?.position.copy(camera.position);
    const u = material.uniforms;
    u.uSunUp.value = env.sunUp;
    u.uMoonUp.value = env.moonUp;
    u.uMoonFraction.value = env.moonFraction;
    u.uStars.value = env.stars;
  });

  return <mesh ref={mesh} geometry={geometry} material={material} renderOrder={-10} frustumCulled={false} name="sky" />;
}
