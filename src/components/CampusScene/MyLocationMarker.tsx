import { Html } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import { terrain } from '../../data/campus';
import { useAppStore } from '../../state/useAppStore';

const LIFT = 0.9;

/** The accuracy circle, draped over the ground. */
function accuracyDisc(x: number, z: number, r: number) {
  const geo = new THREE.CircleGeometry(r, 48, 0, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, terrain.heightAt(x + p.getX(i), z + p.getZ(i)) + LIFT);
  geo.translate(x, 0, z);
  return geo;
}

/**
 * "My location" on the map: a blue dot, the browser's accuracy as a pale circle, and, when the
 * device has a compass, a beam showing which way it faces.
 */
export function MyLocationMarker() {
  const fix = useAppStore((s) => s.myFix);
  const heading = useAppStore((s) => s.myHeading);
  const reduced = useAppStore((s) => s.reducedMotion);
  const x = fix ? Math.round(fix.xz[0] * 2) / 2 : 0;
  const z = fix ? Math.round(fix.xz[1] * 2) / 2 : 0;
  const r = fix ? Math.max(4, Math.min(400, Math.round(fix.accuracyM))) : 0;
  const known = Boolean(fix);
  // rebuilt only when the rounded position or accuracy changes
  const disc = useMemo(() => (known ? accuracyDisc(x, z, r) : null), [known, x, z, r]);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: '#2563eb', transparent: true, opacity: 0.16, depthWrite: false }), []);
  if (!fix || !disc) return null;
  return (
    <group name="my-location">
      <mesh geometry={disc} material={material} renderOrder={4} />
      <Html position={[x, terrain.heightAt(x, z) + LIFT + 1, z]} center zIndexRange={[30, 30]} style={{ pointerEvents: 'none' }}>
        <div className={`me-marker ${reduced ? '' : 'me-pulse'}`} aria-hidden>
          {heading !== null && !fix.demo && <div className="me-beam" style={{ transform: `rotate(calc(var(--wf-heading, 0deg) + ${heading.toFixed(0)}deg))` }} />}
          <div className="me-dot" />
        </div>
      </Html>
    </group>
  );
}
