import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { decorGeography, terrain } from '../../data/campus';
import { samplers } from '../../services/pathGeometry';
import { placeStreetLamps } from '../../services/scenery';
import { lampThreshold } from '../../services/skyPalette';
import { STOP_MARKERS } from '../../services/stopMarkers';
import { mergeParts } from '../Transport/models';
import { env } from './environment';
import { glowTexture } from './textures';

const POLE_H = 6.2;
const ARM = 1.6;
const OFF = new THREE.Color('#a9b0b8');
const ON = new THREE.Color('#fff1cf');
const POOL = new THREE.Color('#ffcf8a');
const BLACK = new THREE.Color('#000000');

const poleGeometry = () =>
  mergeParts([
    { geometry: new THREE.CylinderGeometry(0.09, 0.13, POLE_H, 8), color: '#59616b', at: [0, POLE_H / 2, 0] },
    { geometry: new THREE.CylinderGeometry(0.2, 0.24, 0.4, 8), color: '#4b525b', at: [0, 0.2, 0] },
    { geometry: new THREE.BoxGeometry(ARM, 0.08, 0.08), color: '#59616b', at: [ARM / 2, POLE_H - 0.1, 0] },
  ]);
const headGeometry = new THREE.BoxGeometry(0.62, 0.14, 0.3).translate(ARM, POLE_H - 0.2, 0);
const poolGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/**
 * Streetlights along the campus roads (positions are illustrative, see placeStreetLamps). Each
 * lamp switches on at its own moment between 3° and −1° of solar altitude, so at dusk they come
 * on one by one; light pools are drawn on the ground under them and under the bus shelters.
 */
export function StreetLights() {
  const shelters = useMemo(
    () =>
      STOP_MARKERS.flatMap((m) => m.platforms).map((p) => {
        const t = samplers[p.pathId].at(p.s);
        // middle of the shelter: 1.7 m from the kerb, away from the road
        const nx = -t.tz;
        const nz = t.tx;
        const side = (p.position[0] - p.roadPoint[0]) * nx + (p.position[1] - p.roadPoint[1]) * nz > 0 ? 1 : -1;
        return [p.position[0] + nx * side * 1.7, p.position[1] + nz * side * 1.7] as [number, number];
      }),
    [],
  );
  const lamps = useMemo(() => placeStreetLamps(decorGeography, shelters), [shelters]);
  const poles = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const pools = useRef<THREE.InstancedMesh>(null);
  const state = useRef<boolean[]>([]);
  const sheltersOn = useRef(false);
  const geo = useMemo(() => poleGeometry(), []);
  const mats = useMemo(
    () => ({
      pole: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 }),
      head: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
      pool: new THREE.MeshBasicMaterial({
        map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
        polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, opacity: 0.55,
      }),
    }),
    [],
  );

  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const p = poles.current;
    const h = heads.current;
    const g = pools.current;
    if (!p || !h || !g) return;
    lamps.forEach((l, i) => {
      o.position.set(l.x, terrain.heightAt(l.x, l.z) - 0.1, l.z);
      o.rotation.set(0, l.yaw, 0);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      p.setMatrixAt(i, o.matrix);
      h.setMatrixAt(i, o.matrix);
      h.setColorAt(i, OFF);
      // pool under the lamp head, over the road edge
      const px = l.x + Math.cos(l.yaw) * ARM;
      const pz = l.z - Math.sin(l.yaw) * ARM;
      o.position.set(px, terrain.heightAt(px, pz) + 0.5, pz);
      o.rotation.set(0, 0, 0);
      o.scale.set(17, 1, 17);
      o.updateMatrix();
      g.setMatrixAt(i, o.matrix);
      g.setColorAt(i, BLACK);
    });
    shelters.forEach(([x, z], k) => {
      const i = lamps.length + k;
      o.position.set(x, terrain.heightAt(x, z) + 0.5, z);
      o.scale.set(15, 1, 15);
      o.updateMatrix();
      g.setMatrixAt(i, o.matrix);
      g.setColorAt(i, BLACK);
    });
    for (const m of [p, h, g]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
    state.current = lamps.map(() => false);
    sheltersOn.current = false;
  }, [lamps, shelters]);

  useFrame(() => {
    const h = heads.current;
    const g = pools.current;
    if (!h || !g || !h.instanceColor || !g.instanceColor) return;
    let changed = false;
    lamps.forEach((l, i) => {
      const on = env.sunAltDeg < lampThreshold(l.unit);
      if (on === state.current[i]) return;
      state.current[i] = on;
      h.setColorAt(i, on ? ON : OFF);
      g.setColorAt(i, on ? POOL : BLACK);
      changed = true;
    });
    const sOn = env.night > 0.4;
    if (sOn !== sheltersOn.current) {
      sheltersOn.current = sOn;
      shelters.forEach((_, k) => g.setColorAt(lamps.length + k, sOn ? POOL : BLACK));
      changed = true;
    }
    if (changed) {
      h.instanceColor.needsUpdate = true;
      g.instanceColor.needsUpdate = true;
    }
    g.visible = env.night > 0.01 || state.current.some(Boolean);
    mats.pool.opacity = 0.25 + 0.35 * env.night;
  });

  return (
    <group name="street-lights">
      <instancedMesh ref={poles} args={[geo, mats.pole, lamps.length]} castShadow />
      <instancedMesh ref={heads} args={[headGeometry, mats.head, lamps.length]} />
      <instancedMesh ref={pools} args={[poolGeometry, mats.pool, lamps.length + shelters.length]} renderOrder={2} frustumCulled={false} />
    </group>
  );
}
