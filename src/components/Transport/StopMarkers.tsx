import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { terrain } from '../../data/campus';
import { samplers } from '../../services/pathGeometry';
import { stopViewPoints } from '../../services/cameraViews';
import { STOP_MARKERS, type StopMarker } from '../../services/stopMarkers';
import { useAppStore } from '../../state/useAppStore';
import { shelterGeometry } from './models';
import { viewportWidth } from '../../platform';

const NAME_DISTANCE = 700;

export function focusStop(m: StopMarker) {
  const s = useAppStore.getState();
  s.selectStop(m.key);
  s.requestFit(stopViewPoints(m), { minDistance: 120 });
  if (viewportWidth() < 768) s.setPanelOpen(false);
}

/** A shelter at each platform (modelled on the campus shelters), facing the road; one draw call. */
function Shelters() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => shelterGeometry(), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), []);
  const platforms = useMemo(() => STOP_MARKERS.flatMap((m) => m.platforms), []);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    platforms.forEach((p, i) => {
      const t = samplers[p.pathId].at(p.s);
      const [x, z] = p.position;
      // local +x along the direction of travel, local +z away from the road
      o.position.set(x, terrain.heightAt(x, z), z);
      o.rotation.set(0, Math.atan2(-t.tz, t.tx), 0);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [platforms]);

  return <instancedMesh ref={ref} args={[geometry, material, platforms.length]} castShadow receiveShadow name="bus-shelters" />;
}

const tmp = new THREE.Vector3();
const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

/** Tappable stop badges above each stop; the name shows when close or selected. */
export function StopMarkers() {
  const lang = useAppStore((s) => s.language);
  const selected = useAppStore((s) => s.selectedStopKey);
  const names = useRef<(HTMLSpanElement | null)[]>([]);
  const markers = useMemo(
    () => STOP_MARKERS.map((m) => ({ m, position: [m.position[0], terrain.heightAt(...m.position) + 7, m.position[1]] as [number, number, number] })),
    [],
  );

  useFrame(({ camera }) => {
    markers.forEach(({ m, position }, i) => {
      const el = names.current[i];
      if (!el) return;
      const show = m.key === selected || camera.position.distanceTo(tmp.set(...position)) < NAME_DISTANCE;
      const v = show ? 'inline' : 'none';
      if (el.style.display !== v) el.style.display = v;
    });
  });

  return (
    <group name="stops">
      <Shelters />
      {markers.map(({ m, position }, i) => {
        const name = lang === 'zh' ? m.nameZh : m.nameEn;
        return (
          <Html key={m.key} position={position} center zIndexRange={[28, 25]}>
            <button
              type="button"
              // keep the tap from reaching the 3D scene below, which would treat it as a tap on
              // empty ground (clearing the selection) or on the building behind the badge
              onPointerDown={stop}
              onPointerUp={stop}
              onClick={(e) => { stop(e); focusStop(m); }}
              className={`stop-badge ${m.key === selected ? 'stop-badge-selected' : ''}`}
              aria-label={name}
              title={name}
            >
              <svg viewBox="0 0 24 24" className="size-3.5 flex-none" fill="currentColor" aria-hidden>
                <path d="M6 3h12a3 3 0 0 1 3 3v10a2 2 0 0 1-1 1.7V20a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H7v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2.3A2 2 0 0 1 3 16V6a3 3 0 0 1 3-3Zm0 3v5h12V6H6Zm1.5 7.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z" />
              </svg>
              <span ref={(el) => { names.current[i] = el; }} style={{ display: 'none' }} className="whitespace-nowrap">
                {name}
              </span>
            </button>
          </Html>
        );
      })}
    </group>
  );
}
