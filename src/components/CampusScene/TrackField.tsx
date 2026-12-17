import { useMemo } from 'react';
import * as THREE from 'three';
import { terrain } from '../../data/campus';
import type { XZ } from '../../types/geography';
import { buildRibbons } from '../../utils/ribbon';
import { stripeTexture } from '../Environment/textures';
import { areaGeometry } from './Ground';
import { canvasTexture as textureOf, createCanvas } from '../../platform';

/**
 * The Track and Field Ground (田径场, OSM way/1162750414, tagged soccer;athletics;running): the
 * owner asked for the track (Prompt 14, D35). OSM gives only the outline, so the rest is the
 * standard layout (AI choice M6-12): an 8-lane 400 m track (lanes 1.22 m) just inside the outline,
 * grass inside it, and a 105 × 68 m football pitch along the oval's long axis.
 */
const APRON_M = 2;
const LANES = 8;
const LANE_M = 1.22;
const TRACK_M = LANES * LANE_M;
const PITCH: [number, number] = [105, 68];

function signedArea(p: readonly XZ[]) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, z1] = p[i];
    const [x2, z2] = p[(i + 1) % p.length];
    a += x1 * z2 - x2 * z1;
  }
  return a / 2;
}

/** The outline moved inwards by d metres (mitred, for a convex oval). */
export function insetPolygon(poly: readonly XZ[], d: number): XZ[] {
  const s = signedArea(poly) > 0 ? 1 : -1;
  const n = poly.length;
  const normal = (a: XZ, b: XZ): XZ => {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [(s * -dz) / l, (s * dx) / l];
  };
  return poly.map((p, i) => {
    const n1 = normal(poly[(i - 1 + n) % n], p);
    const n2 = normal(p, poly[(i + 1) % n]);
    let mx = n1[0] + n2[0], mz = n1[1] + n2[1];
    const l = Math.hypot(mx, mz) || 1;
    mx /= l; mz /= l;
    const k = Math.min(2, 1 / Math.max(0.5, mx * n1[0] + mz * n1[1]));
    return [p[0] + mx * d * k, p[1] + mz * d * k];
  });
}

function ringGeometry(outer: XZ[], inner: XZ[], lift: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let along = 0;
  for (let i = 0; i <= outer.length; i++) {
    const o = outer[i % outer.length];
    const q = inner[i % inner.length];
    if (i > 0) along += Math.hypot(o[0] - outer[i - 1][0], o[1] - outer[i - 1][1]);
    pos.push(o[0], terrain.heightAt(o[0], o[1]) + lift, o[1], q[0], terrain.heightAt(q[0], q[1]) + lift, q[1]);
    uv.push(0, along / 10, 1, along / 10);
    if (i > 0) {
      const a = (i - 1) * 2, b = i * 2;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Red-brown running surface with white lane lines (u across the track). */
function laneTexture() {
  const c = createCanvas(256, 8);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c4553f';
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillStyle = '#f4efe6';
  for (let k = 0; k <= LANES; k++) ctx.fillRect(Math.min(254, Math.round((k * 256) / LANES)), 0, 2, 8);
  const t = textureOf(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Centre and long axis of an outline (principal axis of its vertices). */
function axisOf(poly: readonly XZ[]): { c: XZ; u: XZ } {
  const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length;
  const cz = poly.reduce((a, p) => a + p[1], 0) / poly.length;
  let sxx = 0, szz = 0, sxz = 0;
  for (const [x, z] of poly) { sxx += (x - cx) ** 2; szz += (z - cz) ** 2; sxz += (x - cx) * (z - cz); }
  const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  return { c: [cx, cz], u: [Math.cos(ang), Math.sin(ang)] };
}

/** Standard football pitch markings, as polylines. */
function pitchLines(c: XZ, u: XZ): XZ[][] {
  const v: XZ = [-u[1], u[0]];
  const at = (a: number, b: number): XZ => [c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b];
  const rect = (a0: number, a1: number, b0: number, b1: number): XZ[] => [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1), at(a0, b0)];
  const [L, W] = PITCH;
  const circle: XZ[] = Array.from({ length: 33 }, (_, i) => at(9.15 * Math.cos((i / 32) * Math.PI * 2), 9.15 * Math.sin((i / 32) * Math.PI * 2)));
  return [
    rect(-L / 2, L / 2, -W / 2, W / 2),
    [at(0, -W / 2), at(0, W / 2)],
    circle,
    rect(-L / 2, -L / 2 + 16.5, -20.16, 20.16), rect(L / 2 - 16.5, L / 2, -20.16, 20.16),
    rect(-L / 2, -L / 2 + 5.5, -9.16, 9.16), rect(L / 2 - 5.5, L / 2, -9.16, 9.16),
  ];
}

export function TrackField({ polygon }: { polygon: XZ[] }) {
  const { track, infield, lines, mats } = useMemo(() => {
    const outer = insetPolygon(polygon, APRON_M);
    const inner = insetPolygon(polygon, APRON_M + TRACK_M);
    const { c, u } = axisOf(polygon);
    const { positions, uvs, indices } = buildRibbons(pitchLines(c, u).map((points) => ({ points, width: 0.25 })), terrain.heightAt, 0.24, 4);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    lg.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    lg.setIndex(new THREE.BufferAttribute(indices, 1));
    const flat = { side: THREE.DoubleSide, polygonOffset: true, roughness: 0.95, metalness: 0 } as const;
    return {
      track: ringGeometry(outer, inner, 0.22),
      infield: areaGeometry(inner, 0.21, 20),
      lines: lg,
      mats: {
        track: new THREE.MeshStandardMaterial({ ...flat, map: laneTexture(), polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
        grass: new THREE.MeshStandardMaterial({ ...flat, color: '#7cc56b', map: stripeTexture(), polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
        lines: new THREE.MeshStandardMaterial({ ...flat, color: '#f6f3ea', polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
      },
    };
  }, [polygon]);
  return (
    <group name="track-and-field">
      <mesh geometry={infield} material={mats.grass} receiveShadow />
      <mesh geometry={track} material={mats.track} receiveShadow />
      <mesh geometry={lines} material={mats.lines} receiveShadow />
    </group>
  );
}
