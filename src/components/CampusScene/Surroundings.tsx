import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { terrain } from '../../data/campus';
import { surroundings } from '../../data/geography/surroundings';
import { appNow } from '../../services/appClock';
import { smoothstep } from '../../services/skyPalette';
import { deckHeights, TRAFFIC_STEP_M } from '../../services/traffic';
import { layoutPortals, portalPoint, WALL_THICK_M } from '../../services/tunnelPortals';
import { useAppStore } from '../../state/useAppStore';
import type { XZ } from '../../types/geography';
import { densify, seededRandom } from '../../utils/geometry2d';
import { buildRibbons } from '../../utils/ribbon';
import { env, envUniforms } from '../Environment/environment';
import { withFogOfWar } from '../Environment/fogOfWar';
import { grassTexture, waterNormalTexture } from '../Environment/textures';
import { CloudSea } from './CloudSea';
import { areaGeometry, ribbonGeometry, worldUv } from './Ground';
import { offCampusColour } from './groundColour';
import { OUTER_RES } from './outerGround';
import { insideInner, overCampusRoad, SCENERY_ROAD_LIFT, sceneryLift } from './sceneryLift';

/** metres between vertices of the surroundings ground */
const RES = OUTER_RES;
const GRASS_TILE_M = 24;
/** The surroundings ground runs this far under the campus grid, a little lower, so no gap shows. */
const OVERLAP_M = 60;
const SINK_M = 2;
const MAJOR = /^(motorway|trunk|primary|secondary)/;
/** bridge sides hang this far under the deck; piers stand where the deck is this high or more */
const DECK_DEPTH_M = 1.4;
const PIER_MIN_M = 3;
const PIER_EVERY_M = 32;

/** the rendered ground under the scenery: the terrain plus the extra lift away from the campus grid */
const sceneryHeight = (x: number, z: number) => terrain.heightAt(x, z) + sceneryLift(x, z);

