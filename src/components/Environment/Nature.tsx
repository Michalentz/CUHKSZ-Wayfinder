import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { decorGeography, terrain } from '../../data/campus';
import { scatterPlants, type Plant } from '../../services/plants';
import { WIND_GLSL } from '../../services/wind';
import { seededRandom } from '../../utils/geometry2d';
import { env, envUniforms, windUniforms } from './environment';
import { campusTrees } from './Trees';

/**
 * Small living things for the close-up views (owner, Prompt 15, D37): grass and flowers that bend
 * in the breeze, leaves blown off the trees, butterflies over the flower beds by day and fireflies
 * at night. All of it is moved by shaders on the graphics card, from the shared animation clock
 * and wind, and stops with reduced motion. Decoration only (SOURCE_AUDIT §7.5, P15-3).
 */

const nature = { uLight: { value: 1 }, uDay: { value: 1 }, uNight: { value: 0 } };
let plantCache: Plant[] | null = null;
const campusPlants = () => (plantCache ??= scatterPlants(decorGeography, campusTrees()));

/** Bend a plant material in the wind: more towards the top (y up to `height` m), with the gusts. */
function withWindBend<T extends THREE.Material>(m: T, amount: number, key: string): T {
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, windUniforms);
    shader.uniforms.uTime = envUniforms.uTime;
    shader.uniforms.uSway = envUniforms.uSway;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nuniform float uSway;\n${WIND_GLSL}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec2 plantAt = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        vec3 windLocal = (wfTranspose(mat3(instanceMatrix)) * vec3(uWindDir.x, 0.0, uWindDir.y)) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
        float h = max(position.y, 0.0);
        float gust = windGust(plantAt);
        float ph = plantAt.x * 0.37 + plantAt.y * 0.29;
        float bendK = uSway * h * h * ${amount.toFixed(3)};
        transformed.xz += windLocal.xz * bendK * (gust + 0.4 * gust * sin(uTime * 3.1 + ph));
        transformed.x += sin(uTime * 2.3 + ph) * bendK * 0.22;
        transformed.z += cos(uTime * 1.9 + ph * 1.3) * bendK * 0.15;
        transformed.y -= bendK * gust * 0.25;`,
      );
  };
  m.customProgramCacheKey = () => key;
  return m;
}

function coloured(g: THREE.BufferGeometry, bottom: [number, number, number], top: [number, number, number], height: number) {
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, p.getY(i) / height));
    for (let k = 0; k < 3; k++) c[i * 3 + k] = bottom[k] + (top[k] - bottom[k]) * t;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** Three crossed, slightly leaning blades. */
function tuftGeometry() {
  const blades = [0, 1, 2, 3].map((k) => {
    const g = new THREE.BufferGeometry();
    const lean = 0.12 + 0.06 * k;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.07, 0, 0, 0.07, 0, 0, lean, 0.62 + 0.1 * (k % 2), 0.03], 3));
    g.rotateY((k / 4) * Math.PI * 2 + 0.4);
    g.computeVertexNormals();
    return g;
  });
  return coloured(mergeGeometries(blades)!, [0.42, 0.62, 0.3], [0.86, 1, 0.62], 0.7);
}

const STEM = 0.58;
function stemGeometry() {
  const stem = new THREE.CylinderGeometry(0.018, 0.026, STEM, 4, 2).translate(0, STEM / 2, 0);
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.16, 0, 0.17, 0.27, 0.02, 0.02, 0.24, 0], 3));
  leaf.computeVertexNormals();
  const leaf2 = leaf.clone().rotateY(Math.PI).translate(0, 0.1, 0);
  stem.deleteAttribute('uv');
  return coloured(mergeGeometries([stem.toNonIndexed(), leaf, leaf2])!, [0.3, 0.52, 0.24], [0.45, 0.72, 0.32], STEM);
}

/** A flat six-petal head facing up; the centre is a separate mesh. */
function petalGeometry() {
  const shape = new THREE.Shape();
  const N = 72;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = 0.2 * (0.45 + 0.55 * Math.abs(Math.cos(3 * a)));
    if (i === 0) shape.moveTo(r * Math.cos(a), r * Math.sin(a));
    else shape.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  const g = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, STEM, 0);
  // cupped a little: the petal tips rise
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.hypot(p.getX(i), p.getZ(i)) * 0.25);
  g.computeVertexNormals();
  return g;
}
const centreGeometry = () => new THREE.SphereGeometry(0.06, 8, 4).scale(1, 0.55, 1).translate(0, STEM + 0.03, 0);

const GRASS = ['#7dbb5c', '#8cc866', '#6aab53', '#98cf72', '#79b45f'].map((c) => new THREE.Color(c));
export const FLOWERS = ['#f7f3ea', '#ffd23f', '#ff8fab', '#e85a5a', '#b48cff', '#ff9f45', '#fbd0e0'].map((c) => new THREE.Color(c));

export function Plants() {
  const plants = useMemo(campusPlants, []);
  const tufts = useMemo(() => plants.filter((p) => p.kind === 0), [plants]);
  const flowers = useMemo(() => plants.filter((p) => p.kind === 1), [plants]);
  const geo = useMemo(() => ({ tuft: tuftGeometry(), stem: stemGeometry(), petal: petalGeometry(), centre: centreGeometry() }), []);
  const mats = useMemo(() => {
    const side = { side: THREE.DoubleSide } as const;
    return {
      tuft: withWindBend(new THREE.MeshLambertMaterial({ ...side, vertexColors: true }), 0.55, 'tuft-wind'),
      stem: withWindBend(new THREE.MeshLambertMaterial({ ...side, vertexColors: true }), 0.5, 'stem-wind'),
      petal: withWindBend(new THREE.MeshLambertMaterial({ ...side }), 0.5, 'petal-wind'),
      centre: withWindBend(new THREE.MeshLambertMaterial({ color: '#ffc928' }), 0.5, 'centre-wind'),
    };
  }, []);
  const refs = { tuft: useRef<THREE.InstancedMesh>(null), stem: useRef<THREE.InstancedMesh>(null), petal: useRef<THREE.InstancedMesh>(null), centre: useRef<THREE.InstancedMesh>(null) };

  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const place = (mesh: THREE.InstancedMesh | null, list: Plant[], colour?: (p: Plant) => THREE.Color) => {
      if (!mesh) return;
      list.forEach((p, i) => {
        o.position.set(p.x, terrain.heightAt(p.x, p.z) - 0.04, p.z);
        o.rotation.set(0, p.yaw, 0);
        o.scale.setScalar(p.scale * (p.kind === 0 ? 1.5 : 1.25));
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        if (colour) mesh.setColorAt(i, colour(p));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
    place(refs.tuft.current, tufts, (p) => GRASS[Math.floor(p.tint * GRASS.length) % GRASS.length]);
    place(refs.stem.current, flowers);
    place(refs.petal.current, flowers, (p) => FLOWERS[Math.floor(p.tint * FLOWERS.length) % FLOWERS.length]);
    place(refs.centre.current, flowers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tufts, flowers]);

  return (
    <group name="plants">
      <instancedMesh ref={refs.tuft} args={[geo.tuft, mats.tuft, tufts.length]} />
      <instancedMesh ref={refs.stem} args={[geo.stem, mats.stem, flowers.length]} />
      <instancedMesh ref={refs.petal} args={[geo.petal, mats.petal, flowers.length]} />
      <instancedMesh ref={refs.centre} args={[geo.centre, mats.centre, flowers.length]} />
    </group>
  );
}

/** Where the camera is looking, on the ground: leaves are blown near there. */
function focusOf(camera: THREE.Camera, out: THREE.Vector2) {
  const d = new THREE.Vector3();
  camera.getWorldDirection(d);
  const ground = 20;
  const t = d.y < -0.05 ? (camera.position.y - ground) / -d.y : 400;
  out.set(camera.position.x + d.x * t, camera.position.z + d.z * t);
  return out;
}

const LEAF_COUNT = 260;
const LEAF_COLOURS = ['#6fb35a', '#8cc66a', '#c9b74a', '#e0a040', '#c8743a', '#9cc95e'].map((c) => new THREE.Color(c));

const leafVertex = /* glsl */ `
uniform float uTime;
uniform float uSway;
${WIND_GLSL}
attribute vec3 aOrigin;
/* start time, life, seed, drop (m) */
attribute vec4 aParams;
attribute vec3 aColour;
varying vec3 vColour;
varying float vShade;
varying float vFade;
#include <fog_pars_vertex>
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
void main() {
  float age = uTime - aParams.x;
  float lt = clamp(age / aParams.y, 0.0, 1.0);
  float seed = aParams.z;
  vec3 w = vec3(uWindDir.x, 0.0, uWindDir.y);
  vec3 across = vec3(-uWindDir.y, 0.0, uWindDir.x);
  float gust = windGust(aOrigin.xz);
  // blown downwind, swinging side to side, sinking to the ground
  vec3 centre = aOrigin + w * age * (1.2 + 6.0 * gust) + across * sin(age * 1.7 + seed * 9.0) * 1.3
    + vec3(0.0, -aParams.w * lt + 0.4 * sin(age * 2.3 + seed * 4.0), 0.0);
  float dist = length(cameraPosition - centre);
  vFade = smoothstep(0.0, 0.06, lt) * (1.0 - smoothstep(0.88, 1.0, lt)) * step(0.01, uSway);
  float size = 0.34 * clamp(dist / 80.0, 1.0, 4.0) * vFade;
  // tumbling
  float a1 = age * (2.0 + seed * 3.0) + seed * 6.28;
  float a2 = age * (1.3 + seed * 2.0);
  vec3 local = rotZ(a2) * rotX(a1) * (position * size);
  vShade = 0.65 + 0.35 * abs(cos(a1));
  vColour = aColour;
  vec4 mvPosition = viewMatrix * vec4(centre + local, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const leafFragment = /* glsl */ `
uniform float uLight;
varying vec3 vColour;
varying float vShade;
varying float vFade;
#include <fog_pars_fragment>
void main() {
  if (vFade < 0.01) discard;
  gl_FragColor = vec4(vColour * vShade * uLight, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** Leaves blown off the trees near where the camera looks, tumbling down the breeze. */
export function Leaves() {
  const camera = useThree((s) => s.camera);
  const { geometry, origin, params, colour, cycles, lives, offsets } = useMemo(() => {
    const rand = seededRandom(512);
    const g = new THREE.InstancedBufferGeometry();
    // a pointed leaf, flat in the x-z plane, with a midrib fold
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, 0.12, -0.42, 1, 0, 0, 0, 0.12, 0.42, 0, 0.05, 0], 3));
    g.setIndex([0, 4, 1, 1, 4, 2, 2, 4, 3, 3, 4, 0]);
    const origin = new THREE.InstancedBufferAttribute(new Float32Array(LEAF_COUNT * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const params = new THREE.InstancedBufferAttribute(new Float32Array(LEAF_COUNT * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const colour = new THREE.InstancedBufferAttribute(new Float32Array(LEAF_COUNT * 3), 3);
    for (let i = 0; i < LEAF_COUNT; i++) {
      const c = LEAF_COLOURS[Math.floor(rand() * LEAF_COLOURS.length)];
      colour.setXYZ(i, c.r, c.g, c.b);
    }
    g.setAttribute('aOrigin', origin);
    g.setAttribute('aParams', params);
    g.setAttribute('aColour', colour);
    g.instanceCount = LEAF_COUNT;
    return {
      geometry: g, origin, params, colour,
      cycles: new Int32Array(LEAF_COUNT).fill(-1),
      lives: Float32Array.from({ length: LEAF_COUNT }, () => 5 + rand() * 4),
      offsets: Float32Array.from({ length: LEAF_COUNT }, () => rand() * 10),
    };
  }, []);
  const material = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: leafVertex, fragmentShader: leafFragment, side: THREE.DoubleSide, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...windUniforms, uTime: envUniforms.uTime, uSway: envUniforms.uSway, uLight: nature.uLight },
    }),
    [],
  );
  const trees = useMemo(campusTrees, []);
  const focus = useMemo(() => new THREE.Vector2(), []);

  useFrame(() => {
    const t = envUniforms.uTime.value;
    focusOf(camera, focus);
    const radius = Math.min(400, Math.max(60, camera.position.distanceTo(new THREE.Vector3(focus.x, camera.position.y, focus.y)) * 0.5 + 60));
    let changed = false;
    for (let i = 0; i < LEAF_COUNT; i++) {
      const cycle = Math.floor((t + offsets[i]) / lives[i]);
      if (cycle === cycles[i]) continue;
      cycles[i] = cycle;
      changed = true;
      const r = seededRandom(i * 7919 + cycle * 15485863 + 3);
      // a tree near the focus (a few tries), else anywhere
      let tree = trees[Math.floor(r() * trees.length)];
      for (let k = 0; k < 24; k++) {
        const c = trees[Math.floor(r() * trees.length)];
        if (Math.hypot(c.x - focus.x, c.z - focus.y) < radius) { tree = c; break; }
      }
      if (!tree) continue;
      const g = terrain.heightAt(tree.x, tree.z);
      const crown = (tree.kind === 0 ? 4.4 : 5.2) * tree.scale;
      const a = r() * Math.PI * 2, d = r() * 2.2 * tree.scale;
      const y = g + crown * (0.75 + r() * 0.35);
      origin.setXYZ(i, tree.x + Math.cos(a) * d, y, tree.z + Math.sin(a) * d);
      params.setXYZW(i, cycle * lives[i] - offsets[i], lives[i], r(), y - g - 0.1);
    }
    if (changed) {
      origin.needsUpdate = true;
      params.needsUpdate = true;
    }
    colour.needsUpdate = false;
  });

  return <mesh geometry={geometry} material={material} frustumCulled={false} name="leaves" />;
}

const BUTTERFLIES = 70;
const butterflyVertex = /* glsl */ `
uniform float uTime;
uniform float uSway;
uniform float uDay;
attribute float aWing;
attribute vec3 aHome;
attribute vec2 aSeed;
attribute vec3 aColour;
varying vec2 vUv;
varying vec3 vColour;
#include <fog_pars_vertex>
vec3 flight(float t) {
  return vec3(sin(t * 0.53) * 4.0 + sin(t * 1.31) * 1.4, 1.1 + 0.6 * sin(t * 2.1) + 0.3 * sin(t * 0.7), cos(t * 0.41) * 4.0 + cos(t * 1.7) * 1.2);
}
void main() {
  float t = uTime * (0.8 + 0.4 * aSeed.x) + aSeed.y * 100.0;
  vec3 p = aHome + flight(t);
  vec3 ahead = aHome + flight(t + 0.05) - p;
  float yaw = atan(ahead.z, ahead.x);
  float flap = (0.25 + 0.95 * (0.5 + 0.5 * sin(uTime * 16.0 + aSeed.y * 30.0))) * step(0.01, uSway);
  float dist = length(cameraPosition - p);
  float size = 0.26 * clamp(dist / 70.0, 1.0, 4.0) * uDay;
  // a wing: x along the body, z out to the side; it folds up about the body
  vec3 v = position;
  v = vec3(v.x, abs(v.z) * sin(flap), v.z * cos(flap));
  float c = cos(yaw), s = sin(yaw);
  v = vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c) * size;
  vUv = uv;
  vColour = aColour;
  vec4 mvPosition = viewMatrix * vec4(p + v, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const butterflyFragment = /* glsl */ `
uniform float uLight;
varying vec2 vUv;
varying vec3 vColour;
#include <fog_pars_fragment>
void main() {
  // two lobes per wing, a dark edge and a pale spot
  vec2 q = vUv * 2.0 - 1.0;
  float fore = length((q - vec2(0.25, 0.35)) / vec2(0.75, 0.62));
  float hind = length((q - vec2(-0.35, 0.3)) / vec2(0.55, 0.55));
  float d = min(fore, hind);
  if (d > 1.0 || q.y < -0.02) discard;
  vec3 col = mix(vColour, vColour * 0.25, smoothstep(0.72, 0.95, d));
  col = mix(col, vec3(1.0), smoothstep(0.25, 0.0, length(q - vec2(0.45, 0.55))) * 0.8);
  gl_FragColor = vec4(col * uLight, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
const BUTTERFLY_COLOURS = ['#ff9f2e', '#ffd84a', '#f6f3ea', '#5aa9ff', '#ff6f91', '#ffb35c'].map((c) => new THREE.Color(c));

/** Butterflies round the flower beds, by day. */
export function Butterflies() {
  const geometry = useMemo(() => {
    const rand = seededRandom(7);
    const beds = campusPlants().filter((p) => p.kind === 1);
    const g = new THREE.InstancedBufferGeometry();
    // two wings: uv (0..1, 0..1) across each; z from the body out
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 0, 1.6, -1, 0, 1.6, -1, 0, 0, 1, 0, 0, 1, 0, -1.6, -1, 0, -1.6], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0.5, 1, 0.5, 1, 1, 0, 1, 0, 0.5, 1, 0.5, 1, 1, 0, 1], 2));
    g.setAttribute('aWing', new THREE.Float32BufferAttribute([1, 1, 1, 1, -1, -1, -1, -1], 1));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]);
    const home = new Float32Array(BUTTERFLIES * 3), seed = new Float32Array(BUTTERFLIES * 2), colour = new Float32Array(BUTTERFLIES * 3);
    for (let i = 0; i < BUTTERFLIES; i++) {
      const f = beds.length ? beds[Math.floor(rand() * beds.length)] : { x: 0, z: 0 };
      home.set([f.x, terrain.heightAt(f.x, f.z), f.z], i * 3);
      seed.set([rand(), rand()], i * 2);
      const c = BUTTERFLY_COLOURS[Math.floor(rand() * BUTTERFLY_COLOURS.length)];
      colour.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('aHome', new THREE.InstancedBufferAttribute(home, 3));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 2));
    g.setAttribute('aColour', new THREE.InstancedBufferAttribute(colour, 3));
    g.instanceCount = BUTTERFLIES;
    return g;
  }, []);
  const material = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: butterflyVertex, fragmentShader: butterflyFragment, side: THREE.DoubleSide, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: envUniforms.uTime, uSway: envUniforms.uSway, uDay: nature.uDay, uLight: nature.uLight },
    }),
    [],
  );
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (mesh.current) mesh.current.visible = nature.uDay.value > 0.01;
  });
  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} name="butterflies" />;
}

const FIREFLIES = 420;
const fireflyVertex = /* glsl */ `
uniform float uTime;
uniform float uNight;
uniform float uPixelRatio;
attribute vec3 aSeed;
varying float vGlow;
void main() {
  float t = uTime * (0.25 + 0.3 * aSeed.x) + aSeed.y * 50.0;
  vec3 p = position + vec3(sin(t * 1.1) * 2.5 + sin(t * 2.7) * 0.6, sin(t * 1.9) * 0.8, cos(t * 0.9) * 2.5 + cos(t * 2.3) * 0.6);
  // a slow glow, then dark for a while
  float blink = pow(max(0.0, sin(uTime * (0.9 + aSeed.z) + aSeed.y * 40.0)), 5.0);
  vGlow = blink * uNight;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp(1400.0 / -mvPosition.z, 1.8, 10.0) * (0.35 + 0.65 * blink) * uPixelRatio * step(0.02, uNight);
}`;
const fireflyFragment = /* glsl */ `
varying float vGlow;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = (smoothstep(1.0, 0.0, d) * 0.6 + smoothstep(0.35, 0.0, d)) * vGlow;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.85, 1.0, 0.45) * a, a);
}`;

/** Fireflies blinking round the trees on a dark night. */
export function Fireflies() {
  const dpr = useThree((s) => s.viewport.dpr);
  const geometry = useMemo(() => {
    const rand = seededRandom(99);
    const trees = campusTrees();
    const pos = new Float32Array(FIREFLIES * 3), seed = new Float32Array(FIREFLIES * 3);
    for (let i = 0; i < FIREFLIES; i++) {
      const tr = trees[Math.floor(rand() * trees.length)];
      const a = rand() * Math.PI * 2, d = 2 + rand() * 6;
      const x = tr.x + Math.cos(a) * d, z = tr.z + Math.sin(a) * d;
      pos.set([x, terrain.heightAt(x, z) + 0.8 + rand() * 2.4, z], i * 3);
      seed.set([rand(), rand(), rand()], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    return g;
  }, []);
  const material = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: fireflyVertex, fragmentShader: fireflyFragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: envUniforms.uTime, uNight: nature.uNight, uPixelRatio: { value: 1 } },
    }),
    [],
  );
  const points = useRef<THREE.Points>(null);
  useFrame(() => {
    material.uniforms.uPixelRatio.value = dpr;
    if (points.current) points.current.visible = nature.uNight.value > 0.02;
  });
  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} name="fireflies" />;
}

/** Keeps the shared light levels of the small things in step with the sky. */
function NatureLight() {
  useFrame(() => {
    const day = 1 - env.night;
    nature.uLight.value = 0.32 + 0.68 * day;
    // butterflies only in good daylight, fireflies only once it is properly dark
    nature.uDay.value = Math.min(1, Math.max(0, (env.sunAltDeg - 2) / 8));
    nature.uNight.value = Math.min(1, Math.max(0, (-env.sunAltDeg - 4) / 6));
  });
  return null;
}

export function Nature() {
  return (
    <group name="nature">
      <NatureLight />
      <Plants />
      <Leaves />
      <Butterflies />
      <Fireflies />
    </group>
  );
}
