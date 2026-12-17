import { Edges } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { memo, useEffect, useMemo } from 'react';
import { campusBuildings, campusStructures, terrain } from '../../data/campus';
import { useAppStore } from '../../state/useAppStore';
import type { CampusBuilding } from '../../types/buildings';
import { getBuildingMaterials } from './buildingMaterials';
import { createBlocksGeometry, createBuildingGeometry, type BuildingMesh } from './buildingGeometry';
import { setCursor } from '../../platform';

/** Max pointer travel (px) for a press to count as a click rather than a camera drag. */
const CLICK_TOLERANCE_PX = 6;

const BuildingItem = memo(function BuildingItem({ b, mesh, selected }: { b: CampusBuilding; mesh: BuildingMesh; selected: boolean }) {
  const mats = getBuildingMaterials(b.category, selected);
  const select = useAppStore((s) => s.selectBuilding);
  const hover = useAppStore((s) => s.hoverBuilding);
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > CLICK_TOLERANCE_PX) return;
    e.stopPropagation();
    select(b.id);
  };
  return (
    <mesh
      geometry={mesh.geometry}
      material={[mats.roof, mats.wall]}
      castShadow
      receiveShadow
      onClick={onClick}
      onPointerOver={(e) => { e.stopPropagation(); hover(b.id); setCursor('pointer'); }}
      onPointerOut={() => { hover(null); setCursor(''); }}
      userData={{ buildingId: b.id }}
    >
      {selected && <Edges threshold={20} color="#ff8a1f" lineWidth={2} />}
    </mesh>
  );
});

export function Buildings() {
  const selectedId = useAppStore((s) => s.selectedBuildingId);
  const meshes = useMemo(() => campusBuildings.map((b) => ({ b, mesh: createBuildingGeometry(b, terrain) })), []);
  useEffect(() => () => meshes.forEach(({ mesh }) => mesh.geometry.dispose()), [meshes]);
  return (
    <group name="buildings">
      {meshes.map(({ b, mesh }) => (
        <BuildingItem key={b.id} b={b} mesh={mesh} selected={b.id === selectedId} />
      ))}
    </group>
  );
}

/**
 * Mapped structures on the campus that OSM leaves out of the campus buildings (D41): covered ways
 * between buildings and small machine-mapped buildings. Drawn in the campus style as one mesh;
 * never selectable or searchable (no pointer handlers, so clicks pass through to what is behind).
 */
export function CampusStructures() {
  const geometry = useMemo(
    () => createBlocksGeometry(campusStructures.map((s) => ({ blocks: s.blocks, centroid: s.centroid, tintId: s.id })), terrain),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  const mats = getBuildingMaterials('other', false);
  return <mesh name="campus-structures" geometry={geometry} material={[mats.roof, mats.wall]} castShadow receiveShadow />;
}

/** Top-of-roof height for a building (used to place labels and markers). */
export const buildingTopY = new Map(campusBuildings.map((b) => [b.id, terrain.heightAt(b.centroid[0], b.centroid[1]) + b.heightM]));
