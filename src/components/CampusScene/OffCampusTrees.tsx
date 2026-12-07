import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadOffCampusTrees } from '../../data/geography/surroundings';
import type { OffCampusTreesData } from '../../types/geography';
import { withFogOfWar } from '../Environment/fogOfWar';
import { groundUnderScenery } from './outerGround';

/** woods a deeper green than the campus trees; park trees the campus greens */
const FOREST = ['#4f9450', '#5a9f52', '#478a4c', '#629f57', '#548f4a'].map((c) => new THREE.Color(c));
const PARK = ['#6fb35a', '#7cbf5f', '#69ad63', '#8cc66a'].map((c) => new THREE.Color(c));
/** trees sink this far, so none stands on air where the drawn ground dips between samples */
const SINK_M = 0.6;

/** A clump of three low-poly crowns, darker low down and lighter on top (cheap shading from above). */
function crownGeometry() {
  const g = mergeGeometries([
    new THREE.IcosahedronGeometry(3.4, 0).translate(0, 6.2, 0),
    new THREE.IcosahedronGeometry(2.6, 0).translate(2.3, 5.0, 1.1),
    new THREE.IcosahedronGeometry(2.4, 0).translate(-1.9, 4.8, -1.6),
  ])!;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = 0.72 + 0.4 * ((p.getY(i) - min.y) / (max.y - min.y));
    col.set([k, k, k * 0.96], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

const crownGeo = crownGeometry();
const trunkGeo = new THREE.CylinderGeometry(0.3, 0.45, 3.4, 5, 1, true).translate(0, 1.7, 0);
const crownMat = withFogOfWar(new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true, flatShading: true }));
const trunkMat = withFogOfWar(new THREE.MeshLambertMaterial({ color: '#7d5d45' }));

/**
 * The trees round the campus (owner, Prompt 18, D43): where ESA WorldCover maps tree cover, and
 * fewer on the open land drawn as park, placed by tools/build_surroundings.py. Scenery only: two
 * instanced meshes, no shadows, no pointer handlers (so never selectable), fading into the frontier
 * haze. `share` draws only the first part of the list (it is shuffled, so they stay spread evenly).
 */
export function OffCampusTrees({ share = 1 }: { share?: number }) {
  const [data, setData] = useState<OffCampusTreesData | null>(null);
  useEffect(() => {
    let live = true;
    loadOffCampusTrees().then((d) => {
      if (live) setData(d);
    });
    return () => {
      live = false;
    };
  }, []);

  const meshes = useMemo(() => {
    if (!data) return null;
    const t = data.trees;
    const n = Math.round((t.length / 3) * Math.min(1, Math.max(0, share)));
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, n);
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, n);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const x = t[i * 3], z = t[i * 3 + 1], code = t[i * 3 + 2];
      const park = code >= 10;
      const size = 0.8 + (code % 10) * 0.06;
      // a fixed turn, stretch and shade per tree, from its place in the list
      const h = ((i * 2654435761) >>> 0) / 4294967296;
      const h2 = ((i * 40503 + 12345) % 1000) / 1000;
      p.set(x, groundUnderScenery(x, z) - SINK_M, z);
      q.setFromAxisAngle(up, h * Math.PI * 2);
      s.set(size, size * (0.88 + 0.24 * h2), size);
      m.compose(p, q, s);
      crowns.setMatrixAt(i, m);
      trunks.setMatrixAt(i, m);
      const palette = park ? PARK : FOREST;
      crowns.setColorAt(i, palette[Math.floor(h2 * palette.length) % palette.length]);
    }
    for (const mesh of [crowns, trunks]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    crowns.name = 'off-campus-tree-crowns';
    trunks.name = 'off-campus-tree-trunks';
    return { crowns, trunks };
  }, [data, share]);

  useEffect(() => () => {
    meshes?.crowns.dispose();
    meshes?.trunks.dispose();
  }, [meshes]);

  if (!meshes) return null;
  return (
    <group name="off-campus-trees">
      <primitive object={meshes.trunks} />
      <primitive object={meshes.crowns} />
    </group>
  );
}
