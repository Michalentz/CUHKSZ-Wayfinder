import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { campusCentre } from '../../data/campus';
import { appNow } from '../../services/appClock';
import { smoothstep } from '../../services/skyPalette';
import { useAppStore } from '../../state/useAppStore';
import { seededRandom } from '../../utils/geometry2d';
import { env } from './environment';

const CLOUDS = 16;
const PUFFS = 6;
/** the ring the clouds drift round: semi-axes (m) clear of the campus outlines */
const RING: [number, number] = [1300, 1000];
/** one lap in about 40 minutes (about 3 m/s at the ring) */
const LAP_S = 2400;

interface Puff { dx: number; dy: number; dz: number; s: number }
interface Cloud { angle: number; ring: number; y: number; size: number; puffs: Puff[] }

function makeClouds(): Cloud[] {
  const rand = seededRandom(20261208);
  return Array.from({ length: CLOUDS }, (_, i) => ({
    angle: (i / CLOUDS) * Math.PI * 2 + (rand() - 0.5) * 0.3,
    ring: 1.02 + rand() * 0.35,
    y: 170 + rand() * 210,
    size: 26 + rand() * 30,
    puffs: Array.from({ length: PUFFS }, (_, k) => ({
      dx: (k - (PUFFS - 1) / 2) * 0.9 + (rand() - 0.5) * 0.6,
      dy: (rand() - 0.3) * 0.5,
      dz: (rand() - 0.5) * 1.1,
      s: 0.7 + rand() * 0.6 - Math.abs(k - (PUFFS - 1) / 2) * 0.12,
    })),
  }));
}

/**
 * Low-poly clouds drifting slowly round the campus, outside its outlines, so they frame the
 * model without ever hiding a building. Their positions come from the clock (the same sky for
 * every visitor); with reduced motion they stay where they are.
 */
export function Clouds() {
  const clouds = useMemo(makeClouds, []);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const clock = useRef(appNow() / 1000);
  const geometry = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const material = useMemo(() => new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), []);
  const o = useMemo(() => new THREE.Object3D(), []);

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    // lit by the sky: a warm glow round sunrise and sunset, faint and cool at night
    const glow = smoothstep(-6, 0, env.sunAltDeg) * (1 - smoothstep(8, 20, env.sunAltDeg));
    material.emissive.copy(env.horizonSun).lerp(env.horizonAway, 0.35).multiplyScalar(0.1 + 0.4 * glow);
    if (!useAppStore.getState().reducedMotion) clock.current += Math.min(dt, 0.1);
    const turn = (clock.current % LAP_S) / LAP_S * Math.PI * 2;
    let i = 0;
    for (const c of clouds) {
      const a = c.angle + turn;
      const cx = campusCentre[0] + Math.cos(a) * RING[0] * c.ring;
      const cz = campusCentre[1] + Math.sin(a) * RING[1] * c.ring;
      // puffs line up along the direction of drift
      const tx = -Math.sin(a);
      const tz = Math.cos(a);
      for (const p of c.puffs) {
        o.position.set(cx + (tx * p.dx - tz * p.dz) * c.size, c.y + p.dy * c.size * 0.5, cz + (tz * p.dx + tx * p.dz) * c.size);
        o.scale.set(c.size * p.s, c.size * p.s * 0.62, c.size * p.s);
        o.updateMatrix();
        m.setMatrixAt(i++, o.matrix);
      }
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[geometry, material, CLOUDS * PUFFS]} frustumCulled={false} name="clouds" />;
}
