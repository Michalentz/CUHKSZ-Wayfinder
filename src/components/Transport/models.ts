import * as THREE from 'three';

/**
 * Low-poly models of the campus shuttle and its stop shelter, after the owner's photos (Prompt
 * 07): a white electric bus with a purple skirt, rear and roof line; a white flat-roofed shelter
 * on white columns over red brick paving, with wooden benches, steel bollards with yellow bands
 * and a purple and yellow information pillar. No university crest or lettering is reproduced.
 *
 * Each model is one geometry with vertex colours, so a whole fleet or every shelter can be
 * drawn as a single instanced mesh.
 */

interface Part {
  geometry: THREE.BufferGeometry;
  color: string;
  at?: [number, number, number];
  rotation?: [number, number, number];
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const euler = new THREE.Euler();
const ONE = new THREE.Vector3(1, 1, 1);
const col = new THREE.Color();

/** One geometry from several coloured parts (vertex colours, converted to the working colour space). */
export function mergeParts(parts: Part[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const rgb: number[] = [];
  for (const p of parts) {
    const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
    m4.compose(new THREE.Vector3(...(p.at ?? [0, 0, 0])), q.setFromEuler(euler.set(...(p.rotation ?? [0, 0, 0]))), ONE);
    g.applyMatrix4(m4);
    col.set(p.color);
    const P = g.getAttribute('position');
    const N = g.getAttribute('normal');
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nor.push(N.getX(i), N.getY(i), N.getZ(i));
      rgb.push(col.r, col.g, col.b);
    }
    g.dispose();
    p.geometry.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (r: number, h: number, seg = 10) => new THREE.CylinderGeometry(r, r, h, seg);

const BUS = {
  white: '#f3f4f6', purple: '#8a2f9a', glass: '#27313d', roof: '#e3e7eb', tyre: '#22262b', hub: '#c9cfd6',
  light: '#fff2bf', tail: '#d23a2e', door: '#33404d',
};

/** Bus length (m), for spacing and labels. */
export const BUS_LENGTH = 10.5;
export const BUS_HEIGHT = 3.3;

/**
 * The shuttle, 10.5 × 2.5 m. Local frame: +x forward, +z to the right (the door side, as
 * traffic drives on the right), +y up, origin on the road under the middle of the bus.
 */
export function busGeometry(): THREE.BufferGeometry {
  const L = BUS_LENGTH;
  const parts: Part[] = [
    // body: white sides, purple skirt rising towards a purple rear, dark window band, purple roof line
    { geometry: box(L, 1.0, 2.5), color: BUS.white, at: [0, 0.85, 0] },
    { geometry: box(L + 0.02, 0.42, 2.52), color: BUS.purple, at: [0, 0.56, 0] },
    { geometry: box(2.6, 0.3, 2.52), color: BUS.purple, at: [-3.45, 0.92, 0] },
    { geometry: box(1.3, 0.3, 2.52), color: BUS.purple, at: [-4.1, 1.2, 0] },
    { geometry: box(L + 0.01, 1.25, 2.51), color: BUS.glass, at: [0, 1.975, 0] },
    { geometry: box(L + 0.02, 0.1, 2.53), color: BUS.purple, at: [0, 2.65, 0] },
    { geometry: box(L, 0.25, 2.5), color: BUS.white, at: [0, 2.825, 0] },
    { geometry: box(0.5, 2.6, 2.54), color: BUS.purple, at: [-L / 2 + 0.24, 1.65, 0] },
    { geometry: box(0.04, 0.85, 1.9), color: BUS.glass, at: [-L / 2 - 0.02, 2.0, 0] },
    // roof battery pods
    { geometry: box(5.8, 0.34, 2.05), color: BUS.roof, at: [-1.2, 3.12, 0] },
    { geometry: box(1.4, 0.18, 2.2), color: BUS.roof, at: [3.6, 3.04, 0] },
    // doors (right side), lights
    { geometry: box(1.05, 2.0, 0.04), color: BUS.door, at: [4.05, 1.4, 1.27] },
    { geometry: box(1.05, 2.0, 0.04), color: BUS.door, at: [0.2, 1.4, 1.27] },
    { geometry: box(0.05, 0.16, 0.45), color: BUS.light, at: [L / 2 + 0.02, 0.72, -0.8] },
    { geometry: box(0.05, 0.16, 0.45), color: BUS.light, at: [L / 2 + 0.02, 0.72, 0.8] },
    { geometry: box(0.05, 0.5, 0.18), color: BUS.tail, at: [-L / 2 - 0.02, 1.0, -1.05] },
    { geometry: box(0.05, 0.5, 0.18), color: BUS.tail, at: [-L / 2 - 0.02, 1.0, 1.05] },
  ];
  for (const x of [3.0, -2.4]) {
    for (const z of [-1.1, 1.1]) {
      parts.push({ geometry: cyl(0.5, 0.32, 16), color: BUS.tyre, at: [x, 0.5, z], rotation: [Math.PI / 2, 0, 0] });
      parts.push({ geometry: cyl(0.27, 0.04, 12), color: BUS.hub, at: [x, 0.5, z > 0 ? 1.27 : -1.27], rotation: [Math.PI / 2, 0, 0] });
    }
  }
  return mergeParts(parts);
}

/**
 * Head and tail lamps, lit at night: drawn just outside the body (same frame as busGeometry) with
 * an unlit material, so they glow.
 */
export function busLightsGeometry(): THREE.BufferGeometry {
  const L = BUS_LENGTH;
  return mergeParts([
    { geometry: box(0.05, 0.2, 0.5), color: '#fffbe8', at: [L / 2 + 0.06, 0.72, -0.8] },
    { geometry: box(0.05, 0.2, 0.5), color: '#fffbe8', at: [L / 2 + 0.06, 0.72, 0.8] },
    { geometry: box(0.05, 0.55, 0.2), color: '#ff3a2a', at: [-L / 2 - 0.06, 1.0, -1.05] },
    { geometry: box(0.05, 0.55, 0.2), color: '#ff3a2a', at: [-L / 2 - 0.06, 1.0, 1.05] },
  ]);
}

const SHELTER = {
  roof: '#f4f5f2', column: '#f1f2ee', brick: '#b0584b', kerb: '#9aa0a6', wood: '#a8743f', frame: '#d8d3c6',
  steel: '#c3c8ce', yellow: '#f0cf1f', purple: '#7d2f8f', screen: '#dde6ea',
};

/** Shelter length along the road (m). */
export const SHELTER_LENGTH = 12;

/**
 * The stop shelter, 12 × 3.4 m. Local frame: +x along the direction of travel, +z away from the
 * road, origin at the kerb in the middle of the shelter.
 */
export function shelterGeometry(): THREE.BufferGeometry {
  const roof = new THREE.Shape();
  const [w, d, r] = [11, 2.9, 0.9];
  roof.moveTo(-w / 2 + r, -d / 2);
  roof.lineTo(w / 2 - r, -d / 2);
  roof.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  roof.lineTo(w / 2, d / 2 - r);
  roof.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
  roof.lineTo(-w / 2 + r, d / 2);
  roof.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
  roof.lineTo(-w / 2, -d / 2 + r);
  roof.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);

  const parts: Part[] = [
    { geometry: box(SHELTER_LENGTH, 0.18, 3.4), color: SHELTER.brick, at: [0, 0.09, 1.7] },
    { geometry: box(SHELTER_LENGTH, 0.2, 0.15), color: SHELTER.kerb, at: [0, 0.1, 0.075] },
    {
      geometry: new THREE.ExtrudeGeometry(roof, { depth: 0.16, bevelEnabled: false, curveSegments: 4 }),
      color: SHELTER.roof, at: [0, 2.95, 1.6], rotation: [-Math.PI / 2, 0, 0],
    },
  ];
  for (const x of [-4.6, -1.55, 1.55, 4.6]) parts.push({ geometry: cyl(0.09, 2.8, 8), color: SHELTER.column, at: [x, 1.58, 0.7] });
  for (const x of [-3.1, 0, 3.1]) parts.push({ geometry: cyl(0.09, 2.8, 8), color: SHELTER.column, at: [x, 1.58, 2.6] });
  for (const x of [-1.6, 1.6]) {
    parts.push({ geometry: box(1.8, 0.08, 0.45), color: SHELTER.wood, at: [x, 0.62, 2.25] });
    parts.push({ geometry: box(1.8, 0.36, 0.06), color: SHELTER.wood, at: [x, 0.92, 2.5] });
    for (const dx of [-0.75, 0.75]) parts.push({ geometry: box(0.07, 0.44, 0.42), color: SHELTER.frame, at: [x + dx, 0.4, 2.27] });
  }
  for (const x of [-5.3, -3.1, -0.8, 0.8, 3.1, 5.3]) {
    parts.push({ geometry: cyl(0.07, 0.9, 8), color: SHELTER.steel, at: [x, 0.63, 0.35] });
    parts.push({ geometry: cyl(0.075, 0.12, 8), color: SHELTER.yellow, at: [x, 0.93, 0.35] });
  }
  // information pillar at the near end
  parts.push({ geometry: box(0.62, 0.65, 0.32), color: SHELTER.yellow, at: [-5.6, 0.505, 1.2] });
  parts.push({ geometry: box(0.62, 1.55, 0.32), color: SHELTER.purple, at: [-5.6, 1.605, 1.2] });
  parts.push({ geometry: box(0.46, 0.8, 0.02), color: SHELTER.screen, at: [-5.6, 1.75, 1.03] });
  return mergeParts(parts);
}
