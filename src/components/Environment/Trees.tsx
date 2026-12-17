import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CONFIG } from '../../config';
import { decorGeography, terrain } from '../../data/campus';
import { scatterTrees } from '../../services/scenery';
import { WIND_GLSL } from '../../services/wind';
import { envUniforms, windUniforms } from './environment';

const GREENS = ['#6fb35a', '#7cbf5f', '#5fa55a', '#8cc66a', '#69ad63'].map((c) => new THREE.Color(c));
const trunkGeo = new THREE.CylinderGeometry(0.28, 0.4, 2.6, 6).translate(0, 1.3, 0);
const roundGeo = shadeCrown(new THREE.IcosahedronGeometry(2.7, 0).translate(0, 4.4, 0));
const coneGeo = shadeCrown(new THREE.ConeGeometry(2.3, 6.2, 8, 2).translate(0, 5.2, 0));
const trunkMat = new THREE.MeshStandardMaterial({ color: '#8f6a4f', roughness: 1 });
const leafMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true, vertexColors: true });

/** Darker low in the crown, lighter at the top: cheap self-shading that reads well from above. */
function shadeCrown(g: THREE.BufferGeometry) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) - min.y) / (max.y - min.y);
    const k = 0.72 + 0.4 * t;
    c.set([k, k, k * 0.96], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/**
 * Sway in the wind (D37): the crown leans downwind as each gust rolls across the campus (so the
 * gusts can be seen moving through the trees), pumps with it, and flutters in its own phase. The
 * crown moves more towards its top.
 */
leafMat.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, windUniforms);
  shader.uniforms.uTime = envUniforms.uTime;
  shader.uniforms.uSway = envUniforms.uSway;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nuniform float uTime;\nuniform float uSway;\n${WIND_GLSL}`)
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 treeAt = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        // the wind direction in the tree's own (turned and scaled) frame
        vec3 windLocal = (wfTranspose(mat3(instanceMatrix)) * vec3(uWindDir.x, 0.0, uWindDir.y)) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
      #else
        vec2 treeAt = vec2(0.0);
        vec3 windLocal = vec3(uWindDir.x, 0.0, uWindDir.y);
      #endif
      float bend = uSway * max(position.y - 1.6, 0.0);
      float gust = windGust(treeAt);
      float ph = treeAt.x * 0.071 + treeAt.y * 0.053;
      transformed.xz += windLocal.xz * bend * (0.05 * gust + 0.018 * gust * sin(uTime * 2.4 + ph));
      float flutter = bend * 0.018 * (0.5 + gust);
      transformed.x += (sin(uTime * 1.3 + ph) + 0.35 * sin(uTime * 2.9 + ph * 1.7)) * flutter;
      transformed.z += cos(uTime * 1.1 + ph * 1.3) * flutter * 0.6;`,
    );
};
leafMat.customProgramCacheKey = () => 'tree-wind';

let treeCache: ReturnType<typeof scatterTrees> | null = null;
/** The campus trees (deterministic; computed once and shared with the leaves and fireflies). */
export const campusTrees = () => (treeCache ??= scatterTrees(decorGeography, CONFIG.treeCount));

/** Low-poly instanced trees: one draw call per shape regardless of tree count. */
export function Trees() {
  const trees = useMemo(campusTrees, []);
  const round = useMemo(() => trees.filter((t) => t.kind === 0), [trees]);
  const cone = useMemo(() => trees.filter((t) => t.kind === 1), [trees]);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const roundRef = useRef<THREE.InstancedMesh>(null);
  const coneRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const e = new THREE.Euler();
    const place = (mesh: THREE.InstancedMesh | null, list: typeof trees, colour: boolean) => {
      if (!mesh) return;
      list.forEach((t, i) => {
        p.set(t.x, terrain.heightAt(t.x, t.z) - 0.2, t.z);
        q.setFromEuler(e.set(0, t.tint * Math.PI * 2, 0));
        s.setScalar(t.scale);
        mesh.setMatrixAt(i, m.compose(p, q, s));
        if (colour) mesh.setColorAt(i, GREENS[Math.floor(t.tint * GREENS.length) % GREENS.length]);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
    place(trunkRef.current, trees, false);
    place(roundRef.current, round, true);
    place(coneRef.current, cone, true);
  }, [trees, round, cone]);

  return (
    <group name="trees">
      <instancedMesh ref={trunkRef} args={[trunkGeo, trunkMat, trees.length]} castShadow />
      <instancedMesh ref={roundRef} args={[roundGeo, leafMat, round.length]} castShadow receiveShadow />
      <instancedMesh ref={coneRef} args={[coneGeo, leafMat, cone.length]} castShadow receiveShadow />
    </group>
  );
}
