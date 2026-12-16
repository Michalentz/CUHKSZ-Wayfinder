import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { terrain } from '../../data/campus';
import { geography } from '../../data/geography';
import { pointInPolygon, seededRandom } from '../../utils/geometry2d';
import { env, envUniforms, windUniforms } from './environment';

/** streaks at once, segments along each, and how long each lives (s) */
const COUNT = 44;
const SEG = 40;

const vertexShader = /* glsl */ `
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;
attribute float aS;
attribute float aSide;
attribute vec3 aOrigin;
/* length, start time, life, loop (-1, 0 or 1) */
attribute vec4 aParams;
attribute float aSeed;
varying float vAcross;
varying float vFade;
#include <fog_pars_vertex>

// the streak in its own frame: x downwind, y up, z across; a lazy wave, and sometimes a curl
vec3 pathAt(float s, float L, float curl, float seed, float lt) {
  vec3 p = vec3(s * L, sin(s * 3.8 + seed * 5.0) * 1.6, sin(s * 5.6 + seed * 6.3 + lt * 2.5) * L * 0.045);
  if (curl != 0.0) {
    float th = clamp((s - 0.42) / 0.22, 0.0, 1.0) * 6.2831853;
    float r = L * 0.085;
    p.x += r * sin(th);
    p.z += curl * r * (1.0 - cos(th));
    p.y += r * 0.25 * sin(th * 0.5);
  }
  return p;
}

vec3 worldAt(float s, float L, float curl, float seed, float lt, float age) {
  vec3 q = pathAt(s, L, curl, seed, lt);
  vec3 ax = vec3(uWindDir.x, 0.0, uWindDir.y);
  vec3 az = vec3(-uWindDir.y, 0.0, uWindDir.x);
  float travel = age * (7.0 + 9.0 * uWindStrength);
  return aOrigin + ax * (q.x + travel) + vec3(0.0, q.y, 0.0) + az * q.z;
}

void main() {
  float L = aParams.x;
  float age = uTime - aParams.y;
  float lt = clamp(age / aParams.z, 0.0, 1.0);
  // drawn from the tail end like a brush stroke, then wiped away behind the head
  float head = smoothstep(0.0, 0.62, lt);
  float tail = smoothstep(0.38, 1.0, lt);
  float u = (aS - tail) / max(head - tail, 1e-3);
  float inside = step(0.0, u) * step(u, 1.0);
  float taper = sin(clamp(u, 0.0, 1.0) * 3.14159265);
  float s = clamp(aS, tail, head);
  vec3 p = worldAt(s, L, aParams.w, aSeed, lt, age);
  vec3 p2 = worldAt(min(s + 0.01, 1.0), L, aParams.w, aSeed, lt, age);
  vec3 p0 = worldAt(max(s - 0.01, 0.0), L, aParams.w, aSeed, lt, age);
  vec3 tangent = normalize(p2 - p0 + vec3(1e-4, 0.0, 0.0));
  vec3 toEye = normalize(cameraPosition - p);
  vec3 side = normalize(cross(tangent, toEye) + vec3(0.0, 1e-4, 0.0));
  float dist = length(cameraPosition - p);
  // a few pixels wide from any distance
  float width = max(0.9, dist * 0.0024) * taper * inside;
  p += side * aSide * width;
  vAcross = aSide;
  vFade = inside * taper;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fragmentShader = /* glsl */ `