function useOuterGround() {
  return useMemo(() => {
    const g = surroundings.terrain;
    const width = (g.cols - 1) * g.stepX;
    const depth = (g.rows - 1) * g.stepZ;
    const nx = Math.round(width / RES);
    const nz = Math.round(depth / RES);
    const count = (nx + 1) * (nz + 1);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const rgb: [number, number, number] = [0, 0, 0];
    const rand = seededRandom(11);
    for (let r = 0; r <= nz; r++) {
      for (let c = 0; c <= nx; c++) {
        const i = r * (nx + 1) + c;
        const x = g.originX + (c / nx) * width;
        const z = g.originZ + (r / nz) * depth;
        const h = terrain.heightAt(x, z);
        pos.set([x, h - SINK_M * smoothstep(-RES, 5, insideInner(x, z)), z], i * 3);
        offCampusColour(x, z, h, rgb);
        const n = 0.97 + rand() * 0.06;
        col.set([rgb[0] * n, rgb[1] * n, rgb[2] * n], i * 3);
      }
    }
    // leave out the cells the campus ground covers (keeping an overlap under its edge)
    const index: number[] = [];
    for (let r = 0; r < nz; r++) {
      for (let c = 0; c < nx; c++) {
        const x = g.originX + ((c + 0.5) / nx) * width;
        const z = g.originZ + ((r + 0.5) / nz) * depth;
        if (insideInner(x, z) > OVERLAP_M) continue;
        const a = r * (nx + 1) + c, b = a + 1, d = a + nx + 1, e = d + 1;
        index.push(a, d, b, b, d, e);
      }
    }
    const geo = new THREE.BufferGeometry();
    const p = new THREE.BufferAttribute(pos, 3);
    geo.setAttribute('position', p);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', worldUv(p, GRASS_TILE_M));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  }, []);
}

function draped(lines: { points: XZ[]; width: number }[], lift: number) {
  const { positions, uvs, indices } = buildRibbons(lines, sceneryHeight, lift, TRAFFIC_STEP_M);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Bridges: a deck on a straight line between the ends (services/traffic.ts deckHeights, which the
 * cars use too), with sides and, where it stands high, piers.
 */
function bridgeGeometry(bridges: { points: XZ[]; width: number }[]) {
  const deck: number[] = [], deckIdx: number[] = [];
  const parts: THREE.BufferGeometry[] = [];
  const side: number[] = [], sideIdx: number[] = [];
  for (const b of bridges) {
    const pts = densify(b.points, TRAFFIC_STEP_M);
    if (pts.length < 2) continue;
    const hs = deckHeights(pts, sceneryHeight, overCampusRoad).map((h) => h + SCENERY_ROAD_LIFT);
    const half = b.width / 2;
    const base = deck.length / 3;
    const sbase = side.length / 3;
    let along = 0;
    pts.forEach(([x, z], i) => {
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      const tl = Math.hypot(next[0] - prev[0], next[1] - prev[1]) || 1;
      const nx = (-(next[1] - prev[1]) / tl) * half, nz = ((next[0] - prev[0]) / tl) * half;
      const y = hs[i];
      deck.push(x + nx, y, z + nz, x - nx, y, z - nz);
      side.push(x + nx, y, z + nz, x + nx, y - DECK_DEPTH_M, z + nz, x - nx, y, z - nz, x - nx, y - DECK_DEPTH_M, z - nz);
      if (i > 0) {
        const a = base + (i - 1) * 2, c = base + i * 2;
        deckIdx.push(a, a + 1, c, a + 1, c + 1, c);
        const sa = sbase + (i - 1) * 4, sc = sbase + i * 4;
        sideIdx.push(sa, sa + 1, sc, sa + 1, sc + 1, sc, sa + 2, sc + 2, sa + 3, sa + 3, sc + 2, sc + 3);
        along += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      }
      const ground = terrain.heightAt(x, z);
      const tall = y - DECK_DEPTH_M - ground;
      if (i > 0 && i < pts.length - 1 && tall > PIER_MIN_M && Math.floor(along / PIER_EVERY_M) !== Math.floor((along - TRAFFIC_STEP_M) / PIER_EVERY_M)) {
        const pier = new THREE.BoxGeometry(1.8, tall + 1, Math.max(2, b.width * 0.55));
        pier.rotateY(Math.atan2(-(next[1] - prev[1]), next[0] - prev[0]));
        pier.translate(x, ground - 1 + (tall + 1) / 2, z);
        parts.push(pier.toNonIndexed());
      }
    });
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(deck, 3));
  top.setIndex(deckIdx);
  top.computeVertexNormals();
  const sides = new THREE.BufferGeometry();
  sides.setAttribute('position', new THREE.Float32BufferAttribute(side, 3));
  sides.setIndex(sideIdx);
  const sidesFlat = sides.toNonIndexed();
  for (const p of parts) p.deleteAttribute('uv');
  const concrete = mergeGeometries([sidesFlat, ...parts.map((p) => { p.deleteAttribute('normal'); return p; })]) ?? sidesFlat;
  concrete.computeVertexNormals();
  return { top, concrete };
}

/**
 * A concrete headwall with a dark arched mouth at each end of a tunnel, facing out of the hill.
 * Twin bores side by side share one headwall, and a bore that ends short of it gets a hood out to
 * its own mouth, so no two portals cut through each other (layout: services/tunnelPortals.ts).
 */
function portalGeometry(tunnels: { points: XZ[]; width: number }[]) {
  const parts: THREE.BufferGeometry[] = [];
  const tint = (g: THREE.BufferGeometry, rgb: [number, number, number]) => {
    const flat = g.toNonIndexed();
    flat.deleteAttribute('uv');
    const c = new Float32Array(flat.attributes.position.count * 3);
    for (let i = 0; i < c.length; i += 3) c.set(rgb, i);
    flat.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return flat;
  };
  const CONCRETE: [number, number, number] = [0.8, 0.78, 0.74];
  const DARK: [number, number, number] = [0.09, 0.1, 0.12];
  const rise = 4.5;
  /** a box in the portal's frame: x along (into the hill), y up, z across */
  const box = (a0: number, a1: number, y0: number, y1: number, c0: number, c1: number) =>
    new THREE.BoxGeometry(a1 - a0, y1 - y0, c1 - c0).translate((a0 + a1) / 2, (y0 + y1) / 2, (c0 + c1) / 2);
  for (const w of layoutPortals(tunnels)) {
    const local: THREE.BufferGeometry[] = [];
    // each mouth stands on the road going in; the headwall on the lowest ground along it, up to
    // 3 m above the highest arch
    const base = w.mouths.map((m) => sceneryHeight(m.at[0], m.at[1]) - 0.4);
    const ends = [w.from, w.to].map((c) => sceneryHeight(...portalPoint(w, w.along, c)) - 0.4);
    const wallBottom = Math.min(...base, ...ends);
    const wallTop = Math.max(...w.mouths.map((m, i) => base[i] + rise + m.half)) + 3;
    local.push(tint(box(w.along, w.along + WALL_THICK_M, wallBottom, wallTop, w.from, w.to), CONCRETE));
    w.mouths.forEach((m, i) => {
      const y = base[i];
      if (m.hood) {
        local.push(tint(box(m.along, w.along + WALL_THICK_M / 2, y, y + rise + m.half + 0.8, m.across - m.half - m.hood.left, m.across + m.half + m.hood.right), CONCRETE));
      }
      local.push(tint(box(m.along - 0.25, m.along + 0.05, y, y + rise, m.across - m.half, m.across + m.half), DARK));
      const arch = new THREE.CylinderGeometry(m.half, m.half, 0.3, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(m.along - 0.1, y + rise, m.across);
      local.push(tint(arch, DARK));
    });
    const g = mergeGeometries(local)!;
    // the frame's x is `dir` and its z is (-dir.z, dir.x), as in services/tunnelPortals.ts
    g.rotateY(Math.atan2(-w.dir[1], w.dir[0]));
    g.translate(w.origin[0], 0, w.origin[1]);
    parts.push(g);
  }
  const g = parts.length ? mergeGeometries(parts)! : new THREE.BufferGeometry();
  g.computeVertexNormals();
  return g;
}

/**
 * Scenery round the campus (D28): the hills from SRTM, the roads, rivers and lakes from OSM, all
 * fading into cloud at the frontier. Never selectable. Prompt 14 (D33): bridges, tunnel portals,
 * greenways and the hill trail. Prompt 18 (D43): the ponds only ESA WorldCover maps; the cloud now
 * lies only towards the frontier. The buildings and trees round the campus are drawn on their own.
 */
export function Surroundings() {
  const ground = useOuterGround();
  const geo = useMemo(() => {
    const drawn = surroundings.roads.filter((r) => !r.bridge);
    const bridges = surroundings.roads.filter((r) => r.bridge);
    const major = (r: { highway: string }) => MAJOR.test(r.highway);
    const majorBridges = bridgeGeometry(bridges.filter(major));
    const minorBridges = bridgeGeometry(bridges.filter((r) => !major(r)));
    return {
      major: draped(drawn.filter(major), SCENERY_ROAD_LIFT + 0.02),
      minor: draped(drawn.filter((r) => !major(r)), SCENERY_ROAD_LIFT),
      majorDeck: majorBridges.top,
      minorDeck: minorBridges.top,
      concrete: mergeGeometries([majorBridges.concrete, minorBridges.concrete]) ?? majorBridges.concrete,
      portals: portalGeometry(surroundings.tunnels),
      greenways: draped(surroundings.trails.filter((t) => t.kind === 'greenway'), SCENERY_ROAD_LIFT + 0.03),
      trails: draped(surroundings.trails.filter((t) => t.kind === 'trail'), SCENERY_ROAD_LIFT + 0.05),
      rivers: ribbonGeometry(surroundings.rivers, 0.45, 10),
      lakes: [...surroundings.water.map((w) => ({ key: w.osmId, polygon: w.polygon })), ...surroundings.ponds.map((p) => ({ key: p.id, polygon: p.polygon }))]
        .map((w) => ({ key: w.key, geo: areaGeometry(w.polygon, 0.55, 30) })),
    };
  }, []);

  const mats = useMemo(() => {
    const flat = { side: THREE.DoubleSide, polygonOffset: true } as const;
    const water = waterNormalTexture().clone();
    water.repeat.set(1 / 30, 1 / 30);
    water.needsUpdate = true;
    return {
      ground: withFogOfWar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, map: grassTexture() })),
      // plain, light roads: the campus roads, with their markings, stay the ones that stand out
      major: withFogOfWar(new THREE.MeshStandardMaterial({ ...flat, color: '#b4b8c1', roughness: 0.95, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })),
      minor: withFogOfWar(new THREE.MeshStandardMaterial({ ...flat, color: '#c3c6cd', roughness: 0.95, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
      deckMajor: withFogOfWar(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: '#b4b8c1', roughness: 0.95 })),
      deckMinor: withFogOfWar(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: '#c3c6cd', roughness: 0.95 })),
      concrete: withFogOfWar(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: '#d6d2ca', roughness: 0.9 })),
      portal: withFogOfWar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })),
      // Shenzhen's greenways are mostly red-surfaced; the trail is an earth path
      greenway: withFogOfWar(new THREE.MeshStandardMaterial({ ...flat, color: '#c98b70', roughness: 0.95, polygonOffsetFactor: -2, polygonOffsetUnits: -3 })),
      trail: withFogOfWar(new THREE.MeshStandardMaterial({ ...flat, color: '#dccb9f', roughness: 1, polygonOffsetFactor: -2, polygonOffsetUnits: -3 })),
      water: withFogOfWar(new THREE.MeshStandardMaterial({
        ...flat, color: '#6db7de', roughness: 0.15, metalness: 0.05, normalMap: water, normalScale: new THREE.Vector2(0.4, 0.4),
        emissive: new THREE.Color('#000000'), polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      })),
    };
  }, []);

  useFrame(() => {
    const n = mats.water.normalMap;
    if (n) n.offset.set(envUniforms.uTime.value * 0.012, envUniforms.uTime.value * 0.007);
    mats.water.emissive.copy(env.zenith).multiplyScalar(0.18 + 0.2 * env.night);
  });

  return (
    <group name="surroundings">
      <mesh geometry={ground} material={mats.ground} renderOrder={-2} />
      {geo.lakes.map((l) => <mesh key={l.key} geometry={l.geo} material={mats.water} />)}
      <mesh geometry={geo.rivers} material={mats.water} />
      <mesh geometry={geo.trails} material={mats.trail} />
      <mesh geometry={geo.greenways} material={mats.greenway} />
      <mesh geometry={geo.minor} material={mats.minor} />
      <mesh geometry={geo.major} material={mats.major} />
      <mesh geometry={geo.minorDeck} material={mats.deckMinor} />
      <mesh geometry={geo.majorDeck} material={mats.deckMajor} />
      <mesh geometry={geo.concrete} material={mats.concrete} />
      <mesh geometry={geo.portals} material={mats.portal} />
      <CloudSea />
      <FrontierClouds />
    </group>
  );
}

