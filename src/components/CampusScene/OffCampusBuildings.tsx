import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { terrain } from '../../data/campus';
import { loadOffCampusBuildings } from '../../data/geography/buildingParts';
import { ringAreaCentroid, ringOf } from '../../services/mappedBuildings';
import type { MappedBuildingRecord } from '../../types/buildings';
import type { XZ } from '../../types/geography';
import { hashString } from '../../utils/geometry2d';
import { withFogOfWar } from '../Environment/fogOfWar';

/** pale, flat-roofed and plain, so the campus stays the subject (owner, Prompt 17) */
const WALL = new THREE.Color('#d8d4cc');
const ROOF = new THREE.Color('#e9e6df');
/** walls darken a little towards the ground, as the campus walls do */
const FOOT_SHADE = 0.84;
/** buildings handled per slice, so building the mesh never stalls a frame for long */
const SLICE = 400;

interface Arrays { pos: number[]; nor: number[]; col: number[]; idx: number[] }

const ccw = (ring: XZ[]) => {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % ring.length];
    a += x0 * z1 - x1 * z0;
  }
  return a > 0;
};

/** One building as a plain prism: a flat roof and a quad per wall. */
function addBuilding(out: Arrays, r: MappedBuildingRecord) {
  let outer = ringOf(r.p);
  if (outer.length < 3) return;
  // the outer ring anticlockwise and the holes clockwise in (x, z), as the triangulation expects
  if (!ccw(outer)) outer = outer.reverse();
  const holes = (r.h ?? []).map(ringOf).filter((h) => h.length >= 3).map((h) => (ccw(h) ? h.reverse() : h));
  const { centroid } = ringAreaCentroid(outer);
  const groundY = terrain.heightAt(centroid[0], centroid[1]);
  const topY = groundY + (r.t ?? 6);
  const bottomY = r.b ? groundY + r.b : Math.min(groundY, ...outer.map(([x, z]) => terrain.heightAt(x, z))) - 2;
  const k = 0.95 + (hashString(r.id) % 1000) / 1000 * 0.08;

  // roof (triangles anticlockwise in (x, z) face down, so they are wound the other way)
  const faces = THREE.ShapeUtils.triangulateShape(
    outer.map(([x, z]) => new THREE.Vector2(x, z)),
    holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z))),
  );
  const first = out.pos.length / 3;
  for (const [x, z] of [...outer, ...holes.flat()]) {
    out.pos.push(x, topY, z);
    out.nor.push(0, 1, 0);
    out.col.push(ROOF.r * k, ROOF.g * k, ROOF.b * k);
  }
  for (const [a, b, c] of faces) out.idx.push(first + a, first + c, first + b);

  // walls: outward normal (dz, -dx) for an anticlockwise outer ring and clockwise holes
  for (const ring of [outer, ...holes]) {
    for (let i = 0; i < ring.length; i++) {
      const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % ring.length];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.05) continue;
      const nx = (z1 - z0) / len, nz = -(x1 - x0) / len;
      const v = out.pos.length / 3;
      out.pos.push(x0, bottomY, z0, x1, bottomY, z1, x1, topY, z1, x0, topY, z0);
      for (let j = 0; j < 4; j++) out.nor.push(nx, 0, nz);
      const lo = k * FOOT_SHADE;
      out.col.push(WALL.r * lo, WALL.g * lo, WALL.b * lo, WALL.r * lo, WALL.g * lo, WALL.b * lo);
      out.col.push(WALL.r * k, WALL.g * k, WALL.b * k, WALL.r * k, WALL.g * k, WALL.b * k);
      out.idx.push(v, v + 2, v + 1, v, v + 3, v + 2);
    }
  }
}

/** Build the merged geometry a slice at a time, yielding between slices. */
function buildGeometry(records: MappedBuildingRecord[], cancelled: () => boolean): Promise<THREE.BufferGeometry | null> {
  const out: Arrays = { pos: [], nor: [], col: [], idx: [] };
  return new Promise((resolve) => {
    let i = 0;
    const step = () => {
      if (cancelled()) return resolve(null);
      const end = Math.min(records.length, i + SLICE);
      for (; i < end; i++) addBuilding(out, records[i]);
      if (i < records.length) {
        setTimeout(step, 0);
        return;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3));
      g.setIndex(out.idx);
      g.computeBoundingSphere();
      resolve(g);
    };
    step();
  });
}

/**
 * The buildings round the campus (owner, Prompt 17; D40): OpenStreetMap footprints, and EABD
 * footprints where OSM has none, at their mapped or estimated heights. Scenery: muted blocks that
 * fade into the haze at the frontier, never selectable, searchable or routable (no pointer
 * handlers). Loaded after the first frame, as a separate file.
 */
export function OffCampusBuildings() {
  const [geometry, setGeometry] = useState<THREE.BufferGeometry | null>(null);
  const material = useMemo(() => withFogOfWar(new THREE.MeshLambertMaterial({ vertexColors: true })), []);
  useEffect(() => {
    let stop = false;
    let made: THREE.BufferGeometry | null = null;
    loadOffCampusBuildings()
      .then((data) => buildGeometry(data.buildings, () => stop))
      .then((g) => {
        made = g;
        if (g && !stop) setGeometry(g);
        else g?.dispose();
      })
      .catch(() => { /* scenery only: without it the campus still works */ });
    return () => {
      stop = true;
      made?.dispose();
    };
  }, []);
  useEffect(() => () => material.dispose(), [material]);
  return geometry ? <mesh name="off-campus-buildings" geometry={geometry} material={material} /> : null;
}
