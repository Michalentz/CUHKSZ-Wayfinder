import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { env } from '../Environment/environment';

const LIGHT_DISTANCE = 2000;
const fallbackTarget = new THREE.Vector3();

/**
 * Sun (or moon) light with soft PCF shadows, plus sky and ambient light, all driven by the real
 * solar position (see Environment/environment.ts). The shadow frustum follows the camera target
 * and shrinks when zoomed in, so one shadow map stays sharp at every zoom level; the normal bias
 * follows the shadow texel size.
 */
export function Lighting({ shadowMapSize = 2048 }: { shadowMapSize?: number }) {
  const key = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const amb = useRef<THREE.AmbientLight>(null);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3 } | null;
  const lastSize = useRef(0);

  useFrame(({ camera }) => {
    const l = key.current;
    if (!l) return;
    const target = controls?.target ?? fallbackTarget;
    l.target.position.copy(target);
    l.position.copy(target).addScaledVector(env.keyDir, LIGHT_DISTANCE);
    l.target.updateMatrixWorld();
    l.color.copy(env.keyColor);
    l.intensity = env.keyIntensity;
    l.shadow.intensity = env.shadowIntensity;
    const dist = camera.position.distanceTo(target);
    const size = Math.round(THREE.MathUtils.clamp(dist * 0.8, 160, 1250) / 20) * 20;
    if (size !== lastSize.current) {
      const cam = l.shadow.camera;
      cam.left = -size; cam.right = size; cam.top = size; cam.bottom = -size;
      cam.updateProjectionMatrix();
      l.shadow.normalBias = Math.max(0.12, ((2 * size) / shadowMapSize) * 0.8);
      lastSize.current = size;
    }
    if (hemi.current) {
      hemi.current.color.copy(env.hemiSky);
      hemi.current.groundColor.copy(env.hemiGround);
      hemi.current.intensity = env.hemiIntensity;
    }
    if (amb.current) amb.current.intensity = env.ambient;
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={['#e3f2ff', '#9cbf83', 1.2]} />
      <ambientLight ref={amb} intensity={0.18} />
      <directionalLight
        ref={key}
        intensity={2.6}
        castShadow
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-near={10}
        shadow-camera-far={4500}
        shadow-bias={-0.0004}
        shadow-radius={2}
      />
    </>
  );
}
