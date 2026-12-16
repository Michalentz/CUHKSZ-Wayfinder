import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { campusCentre } from '../../data/campus';
import { appNow } from '../../services/appClock';
import { useAppStore } from '../../state/useAppStore';
import { seededRandom } from '../../utils/geometry2d';
import { env, envUniforms } from './environment';

const FLOCK = 9;
/** a flock crosses the campus for FLIGHT_S seconds in every CYCLE_S */
const CYCLE_S = 150;
const FLIGHT_S = 70;
const CROSSING_M = 2600;

/** A bird seen from above: two swept wings and a small body (local +x forward), 2.2 m across. */
function birdGeometry() {
  const v = [
    // left wing (z < 0)
    0.25, 0, 0, -0.35, 0, 0, -0.55, 0, -1.1,
    // right wing
    -0.35, 0, 0, 0.25, 0, 0, -0.55, 0, 1.1,
    // body
    0.45, 0, 0, -0.5, 0, -0.12, -0.5, 0, 0.12,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/** Where flight number `n` goes: deterministic, so every visitor sees the same birds. */
function flight(n: number) {
  const r = seededRandom(91_000 + n);
  const a = r() * Math.PI * 2;
  return {
    from: [campusCentre[0] - Math.cos(a) * CROSSING_M / 2, campusCentre[1] - Math.sin(a) * CROSSING_M / 2] as const,
    dir: [Math.cos(a), Math.sin(a)] as const,
    y: 70 + r() * 60,
    weave: (r() - 0.5) * 160,
  };
}

/** An occasional flock of birds flapping across the campus by day (not with reduced motion). */
export function Birds() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(birdGeometry, []);
  const material = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: '#3b4250', side: THREE.DoubleSide });
    // wing beat: wing tips (|z|) move up and down, each bird in its own phase
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = envUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float ph = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.23;
          #else
            float ph = 0.0;
          #endif
          transformed.y += abs(position.z) * sin(uTime * 8.5 + ph) * 0.75;`,
        );
    };
    m.customProgramCacheKey = () => 'bird-flap';
    return m;
  }, []);
  const o = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const t = appNow() / 1000;
    const n = Math.floor(t / CYCLE_S);
    const k = (t - n * CYCLE_S) / FLIGHT_S;
    const show = k < 1 && env.sunAltDeg > 2 && !useAppStore.getState().reducedMotion;
    m.visible = show;
    if (!show) return;
    const f = flight(n);
    const along = k * CROSSING_M;
    const [dx, dz] = f.dir;
    const heading = Math.atan2(-dz, dx);
    for (let i = 0; i < FLOCK; i++) {
      // a loose V behind the leader
      const row = Math.ceil(i / 2);
      const side = i === 0 ? 0 : i % 2 ? 1 : -1;
      const back = row * 5;
      const across = side * row * 4;
      const w = Math.sin(k * Math.PI * 2) * f.weave;
      const x = f.from[0] + dx * (along - back) - dz * (across + w);
      const z = f.from[1] + dz * (along - back) + dx * (across + w);
      o.position.set(x, f.y + Math.sin(t * 0.7 + i) * 1.5, z);
      o.rotation.set(0, heading, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[geometry, material, FLOCK]} frustumCulled={false} name="birds" />;
}
