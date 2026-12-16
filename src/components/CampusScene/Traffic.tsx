import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { terrain } from '../../data/campus';
import { surroundings } from '../../data/geography/surroundings';
import { appNow } from '../../services/appClock';
import { buildTrafficRoutes, carsAt, poseAlong } from '../../services/traffic';
import { useAppStore } from '../../state/useAppStore';
import { env } from '../Environment/environment';
import { withFogOfWar } from '../Environment/fogOfWar';
import { beamTexture } from '../Environment/textures';
import { overCampusRoad, SCENERY_ROAD_LIFT, sceneryLift } from './sceneryLift';

const MAX_CARS = 320;
/** semi-cartoon cars, a little larger than life so they read from the campus overview */
const SCALE = 1.3;
const COLOURS = ['#f4f4f2', '#f4f4f2', '#c9ccd2', '#2d3139', '#5b6170', '#c8413b', '#3d6fb6', '#e0b84a', '#6e8f5a', '#f4f4f2'].map((c) => new THREE.Color(c));
const BEAM: [number, number] = [14, 5];

function box(w: number, h: number, d: number, x: number, y: number, z: number, rgb: [number, number, number]) {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
  const c = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < c.length; i += 3) c.set(rgb, i);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}

/** A small car, forward along +x: the body takes the instance colour, the windows stay dark. */
function carGeometry() {
  const g = mergeGeometries([
    box(4.3, 0.85, 1.85, 0, 0.62, 0, [1, 1, 1]),
    box(2.3, 0.7, 1.6, -0.25, 1.38, 0, [0.32, 0.36, 0.42]),
    box(0.25, 0.08, 1.9, 2.1, 1.02, 0, [1, 1, 1]),
  ])!;
  g.scale(SCALE, SCALE, SCALE);
  g.computeVertexNormals();
  return g;
}

/** Head and tail lamps just outside the body. */
function lampGeometry() {
  const lamp = (x: number, z: number, rgb: [number, number, number]) => box(0.08, 0.22, 0.38, x, 0.72, z, rgb);
  const g = mergeGeometries([
    lamp(2.18, 0.6, [1, 0.96, 0.82]), lamp(2.18, -0.6, [1, 0.96, 0.82]),
    lamp(-2.18, 0.65, [0.95, 0.12, 0.1]), lamp(-2.18, -0.65, [0.95, 0.12, 0.1]),
  ])!;
  g.scale(SCALE, SCALE, SCALE);
  return g;
}

const beamGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0);
const o = new THREE.Object3D();
const pose = { x: 0, y: 0, z: 0, tx: 1, tz: 0, slope: 0 };

/**
 * Cars that now and then drive by on the roads round the campus (owner, Prompt 14). Scenery only,
 * from the clock alone (services/traffic.ts); they go through the tunnels under the hills and over
 * the bridges. Reduced motion stops them where they are.
 */
export function Traffic() {
  const routes = useMemo(() => buildTrafficRoutes(surroundings, (x, z) => terrain.heightAt(x, z) + sceneryLift(x, z), SCENERY_ROAD_LIFT + 0.05, overCampusRoad), []);
  const body = useRef<THREE.InstancedMesh>(null);
  const lamps = useRef<THREE.InstancedMesh>(null);
  const beams = useRef<THREE.InstancedMesh>(null);
  const clock = useRef(appNow() / 1000);
  const geometry = useMemo(carGeometry, []);
  const lampGeo = useMemo(lampGeometry, []);
  const material = useMemo(() => withFogOfWar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1 })), []);
  const lampMat = useMemo(() => withFogOfWar(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })), []);
  const beamMat = useMemo(
    () => new THREE.MeshBasicMaterial({
      map: beamTexture(), color: '#fff4dc', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
    }),
    [],
  );

  useFrame(() => {
    const m = body.current;
    const lm = lamps.current;
    const bm = beams.current;
    if (!m || !lm || !bm) return;
    if (!useAppStore.getState().reducedMotion) clock.current = appNow() / 1000;
    const cars = carsAt(routes, clock.current, MAX_CARS);
    const lit = env.night > 0.02;
    lm.visible = lit;
    bm.visible = lit;
    beamMat.opacity = 0.45 * env.night;
    cars.forEach((c, i) => {
      const r = routes[c.route];
      poseAlong(r, c.s, c.dir, pose);
      // keep to the right-hand lane of a two-way road
      const lane = r.twoWay ? r.width / 4 : 0;
      const x = pose.x - pose.tz * lane;
      const z = pose.z + pose.tx * lane;
      const h = Math.atan2(-pose.tz, pose.tx);
      o.position.set(x, pose.y, z);
      o.rotation.set(0, h, Math.atan(pose.slope), 'YXZ');
      o.scale.setScalar(Math.max(0.001, c.fade));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, COLOURS[c.colour % COLOURS.length]);
      if (lit) {
        lm.setMatrixAt(i, o.matrix);
        o.position.set(x + pose.tx * 2.9 * SCALE, pose.y + 0.15, z + pose.tz * 2.9 * SCALE);
        o.rotation.set(0, h, 0);
        o.scale.set(BEAM[0] * c.fade, 1, BEAM[1] * c.fade);
        o.updateMatrix();
        bm.setMatrixAt(i, o.matrix);
      }
    });
    m.count = lm.count = bm.count = cars.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    lm.instanceMatrix.needsUpdate = true;
    bm.instanceMatrix.needsUpdate = true;
  });

  return (
    <group name="traffic">
      <instancedMesh ref={body} args={[geometry, material, MAX_CARS]} frustumCulled={false} castShadow={false} />
      <instancedMesh ref={lamps} args={[lampGeo, lampMat, MAX_CARS]} frustumCulled={false} visible={false} />
      <instancedMesh ref={beams} args={[beamGeometry, beamMat, MAX_CARS]} frustumCulled={false} visible={false} renderOrder={2} />
    </group>
  );
}
