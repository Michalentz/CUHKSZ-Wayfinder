import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { CONFIG } from '../../config';
import { terrain } from '../../data/campus';
import { LINES } from '../../data/transport/routes';
import { useT } from '../../i18n/strings';
import { appNow } from '../../services/appClock';
import { busesAt, type BusState } from '../../services/busSimulation';
import { useAppStore } from '../../state/useAppStore';
import type { LineId } from '../../types/transport';
import { env } from '../Environment/environment';
import { beamTexture } from '../Environment/textures';
import { busTracker } from './busTracker';
import { BUS_HEIGHT, BUS_LENGTH, busGeometry, busLightsGeometry } from './models';
import { viewportWidth } from '../../platform';

const MAX_BUSES = 64;
/** badges hide beyond this camera distance (m), except the selected bus's, and when off-screen */
const BADGE_DISTANCE = 2600;
const BADGE_LIFT = BUS_HEIGHT + 2.4;

export function focusBus(id: string) {
  const s = useAppStore.getState();
  s.selectBus(id);
  if (viewportWidth() < 768) s.setPanelOpen(false);
}

const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
const o = new THREE.Object3D();
const v = new THREE.Vector3();
/** headlight beam on the road ahead: length and width (m) */
const BEAM: [number, number] = [18, 6];
const beamGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0);

/**
 * The simulated buses (one instanced mesh) with a floating line badge each. Positions come from
 * busesAt(now) every frame, so they follow the clock whatever the UI is doing.
 */