uniform vec3 uColour;
uniform float uOpacity;
varying float vAcross;
varying float vFade;
#include <fog_pars_fragment>
void main() {
  float a = (1.0 - smoothstep(0.35, 1.0, abs(vAcross))) * vFade * uOpacity;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColour, a);
  #include <fog_fragment>
}`;

interface Streak { life: number; offset: number; length: number; curl: number; seed: number; cycle: number }

/**
 * Wind streaks (owner, Prompt 15, D37): white curling lines that ride the breeze over the campus,
 * drawn like a brush stroke and wiped away, some with a curl, the cartoon way of showing wind.
 * Each lives a few seconds and comes back somewhere else; where is decided from a seed, so the
 * pattern is the same for every visitor. Hidden with reduced motion.
 */
export function WindStreaks() {
  const { geometry, streaks, origin, params, seeds, campus, box } = useMemo(() => {
    const rand = seededRandom(20261207);
    const base = new THREE.InstancedBufferGeometry();
    const s: number[] = [], side: number[] = [], index: number[] = [];
    for (let i = 0; i <= SEG; i++) {
      s.push(i / SEG, i / SEG);
      side.push(-1, 1);
      if (i < SEG) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    // three.js needs a position attribute; the shader works out the real positions
    base.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(s.length * 3), 3));
    base.setAttribute('aS', new THREE.Float32BufferAttribute(s, 1));
    base.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    base.setIndex(index);
    const origin = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 3), 3);
    const params = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
    const seeds = new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1);
    origin.setUsage(THREE.DynamicDrawUsage);
    params.setUsage(THREE.DynamicDrawUsage);
    base.setAttribute('aOrigin', origin);
    base.setAttribute('aParams', params);
    base.setAttribute('aSeed', seeds);
    base.instanceCount = COUNT;
    const streaks: Streak[] = Array.from({ length: COUNT }, (_, i) => {
      seeds.setX(i, rand());
      return { life: 6 + rand() * 5, offset: rand() * 20, length: 45 + rand() * 55, curl: rand() < 0.4 ? (rand() < 0.5 ? -1 : 1) : 0, seed: rand(), cycle: -1 };
    });
    const campus = geography.campusAreas.map((a) => a.polygon);
    const pts = campus.flat();
    const box = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
    return { geometry: base, streaks, origin, params, seeds, campus, box };
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
          uTime: envUniforms.uTime,
          uWindDir: windUniforms.uWindDir,
          uWindStrength: windUniforms.uWindStrength,
          uColour: { value: new THREE.Color('#ffffff') },
          uOpacity: { value: 0.6 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: true,
      }),
    [],
  );
  const mesh = useRef<THREE.Mesh>(null);

  useFrame(() => {
    const t = envUniforms.uTime.value;
    const u = material.uniforms;
    // white by day, a faint silver at night; more of them in a stronger breeze; none with reduced motion
    const day = 1 - env.night;
    (u.uColour.value as THREE.Color).setRGB(0.78 + 0.22 * day, 0.82 + 0.18 * day, 0.92 + 0.08 * day);
    u.uOpacity.value = (0.22 + 0.4 * day) * (0.55 + 0.6 * windUniforms.uWindStrength.value) * envUniforms.uSway.value;
    if (mesh.current) mesh.current.visible = envUniforms.uSway.value > 0.02;
    let changed = false;
    streaks.forEach((k, i) => {
      const cycle = Math.floor((t + k.offset) / k.life);
      if (cycle === k.cycle) return;
      k.cycle = cycle;
      changed = true;
      // a new place each time, somewhere over the campus, seeded by streak and cycle
      const r = seededRandom(i * 7919 + cycle * 104729 + 17);
      let x = 0, z = 0;
      for (let tries = 0; tries < 12; tries++) {
        x = box[0] + r() * (box[1] - box[0]);
        z = box[2] + r() * (box[3] - box[2]);
        if (campus.some((p) => pointInPolygon(x, z, p))) break;
      }
      // start upwind, so the streak passes over the point
      const w = windUniforms.uWindDir.value;
      x -= w.x * k.length * 0.8;
      z -= w.y * k.length * 0.8;
      origin.setXYZ(i, x, terrain.heightAt(x, z) + 16 + r() * 22, z);
      params.setXYZW(i, k.length, cycle * k.life - k.offset, k.life, k.curl);
    });
    if (changed) {
      origin.needsUpdate = true;
      params.needsUpdate = true;
    }
    seeds.needsUpdate = false;
  });

  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} renderOrder={3} name="wind-streaks" />;
}
