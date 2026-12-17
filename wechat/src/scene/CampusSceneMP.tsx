import { useFrame } from '@react-three/fiber';
import { useState, type ReactNode } from 'react';
import { BuildingDetails } from '../../../src/components/Buildings/BuildingDetails';
import { BuildingLabels } from '../../../src/components/Buildings/BuildingLabels';
import { Buildings, CampusStructures } from '../../../src/components/Buildings/Buildings';
import { CameraRig } from '../../../src/components/CampusScene/CameraRig';
import { Ground } from '../../../src/components/CampusScene/Ground';
import { Lighting } from '../../../src/components/CampusScene/Lighting';
import { MyLocationMarker } from '../../../src/components/CampusScene/MyLocationMarker';
import { OffCampusBuildings } from '../../../src/components/CampusScene/OffCampusBuildings';
import { OffCampusTrees } from '../../../src/components/CampusScene/OffCampusTrees';
import { RouteOverlay } from '../../../src/components/CampusScene/RouteOverlay';
import { Surroundings } from '../../../src/components/CampusScene/Surroundings';
import { Traffic } from '../../../src/components/CampusScene/Traffic';
import { Birds } from '../../../src/components/Environment/Birds';
import { Clouds } from '../../../src/components/Environment/Clouds';
import { Nature } from '../../../src/components/Environment/Nature';
import { EnvironmentController, Sky } from '../../../src/components/Environment/Sky';
import { StreetLights } from '../../../src/components/Environment/StreetLights';
import { SunMoon } from '../../../src/components/Environment/SunMoon';
import { Trees } from '../../../src/components/Environment/Trees';
import { WindStreaks } from '../../../src/components/Environment/WindStreaks';
import { Buses } from '../../../src/components/Transport/Buses';
import { RouteLines } from '../../../src/components/Transport/RouteLines';
import { StopMarkers } from '../../../src/components/Transport/StopMarkers';

/** Mounts its children after the first frame, so the first frame comes quickly (as the website). */
function AfterFirstFrame({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useFrame(() => {
    if (!ready) setReady(true);
  });
  return ready ? children : null;
}

/**
 * The website's scene (src/components/CampusScene/CampusScene.tsx) without its DOM wrapper:
 * the same components in the same order. The Mini Program's runtime gives it the canvas, the
 * size, the camera and the shadows instead of <Canvas>.
 */
export function CampusSceneMP({ treeShare, shadowMapSize }: { treeShare: number; shadowMapSize: number }) {
  return (
    <>
      <fog attach="fog" args={['#cfe6f5', 2200, 5200]} />
      <EnvironmentController />
      <Sky />
      <SunMoon />
      <Lighting shadowMapSize={shadowMapSize} />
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
        <OffCampusTrees share={treeShare} />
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
    </>
  );
}