export function Buses() {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const selected = useAppStore((s) => s.selectedBusId);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const lights = useRef<THREE.InstancedMesh>(null);
  const beams = useRef<THREE.InstancedMesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const states = useRef<BusState[]>([]);
  const headings = useRef(new Map<string, number>());
  const badges = useRef(new Map<string, THREE.Group>());
  const badgeEls = useRef(new Map<string, HTMLElement>());
  const listKey = useRef('');
  const [visible, setVisible] = useState<{ id: string; lineId: LineId }[]>([]);
  const geometry = useMemo(() => busGeometry(), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05 }), []);
  const lightGeo = useMemo(() => busLightsGeometry(), []);
  const lightMat = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), []);
  const beamMat = useMemo(
    () => new THREE.MeshBasicMaterial({
      map: beamTexture(), color: '#fff4dc', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
    }),
    [],
  );

  useFrame(({ camera }, dt) => {
    const m = mesh.current;
    if (!m) return;
    const list = busesAt(appNow()).slice(0, MAX_BUSES);
    states.current = list;
    const key = list.map((b) => b.vehicleId).join('|');
    if (key !== listKey.current) {
      listKey.current = key;
      setVisible(list.map((b) => ({ id: b.vehicleId, lineId: b.lineId })));
    }
    const sel = useAppStore.getState().selectedBusId;
    // lights on at dusk: emissive lamps and a beam on the road ahead
    const lit = env.night > 0.02;
    const lm = lights.current;
    const bm = beams.current;
    if (lm) lm.visible = lit;
    if (bm) bm.visible = lit;
    beamMat.opacity = 0.55 * env.night;
    let selPose: THREE.Vector3 | undefined;
    const seen = new Set<string>();
    list.forEach((b, i) => {
      // turn smoothly; the position itself is exact
      const target = Math.atan2(-b.tz, b.tx);
      let h = headings.current.get(b.vehicleId);
      if (h === undefined) h = target;
      else {
        const d = Math.atan2(Math.sin(target - h), Math.cos(target - h));
        h += d * Math.min(1, dt * 5);
      }
      headings.current.set(b.vehicleId, h);
      const fx = Math.cos(h);
      const fz = -Math.sin(h);
      const y = terrain.heightAt(b.x, b.z) + CONFIG.roadLift;
      const pitch = Math.atan2(terrain.heightAt(b.x + fx * 4, b.z + fz * 4) - terrain.heightAt(b.x - fx * 4, b.z - fz * 4), 8);
      o.position.set(b.x, y, b.z);
      o.rotation.set(0, h, pitch, 'YXZ');
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (lit && lm && bm) {
        lm.setMatrixAt(i, o.matrix);
        o.position.set(b.x + fx * (BUS_LENGTH / 2 + 0.3), y + 0.2, b.z + fz * (BUS_LENGTH / 2 + 0.3));
        o.rotation.set(0, h, 0);
        o.scale.set(BEAM[0], 1, BEAM[1]);
        o.updateMatrix();
        bm.setMatrixAt(i, o.matrix);
      }

      let pose = busTracker.poses.get(b.vehicleId);
      if (!pose) busTracker.poses.set(b.vehicleId, (pose = new THREE.Vector3()));
      pose.set(b.x, y, b.z);
      if (b.vehicleId === sel) selPose = pose;
      seen.add(b.vehicleId);

      badges.current.get(b.vehicleId)?.position.set(b.x, y + BADGE_LIFT, b.z);
      const el = badgeEls.current.get(b.vehicleId);
      if (el) {
        v.set(b.x, y + BADGE_LIFT, b.z);
        const near = camera.position.distanceTo(v) < BADGE_DISTANCE;
        v.project(camera);
        // off-screen badges are hidden too, which keeps them out of the Tab order
        const onScreen = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
        const show = onScreen && (near || b.vehicleId === sel);
        const d = show ? '' : 'none';
        if (el.style.display !== d) el.style.display = d;
      }
    });
    for (const id of [...busTracker.poses.keys()]) {
      if (!seen.has(id)) {
        busTracker.poses.delete(id);
        headings.current.delete(id);
      }
    }
    m.count = list.length;
    m.instanceMatrix.needsUpdate = true;
    if (lit && lm && bm) {
      lm.count = bm.count = list.length;
      lm.instanceMatrix.needsUpdate = true;
      bm.instanceMatrix.needsUpdate = true;
    }
    m.boundingSphere = null; // recomputed from the instances when a tap needs it

    const r = ring.current;
    if (r) {
      r.visible = Boolean(selPose);
      if (selPose) r.position.set(selPose.x, selPose.y + 0.15, selPose.z);
    }
  });

  const onBusClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const b = e.instanceId !== undefined ? states.current[e.instanceId] : undefined;
    if (b) focusBus(b.vehicleId);
  };

  const initial = (id: string): [number, number, number] => {
    const p = busTracker.poses.get(id);
    return p ? [p.x, p.y + BADGE_LIFT, p.z] : [0, -1000, 0];
  };

  return (
    <group name="buses">
      <instancedMesh
        ref={mesh}
        args={[geometry, material, MAX_BUSES]}
        castShadow
        frustumCulled={false}
        onClick={onBusClick}
        onPointerDown={stop}
      />
      <instancedMesh ref={lights} args={[lightGeo, lightMat, MAX_BUSES]} frustumCulled={false} visible={false} />
      <instancedMesh ref={beams} args={[beamGeometry, beamMat, MAX_BUSES]} frustumCulled={false} visible={false} renderOrder={2} />
      <mesh ref={ring} rotation-x={-Math.PI / 2} visible={false} renderOrder={2}>
        <ringGeometry args={[6.2, 7.4, 48]} />
        <meshBasicMaterial color="#ff8a1f" transparent opacity={0.9} depthWrite={false} />
      </mesh>
      {visible.map(({ id, lineId }) => {
        const line = LINES[lineId];
        const isSel = id === selected;
        return (
          <group
            key={id}
            position={initial(id)}
            ref={(g) => {
              if (g) badges.current.set(id, g);
              else badges.current.delete(id);
            }}
          >
            <Html center zIndexRange={isSel ? [29, 29] : [24, 21]}>
              <button
                type="button"
                ref={(el) => {
                  if (el) badgeEls.current.set(id, el);
                  else badgeEls.current.delete(id);
                }}
                onPointerDown={stop}
                onPointerUp={stop}
                onClick={(e) => { stop(e); focusBus(id); }}
                className={`bus-badge ${line.dashed ? 'line-badge-dashed' : ''} ${isSel ? 'bus-badge-selected' : ''}`}
                style={{ backgroundColor: line.colour }}
                aria-label={t.busAria(lang === 'zh' ? line.nameZh : line.nameEn, id)}
                title={id}
              >
                {line.short}
                {isSel && <span className="bus-badge-id">{id}</span>}
              </button>
            </Html>
          </group>
        );
      })}
    </group>
  );
}
