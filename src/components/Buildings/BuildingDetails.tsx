import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { campusBuildings, campusStructures, terrain } from '../../data/campus';
import { ringAreaCentroid } from '../../services/mappedBuildings';
import { placeRoofUnits } from '../../services/scenery';
import type { BuildingBlock, BuildingCategory } from '../../types/buildings';
import { buildParapet, buildSkirts } from '../../utils/outline';
import { tintOf } from './buildingGeometry';
import { CATEGORY_STYLE } from './buildingMaterials';

/** Every drawn block on the campus: of the buildings, and of the mapped structures (D41). */
const ROOFS: { id: string; tintId: string; category: BuildingCategory; block: BuildingBlock; topY: number }[] = [
  ...campusBuildings.map((b) => ({ ...b, tintId: b.osmId })),
  ...campusStructures.map((s) => ({ ...s, tintId: s.id, category: 'other' as const })),
].flatMap((b) => {
  const groundY = terrain.heightAt(b.centroid[0], b.centroid[1]);
  return b.blocks.map((block, i) => ({
    id: b.blocks.length > 1 ? `${b.id}#${i}` : b.id, tintId: b.tintId, category: b.category, block, topY: groundY + block.topM,
  }));
});
/** flat roofs that get a parapet and plant (not the thin decks of corridors and open roofs) */
const FLAT_ROOFS = ROOFS.filter((r) => !r.block.kind);

/** Low walls round every flat roof (one merged mesh, coloured like each building's walls). */
function useParapets() {
  return useMemo(() => {
    const out = { pos: [] as number[], nor: [] as number[], idx: [] as number[] };
    const col: number[] = [];
    const c = new THREE.Color();
    for (const { block, topY, tintId, category } of FLAT_ROOFS) {
      const before = out.pos.length;
      buildParapet(out, block.footprint, true, topY);
      for (const hole of block.holes) buildParapet(out, hole, false, topY);
      const [r, g, bl] = tintOf(tintId);
      c.set(CATEGORY_STYLE[category].wall);
      for (let i = before; i < out.pos.length; i += 3) col.push(c.r * r * 0.97, c.g * g * 0.97, c.b * bl * 0.97);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(out.idx);
    geo.computeBoundingSphere();
    return geo;
  }, []);
}

/** Soft dark band on the ground round each building, so they sit on the ground. */
function useSkirts() {
  return useMemo(() => {
    // only round blocks that stand on the ground
    const rings = ROOFS.filter((r) => r.block.baseM === 0).flatMap(({ block }) => [
      { ring: block.footprint, outward: true },
      ...block.holes.map((h) => ({ ring: h, outward: false })),
    ]);
    const { positions, alpha, indices } = buildSkirts(rings, 4.5, terrain.heightAt, 0.45, 0.3);
    const colour = new Float32Array(alpha.length * 4);
    alpha.forEach((a, i) => colour.set([0.05, 0.07, 0.1, a], i * 4));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colour, 4));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeBoundingSphere();
    return geo;
  }, []);
}

const unitGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

/** Parapets, contact shading and rooftop plant. Decorative: none of it is pickable. */
export function BuildingDetails() {
  const parapets = useParapets();
  const skirts = useSkirts();
  const units = useMemo(
    () => placeRoofUnits(FLAT_ROOFS.map(({ id, block }) => ({ id, footprint: block.footprint, holes: block.holes, areaM2: ringAreaCentroid(block.footprint).area }))),
    [],
  );
  const unitsRef = useRef<THREE.InstancedMesh>(null);
  const mats = useMemo(
    () => ({
      parapet: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
      skirt: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      unit: new THREE.MeshStandardMaterial({ color: '#e3e6e8', roughness: 0.6, metalness: 0.15 }),
    }),
    [],
  );

  useLayoutEffect(() => {
    const mesh = unitsRef.current;
    if (!mesh) return;
    const top = new Map(FLAT_ROOFS.map((r) => [r.id, r.topY]));
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    units.forEach((u, i) => {
      o.position.set(u.x, (top.get(u.buildingId) ?? 0) - 0.05, u.z);
      o.rotation.set(0, u.yaw, 0);
      o.scale.set(u.w, u.h, u.d);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.set(i % 3 === 0 ? '#b9bfc6' : '#eef0f1'));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [units]);

  return (
    <group name="building-details">
      <mesh geometry={parapets} material={mats.parapet} castShadow receiveShadow />
      <mesh geometry={skirts} material={mats.skirt} renderOrder={1} />
      <instancedMesh ref={unitsRef} args={[unitGeo, mats.unit, units.length]} castShadow receiveShadow />
    </group>
  );
}
