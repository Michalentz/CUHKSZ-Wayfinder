import { MapControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { MapControls as MapControlsImpl } from 'three-stdlib';
import { CONFIG } from '../../config';
import { terrain } from '../../data/campus';
import { geography } from '../../data/geography';
import { bestOverview, fovFor, frameView, type Insets, type Viewport } from '../../services/cameraFit';
import { areaViewPoints } from '../../services/cameraViews';
import { navCamera } from '../../services/navigationMode';
import { useAppStore, type FlyToRequest } from '../../state/useAppStore';
import { env } from '../Environment/environment';
import { busTracker } from '../Transport/busTracker';

/** Default viewing direction: from the south-south-east, about 50° above the horizon. */
const DEFAULT_DIR = new THREE.Vector3(0.22, 0.78, 0.59).normalize();
/** how far past the campus the view may roam: into the surroundings (D28), not to the cloud */
const PAD = 700;
const { minX, maxX, minZ, maxZ } = geography.bounds;
/** Width the side panel covers on md+ screens: md:left-4 (16 px) + md:w-[340px]. Keep in step with SidePanel. */
const PANEL_COVER_PX = 356;
const MD_PX = 768;
const FLIGHT_MS = 1300;
/** navigation view: tilted like a phone's map app, close enough to read the paths */
const NAV_PHI = 0.92;
const NAV_DISTANCE = 240;
/** the position sits below the middle of the screen, so more of the way ahead shows */
const NAV_AHEAD_M = 45;
/** sky view (D37): the eye rises this far over the ground it was looking at, and looks this far ahead */
const SKY_EYE_M = 80;
const SKY_LOOK_M = 400;
const NORMAL_MAX_POLAR = 1.28;

interface Flight { fromT: THREE.Vector3; toT: THREE.Vector3; from: THREE.Spherical; to: THREE.Spherical; start: number }

const sph = new THREE.Spherical();
const offset = new THREE.Vector3();
const aim = new THREE.Vector3();
const fwd = new THREE.Vector3();
const look = new THREE.Vector3();

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Horizontal shift (px) of the view centre, so the scene is centred in the area beside the side panel. */
function desiredShift(width: number) {
  return useAppStore.getState().panelOpen && width >= MD_PX ? PANEL_COVER_PX / 2 : 0;
}

/**
 * Sets the projection for the viewport: field of view (wider on portrait phones) and a
 * horizontal shift of `shift` px that moves the view centre without changing the scale.
 */
function applyProjection(cam: THREE.PerspectiveCamera, vp: Viewport, shift: number) {
  const s = Math.round(shift * 2) / 2;
  const fov = fovFor(vp, CONFIG.camera.fov, CONFIG.camera.minHorizontalFov);
  const fullW = vp.width + 2 * Math.abs(s);
  const aspect = fullW / vp.height;
  const v = cam.view;
  if (s === 0) {
    if (!v?.enabled && cam.aspect === aspect && cam.fov === fov) return;
    cam.fov = fov;
    cam.aspect = aspect;
    cam.clearViewOffset(); // also updates the projection
    return;
  }
  if (v?.enabled && v.fullWidth === fullW && v.fullHeight === vp.height && v.width === vp.width && v.height === vp.height && cam.aspect === aspect && cam.fov === fov) return;
  cam.fov = fov;
  cam.aspect = aspect;
  cam.setViewOffset(fullW, vp.height, s > 0 ? 0 : 2 * Math.abs(s), 0, vp.width, vp.height);
}

/** Screen space covered by panels, read from elements tagged with data-hud. */
function measureInsets(vp: Viewport): Insets {
  const ins: Insets = { top: 0, right: 0, bottom: 8, left: 0 };
  document.querySelectorAll<HTMLElement>('[data-hud]').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const role = el.dataset.hud;
    const wide = r.width > vp.width * 0.6;
    if (role === 'top') ins.top = Math.max(ins.top, r.bottom);
    else if (role === 'panel') {
      if (wide) ins.bottom = Math.max(ins.bottom, vp.height - r.top); // phone bottom sheet
      else ins.left = Math.max(ins.left, r.right);
    } else if (role === 'bottom' && r.top > vp.height / 2) ins.bottom = Math.max(ins.bottom, vp.height - r.top);
    else if (role === 'card' && wide) ins.bottom = Math.max(ins.bottom, vp.height - r.top);
  });
  return ins;
}

/** Vertical centre (in NDC, up positive) of the screen area that panels and cards leave free. */
function freeAreaNdcY(vp: Viewport) {
  const ins = measureInsets(vp);
  const top = ins.top;
  const bottom = vp.height - ins.bottom;
  if (bottom - top < 80) return 0;
  return 1 - (top + bottom) / vp.height;
}