interface Puff { angle: number; r: number; lift: number; size: number; flat: number }

const PUFFS = 300;
/** one lap of the frontier in about four hours: a slow drift */
const LAP_S = 4 * 3600;

function makePuffs(): Puff[] {
  const rand = seededRandom(20261213);
  return Array.from({ length: PUFFS }, (_, i) => {
    const band = i % 3;
    return {
      angle: (i / PUFFS) * Math.PI * 2 + (rand() - 0.5) * 0.05,
      // three bands: the inner edge of the cloud, its body, and beyond
      r: [0.86, 0.94, 1.02][band] + (rand() - 0.5) * 0.06,
      lift: 15 + rand() * 60 + band * 25,
      size: 90 + rand() * 90 + band * 30,
      flat: 0.38 + rand() * 0.2,
    };
  });
}

/**
 * A bank of low cloud along the frontier: where the mapped scenery ends, the roads run into
 * cloud, like the unexplored edge of a game map.
 */
function FrontierClouds() {
  const puffs = useMemo(makePuffs, []);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const clock = useRef(appNow() / 1000);
  const geometry = useMemo(() => new THREE.IcosahedronGeometry(1, 2), []);
  const material = useMemo(() => new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), []);
  const o = useMemo(() => new THREE.Object3D(), []);
  const f = surroundings.frontier;

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    const glow = smoothstep(-6, 0, env.sunAltDeg) * (1 - smoothstep(8, 20, env.sunAltDeg));
    material.emissive.copy(env.fog).multiplyScalar(0.35 + 0.25 * glow);
    if (!useAppStore.getState().reducedMotion) clock.current += Math.min(dt, 0.1);
    const turn = ((clock.current % LAP_S) / LAP_S) * Math.PI * 2;
    puffs.forEach((p, i) => {
      const a = p.angle + turn;
      const x = f.centre[0] + Math.cos(a) * f.radii[0] * p.r;
      const z = f.centre[1] + Math.sin(a) * f.radii[1] * p.r;
      o.position.set(x, terrain.heightAt(x, z) + p.lift, z);
      o.scale.set(p.size, p.size * p.flat, p.size);
      o.rotation.set(0, a, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[geometry, material, PUFFS]} frustumCulled={false} name="frontier-clouds" />;
}
