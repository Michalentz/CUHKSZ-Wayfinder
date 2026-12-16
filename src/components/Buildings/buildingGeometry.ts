import * as THREE from 'three';
import type { BuildingBlock, CampusBuilding } from '../../types/buildings';
import type { XZ } from '../../types/geography';
import type { TerrainSampler } from '../../services/terrain';

const BEVEL = 0.55;

export interface BuildingMesh {
  geometry: THREE.BufferGeometry;
  /** ground height at the centroid */
  groundY: number;
  topY: number;
}

/** Something drawn as rounded blocks: a campus building, or a mapped structure on the campus. */
export interface BlockOwner {
  blocks: BuildingBlock[];
  centroid: XZ;
  /** seeds the slight per-building tint */
  tintId: string;
}

/**
 * Extrude one block into a rounded-edge prism. Shape space is (x, -z) so that after
 * rotateX(-PI/2) the footprint lies in world x/z and the extrusion points up (+y). A block on the
 * ground is sunk to the lowest terrain point under it so slopes show no gap; a raised block (a
 * corridor between buildings, the upper part of a tower) starts at its base.
 */
function blockGeometry(k: BuildingBlock, groundY: number, tint: [number, number, number], terrain: TerrainSampler) {
  const toV = ([x, z]: XZ) => new THREE.Vector2(x, -z);
  const shape = new THREE.Shape(k.footprint.map(toV));
  for (const hole of k.holes) shape.holes.push(new THREE.Path(hole.map(toV)));
  const bottomY = k.baseM > 0
    ? groundY + k.baseM
    : Math.min(groundY, ...k.footprint.map(([x, z]) => terrain.heightAt(x, z))) - 1.5;
  const topY = groundY + k.topM;
  const depth = Math.max(1, topY - bottomY - 2 * BEVEL);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, curveSegments: 1, steps: 1,
    bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelOffset: -BEVEL, bevelSegments: 2,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bottomY + BEVEL, 0);
  // per-vertex height above the ground (walls darken towards it) and a slight per-building tint
  const pos = geometry.getAttribute('position');
  const ground = new Float32Array(pos.count);
  const colour = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    ground[i] = pos.getY(i) - terrain.heightAt(pos.getX(i), pos.getZ(i));
    colour.set(tint, i * 3);
  }
  geometry.setAttribute('aGround', new THREE.BufferAttribute(ground, 1));
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  return geometry;
}

/**
 * Merge non-indexed geometries with the same attributes, keeping two groups: material 0 (roofs,
 * the extrusion's caps) and material 1 (walls, its sides), as a single extrusion has them.
 */
export function mergeRoofsAndWalls(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 1) return geos[0];
  const names = Object.keys(geos[0].attributes);
  const total = geos.reduce((n, g) => n + g.groups.reduce((m, grp) => m + grp.count, 0), 0);
  const arrays = names.map((n) => new Float32Array(total * geos[0].getAttribute(n).itemSize));
  const out = new THREE.BufferGeometry();
  let v = 0;
  for (const material of [0, 1]) {
    const start = v;
    for (const g of geos) {
      for (const grp of g.groups) {
        if (grp.materialIndex !== material) continue;
        names.forEach((n, i) => {
          const a = g.getAttribute(n);
          arrays[i].set((a.array as Float32Array).subarray(grp.start * a.itemSize, (grp.start + grp.count) * a.itemSize), v * a.itemSize);
        });
        v += grp.count;
      }
    }
    out.addGroup(start, v - start, material);
  }
  names.forEach((n, i) => out.setAttribute(n, new THREE.BufferAttribute(arrays[i], geos[0].getAttribute(n).itemSize)));
  geos.forEach((g) => g.dispose());
  return out;
}

/** The rounded blocks of one or more owners, merged into one geometry (roof and wall groups). */
export function createBlocksGeometry(owners: BlockOwner[], terrain: TerrainSampler): THREE.BufferGeometry {
  const geos = owners.flatMap((o) => {
    const groundY = terrain.heightAt(o.centroid[0], o.centroid[1]);
    const tint = tintOf(o.tintId);
    return o.blocks.map((k) => blockGeometry(k, groundY, tint, terrain));
  });
  const geometry = mergeRoofsAndWalls(geos);
  geometry.computeBoundingSphere();
  return geometry;
}

/** A campus building's blocks: its footprint, or its OSM building parts (D41). */
export function createBuildingGeometry(b: CampusBuilding, terrain: TerrainSampler): BuildingMesh {
  const groundY = terrain.heightAt(b.centroid[0], b.centroid[1]);
  const geometry = createBlocksGeometry([{ blocks: b.blocks, centroid: b.centroid, tintId: b.osmId }], terrain);
  return { geometry, groundY, topY: groundY + b.heightM };
}

/** A small, stable variation of brightness and warmth, so neighbouring buildings differ. */
export function tintOf(id: string): [number, number, number] {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const a = ((h >>> 0) % 1000) / 1000;
  const w = (((h >>> 10) >>> 0) % 1000) / 1000;
  const k = 0.95 + a * 0.08;
  const warm = (w - 0.5) * 0.05;
  return [k * (1 + warm), k, k * (1 - warm)];
}