export function CameraRig() {
  const controls = useRef<MapControlsImpl>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const get = useThree((s) => s.get);
  const flyTo = useAppStore((s) => s.flyTo);
  const flight = useRef<Flight | null>(null);
  const shift = useRef(0);
  const started = useRef(false);
  const lastHeading = useRef(NaN);
  const followView = useRef({ at: 0, ndcY: 0 });
  const sky = useRef<{ eye: THREE.Vector3; savedTarget: THREE.Vector3; savedPosition: THREE.Vector3 } | null>(null);

  /** Works out where the camera should go for a request; flies there, or jumps if `instant`. */
  const go = (req: FlyToRequest, instant = false) => {
    const c = controls.current;
    if (!c) return;
    // any other view request ends the sky view
    if (useAppStore.getState().skyLook) useAppStore.getState().setSkyLook(null);
    const { size } = get();
    const vp = { width: size.width, height: size.height };
    // plan with the projection the view will have once any panel animation has finished
    const proj = camera.clone();
    applyProjection(proj, vp, desiredShift(vp.width));

    let toT: THREE.Vector3;
    let dir: THREE.Vector3;
    let distance: number;
    if (req.kind === 'north') {
      toT = c.target.clone();
      const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(c.target));
      s.theta = 0; // camera due south of the target, looking north
      dir = new THREE.Vector3().setFromSpherical(s).normalize();
      distance = s.radius;
    } else if (req.kind === 'point') {
      toT = new THREE.Vector3(...req.target);
      dir = camera.position.clone().sub(c.target).normalize();
      if (dir.y < 0.45) dir.lerp(DEFAULT_DIR, 0.6).normalize();
      distance = req.distance;
    } else {
      const common = {
        camera: proj, points: req.points.map((p) => new THREE.Vector3(...p)), viewport: vp, insets: measureInsets(vp),
        minDistance: req.minDistance, maxDistance: CONFIG.camera.maxDistance,
      };
      if (req.overview) {
        const f = bestOverview({ ...common, baseDir: DEFAULT_DIR });
        ({ target: toT, dir, distance } = f);
      } else {
        dir = camera.position.clone().sub(c.target).normalize();
        if (dir.y < 0.45) dir.lerp(DEFAULT_DIR, 0.6).normalize(); // avoid arriving at a grazing angle
        ({ target: toT, distance } = frameView({ ...common, dir }));
      }
    }

    const to = new THREE.Spherical().setFromVector3(dir.clone().multiplyScalar(distance));
    if (instant) {
      c.target.copy(toT);
      camera.position.copy(toT).add(new THREE.Vector3().setFromSpherical(to));
      c.update();
      return;
    }
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(c.target));
    // turn the short way round
    while (to.theta - from.theta > Math.PI) to.theta -= 2 * Math.PI;
    while (to.theta - from.theta < -Math.PI) to.theta += 2 * Math.PI;
    flight.current = { fromT: c.target.clone(), toT, from, to, start: performance.now() };
  };
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    if (!flyTo) return;
    // wait a frame so panels opened or closed by the same action have been laid out
    const id = requestAnimationFrame(() => goRef.current(flyTo));
    return () => cancelAnimationFrame(id);
  }, [flyTo]);

  useFrame(({ size, scene }, dt) => {
    const c = controls.current;
    if (!c) return;
    const vp = { width: size.width, height: size.height };

    // keep the view centred in the area beside the side panel (animated when the panel toggles)
    const want = desiredShift(vp.width);
    shift.current = Math.abs(want - shift.current) < 0.5 ? want : shift.current + (want - shift.current) * Math.min(1, dt * 9);
    applyProjection(camera, vp, shift.current);

    if (!started.current) {
      started.current = true;
      shift.current = want;
      applyProjection(camera, vp, want);
      goRef.current({ kind: 'fit', points: areaViewPoints('all'), overview: true, minDistance: 150, nonce: 0 }, true);
    }

    const f = flight.current;
    if (f) {
      const t = Math.min(1, (performance.now() - f.start) / FLIGHT_MS);
      const k = ease(t);
      c.target.lerpVectors(f.fromT, f.toT, k);
      sph.set(
        THREE.MathUtils.lerp(f.from.radius, f.to.radius, k),
        THREE.MathUtils.lerp(f.from.phi, f.to.phi, k),
        THREE.MathUtils.lerp(f.from.theta, f.to.theta, k),
      );
      camera.position.copy(c.target).add(offset.setFromSpherical(sph));
      if (t >= 1) flight.current = null;
      c.update();
    }
    const st = useAppStore.getState();
    // sky view (D37): rise a little over where the view was, turn to the sun or the moon and
    // follow it across the sky; the map can't be dragged meanwhile
    if (st.skyLook && !flight.current) {
      if (!sky.current) {
        const t = c.target;
        sky.current = { eye: new THREE.Vector3(t.x, terrain.heightAt(t.x, t.z) + SKY_EYE_M, t.z), savedTarget: t.clone(), savedPosition: camera.position.clone() };
      }
      look.copy(st.skyLook === 'sun' ? env.sunDir : env.moonDir);
      // once it has set, keep looking at the horizon where it went down
      if (look.y < 0.04) look.setY(0.04).normalize();
      const k = Math.min(1, dt * 1.8);
      camera.position.lerp(sky.current.eye, k);
      aim.copy(sky.current.eye).addScaledVector(look, SKY_LOOK_M);
      c.target.lerp(aim, k);
      c.update();
    } else if (!st.skyLook && sky.current) {
      // back to the map view the visitor left, unless another request is already flying somewhere
      const s = sky.current;
      sky.current = null;
      if (!flight.current) {
        const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(c.target));
        const to = new THREE.Spherical().setFromVector3(s.savedPosition.clone().sub(s.savedTarget));
        while (to.theta - from.theta > Math.PI) to.theta -= 2 * Math.PI;
        while (to.theta - from.theta < -Math.PI) to.theta += 2 * Math.PI;
        flight.current = { fromT: c.target.clone(), toT: s.savedTarget, from, to, start: performance.now() };
      }
    }
    c.enabled = !st.skyLook;
    c.maxPolarAngle = st.skyLook || flight.current || sky.current ? Math.PI - 0.02 : NORMAL_MAX_POLAR;
    // follow the selected bus: the target glides after it, the user can still turn and zoom
    if (st.followBus && st.selectedBusId && !flight.current) {
      const p = busTracker.poses.get(st.selectedBusId);
      if (p) {
        const now = performance.now();
        if (now - followView.current.at > 500) followView.current = { at: now, ndcY: freeAreaNdcY(vp) };
        offset.copy(camera.position).sub(c.target);
        // keep the bus in the middle of the area the panels leave free (above the bus card on phones):
        // move the target along the ground, away from the camera's view, so the bus shows higher up
        aim.copy(p);
        const r = offset.length();
        const elev = Math.asin(THREE.MathUtils.clamp(offset.y / r, 0.1, 1));
        const ndcY = followView.current.ndcY;
        if (ndcY !== 0) {
          fwd.set(-offset.x, 0, -offset.z).normalize();
          aim.addScaledVector(fwd, -(ndcY * r * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / Math.sin(elev));
        }
        c.target.lerp(aim, Math.min(1, dt * 4));
        camera.position.copy(c.target).add(offset);
        c.update();
      }
    }
    // navigation: follow "my location" heading-up (the route ahead points up the screen), tilted
    if (st.navActive && st.followMe && st.myFix && !flight.current) {
      const [mx, mz] = st.myFix.xz;
      const b = navCamera.bearing;
      const rad = THREE.MathUtils.degToRad(b ?? 0);
      const ahead = b === null ? 0 : NAV_AHEAD_M;
      aim.set(mx + Math.sin(rad) * ahead, terrain.heightAt(mx, mz), mz - Math.cos(rad) * ahead);
      const k = Math.min(1, dt * 2.5);
      c.target.lerp(aim, k);
      sph.setFromVector3(offset.copy(camera.position).sub(c.target));
      if (b !== null) {
        // looking along bearing b means the camera sits behind, at theta = -b
        const want = -rad;
        const d = Math.atan2(Math.sin(want - sph.theta), Math.cos(want - sph.theta));
        sph.theta += d * k;
      }
      sph.phi += (NAV_PHI - sph.phi) * k;
      sph.radius += (NAV_DISTANCE - sph.radius) * k;
      camera.position.copy(c.target).add(offset.setFromSpherical(sph));
      c.update();
    }
    // follow "my location": the target glides to it; moving the map stops following
    if (!st.navActive && st.followMe && st.myFix && !flight.current) {
      const [mx, mz] = st.myFix.xz;
      aim.set(mx, terrain.heightAt(mx, mz), mz);
      if (c.target.distanceToSquared(aim) > 0.01) {
        offset.copy(camera.position).sub(c.target);
        c.target.lerp(aim, Math.min(1, dt * 3));
        camera.position.copy(c.target).add(offset);
        c.update();
      }
    }
    // keep the view centred on the campus
    c.target.x = THREE.MathUtils.clamp(c.target.x, minX - PAD, maxX + PAD);
    c.target.z = THREE.MathUtils.clamp(c.target.z, minZ - PAD, maxZ + PAD);

    // compass: screen angle of north, as a CSS variable the compass needle reads
    offset.copy(camera.position).sub(c.target);
    const heading = THREE.MathUtils.radToDeg(Math.atan2(offset.x, offset.z));
    // written as "not within 0.2°" so the first frame (lastHeading NaN) sets it too
    if (!(Math.abs(heading - lastHeading.current) <= 0.2)) {
      lastHeading.current = heading;
      document.documentElement.style.setProperty('--wf-heading', `${heading.toFixed(1)}deg`);
    }

    // haze scales with the view, so distant terrain fades but the campus itself stays clear
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      const d = camera.position.distanceTo(c.target);
      fog.near = d * 1.15 + 250;
      fog.far = d * 2.8 + 1400;
    }
  });

  return (
    <MapControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      minDistance={CONFIG.camera.minDistance}
      maxDistance={CONFIG.camera.maxDistance}
      maxPolarAngle={NORMAL_MAX_POLAR}
      minPolarAngle={0.12}
      zoomToCursor
      onStart={() => {
        flight.current = null;
        if (useAppStore.getState().followMe) useAppStore.getState().setFollowMe(false);
      }}
    />
  );
}
