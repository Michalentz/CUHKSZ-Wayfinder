import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { terrain } from '../../data/campus';
import { geography } from '../../data/geography';
import cloudMaskUrl from '../../data/geography/cloudMask.png';
import { surroundings } from '../../data/geography/surroundings';
import { smoothstep } from '../../services/skyPalette';
import { frontierR } from '../../services/surroundings';
import { distanceToPolygonEdge, pointInPolygon } from '../../utils/geometry2d';
import { env, envUniforms, windUniforms } from '../Environment/environment';
import { fogOfWarUniforms } from '../Environment/fogOfWar';
import { tileNoise } from '../Environment/textures';
import { loadTexture } from '../../platform';

/** metres between the vertices of the cloud layer */
const RES = 30;
/**
 * Hills stand clear of the cloud: none above HILL_HIGH, full cloud below HILL_LOW (rendered metres
 * above the campus base). An AI choice (SOURCE_AUDIT §7.4, M6-9), with the owner's "covered by clouds" (D33).
 */
export const HILL_LOW = 24;
export const HILL_HIGH = 50;
/** the layer lies this far above the ground and puffs up by up to PUFF where the cloud is thick */
const BASE_LIFT = 3;
const PUFF = 16;

function noiseTexture() {
  const size = 128;
  const field = tileNoise(size, 4, 4, 515);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < field.length; i++) data.fill(Math.round(field[i] * 255), i * 4, i * 4 + 4);
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const vertexShader = /* glsl */ `
uniform sampler2D uMask;
uniform sampler2D uNoise;
uniform float uTime;
uniform vec2 uWindDir;
attribute float aHill;
varying vec2 vUv;
varying float vHill;
varying vec2 vXZ;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vHill = aHill;
  vec3 p = position;
  float cover = texture2D(uMask, uv).r * (1.0 - aHill);
  float n = texture2D(uNoise, p.xz / 520.0 - uTime * uWindDir * 0.0013).r;
  p.y += cover * ${PUFF.toFixed(1)} * (0.35 + n);
  vXZ = p.xz;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fragmentShader = /* glsl */ `
uniform sampler2D uMask;
uniform sampler2D uNoise;
uniform float uTime;
uniform vec2 uWindDir;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec2 uFowCentre;
uniform vec2 uFowRadii;
uniform vec2 uFowRange;
uniform vec3 uFowColour;
varying vec2 vUv;
varying float vHill;
varying vec2 vXZ;
#include <fog_pars_fragment>
void main() {
  float cover = texture2D(uMask, vUv).r * (1.0 - vHill);
  float n = texture2D(uNoise, vXZ / 640.0 - uTime * uWindDir * 0.0014).r;
  float n2 = texture2D(uNoise, vXZ / 170.0 - uTime * vec2(0.0021, 0.0012)).r;
  // ragged, drifting edges where the cloud thins out towards a road or up a hill
  float a = smoothstep(0.3, 0.62, cover + (n - 0.5) * 0.5 + (n2 - 0.5) * 0.22);
  if (a < 0.004) discard;
  // soft billows: brighter tops, slightly grey hollows
  vec3 col = mix(uShade, uLit, smoothstep(0.2, 0.8, n * 0.55 + n2 * 0.45));
  float fowR = length((vXZ - uFowCentre) / uFowRadii);
  col = mix(col, uFowColour, smoothstep(uFowRange.x, uFowRange.y, fowR) * 0.5);
  gl_FragColor = vec4(col, a * 0.97);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const WHITE = new THREE.Color('#ffffff');

/**
 * Low cloud over the land towards the frontier, where the map ends (owner, Prompt 14, D33; since
 * Prompt 18, D43, no longer over the land round the campus, which now shows its water, parks and
 * trees). The roads run through it in clear lanes and the hills stand out of it. The mask comes from
 * tools/build_surroundings.py; the hills are cleared here by height, so they match the drawn ground.
 */
export function CloudSea() {
  const geometry = useMemo(() => {
    const c = surroundings.clouds;
    const g = surroundings.terrain;
    const width = (g.cols - 1) * g.stepX;
    const depth = (g.rows - 1) * g.stepZ;
    const nx = Math.round(width / RES);
    const nz = Math.round(depth / RES);
    const count = (nx + 1) * (nz + 1);
    const pos = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    const hill = new Float32Array(count);
    for (let r = 0; r <= nz; r++) {
      for (let col = 0; col <= nx; col++) {
        const i = r * (nx + 1) + col;
        const x = g.originX + (col / nx) * width;
        const z = g.originZ + (r / nz) * depth;
        const h = terrain.heightAt(x, z);
        pos.set([x, h + BASE_LIFT, z], i * 3);
        uv.set([(x - c.originX) / c.width, (z - c.originZ) / c.depth], i * 2);
        hill[i] = smoothstep(HILL_LOW, HILL_HIGH, h);
      }
    }
    const polys = geography.campusAreas.map((a) => a.polygon);
    const index: number[] = [];
    for (let r = 0; r < nz; r++) {
      for (let col = 0; col < nx; col++) {
        const a = r * (nx + 1) + col, b = a + 1, d = a + nx + 1, e = d + 1;
        if (hill[a] > 0.99 && hill[b] > 0.99 && hill[d] > 0.99 && hill[e] > 0.99) continue;
        const x = g.originX + ((col + 0.5) / nx) * width;
        const z = g.originZ + ((r + 0.5) / nz) * depth;
        const fr = frontierR(surroundings.frontier, [x, z]);
        if (fr > 1.08 || fr < c.clearWithin - 0.03) continue;
        // the campus clearing: no cloud within 30 m of the outlines
        if (polys.some((p) => pointInPolygon(x, z, p) && distanceToPolygonEdge(x, z, p) > RES)) continue;
        index.push(a, d, b, b, d, e);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aHill', new THREE.BufferAttribute(hill, 1));
    geo.setIndex(index);
    return geo;
  }, []);

  const material = useMemo(() => {
    const mask = loadTexture(cloudMaskUrl);
    mask.flipY = false;
    mask.wrapS = mask.wrapT = THREE.ClampToEdgeWrapping;
    mask.colorSpace = THREE.NoColorSpace;
    return new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        ...fogOfWarUniforms,
        uWindDir: windUniforms.uWindDir,
        uMask: { value: mask },
        uNoise: { value: noiseTexture() },
        uTime: { value: 0 },
        uLit: { value: new THREE.Color('#ffffff') },
        uShade: { value: new THREE.Color('#dfe6ef') },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
  }, []);

  useFrame(() => {
    const u = material.uniforms;
    u.uTime.value = envUniforms.uTime.value;
    // white by day, the colour of the haze at dusk and at night
    const day = smoothstep(-4, 12, env.sunAltDeg);
    const lit = u.uLit.value as THREE.Color;
    lit.copy(env.fog).lerp(WHITE, 0.8 * day);
    if (day < 1) lit.multiplyScalar(1 + 0.25 * (1 - day));
    (u.uShade.value as THREE.Color).copy(lit).multiplyScalar(0.84).lerp(env.hemiGround, 0.06);
  });

  return <mesh geometry={geometry} material={material} renderOrder={1} frustumCulled={false} name="cloud-sea" />;
}
