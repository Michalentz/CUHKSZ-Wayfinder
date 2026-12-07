import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { CONFIG } from '../../config';
import { useAppStore } from '../../state/useAppStore';
import { BuildingLabels } from '../Buildings/BuildingLabels';
import { BuildingDetails } from '../Buildings/BuildingDetails';
import { Buildings, CampusStructures } from '../Buildings/Buildings';
import { Birds } from '../Environment/Birds';
import { Clouds } from '../Environment/Clouds';
import { EnvironmentController, Sky } from '../Environment/Sky';
import { StreetLights } from '../Environment/StreetLights';
import { Nature } from '../Environment/Nature';
import { SunMoon } from '../Environment/SunMoon';
import { Trees } from '../Environment/Trees';
import { WindStreaks } from '../Environment/WindStreaks';
import { Buses } from '../Transport/Buses';
import { RouteLines } from '../Transport/RouteLines';
import { Traffic } from './Traffic';
import { StopMarkers } from '../Transport/StopMarkers';
import { CameraRig } from './CameraRig';
import { Ground } from './Ground';
import { Lighting } from './Lighting';
import { MyLocationMarker } from './MyLocationMarker';
import { OffCampusBuildings } from './OffCampusBuildings';
import { OffCampusTrees } from './OffCampusTrees';
import { RouteOverlay } from './RouteOverlay';
import { Surroundings } from './Surroundings';

const isSmallScreen = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 700;
/** phones draw this share of the trees round the campus, to keep their frame rate */
const PHONE_TREE_SHARE = 0.6;
/** sharp on high-density screens, within limits; PerformanceMonitor drops to 1 if frames suffer */
const BEST_DPR = typeof window === 'undefined' ? 1.5 : Math.min(window.devicePixelRatio || 1, isSmallScreen ? 1.5 : 2);

/**
 * Mounts its children after the first frame. drei <Html> elements mounted in the same commit as
 * the canvas can lose their content when the event layer connects (the first one stayed empty),
 * so the DOM-overlay layers wait one frame.
 */
function AfterFirstFrame({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useFrame(() => {
    if (!ready) setReady(true);
  });
  return ready ? children : null;
}

export function CampusScene() {
  const [dpr, setDpr] = useState(BEST_DPR);
  const clearSelection = useAppStore((s) => s.clearSelection);
  const down = useRef<{ x: number; y: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // The canvas wrapper clips its overflow but can still be scrolled, for example when a label or
  // badge that is off-screen is focused or scrolled into view; that would slide the scene away.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const pin = (e: Event) => {
      const t = e.target as HTMLElement;
      if (t !== el && !el.contains(t)) return;
      if (t.scrollLeft || t.scrollTop) t.scrollTo(0, 0);
    };
    el.addEventListener('scroll', pin, true);
    return () => el.removeEventListener('scroll', pin, true);
  }, []);

  return (
    <div
      ref={root}
      className="absolute inset-0 touch-none"
      onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY }; }}
    >
      <Canvas
        shadows="percentage"
        dpr={dpr}
        camera={{ fov: CONFIG.camera.fov, near: 2, far: 9000, position: [400, 1600, 1200] }}
        // Neutral tone mapping keeps the pastel base colours true
        gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }}
        onPointerMissed={(e) => {
          const d = down.current;
          if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) clearSelection();
        }}
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(BEST_DPR)} />
        <fog attach="fog" args={['#cfe6f5', 2200, 5200]} />
        <EnvironmentController />
        <Sky />
        <SunMoon />
        <Lighting shadowMapSize={isSmallScreen ? 1024 : 2048} />
        <Surroundings />
        <Ground />
        <Buildings />
        <CampusStructures />
        <BuildingDetails />
        <Trees />
        <StreetLights />
        <Clouds />
        <Birds />
        <RouteLines />
        <AfterFirstFrame>
          <OffCampusBuildings />
          <OffCampusTrees share={isSmallScreen ? PHONE_TREE_SHARE : 1} />
          <Traffic />
          <Nature />
          <WindStreaks />
          <StopMarkers />
          <Buses />
          <BuildingLabels />
          <RouteOverlay />
          <MyLocationMarker />
        </AfterFirstFrame>
        <CameraRig />
      </Canvas>
    </div>
  );
}
