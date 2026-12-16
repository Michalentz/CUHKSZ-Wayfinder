import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { terrain } from '../../data/campus';
import { network } from '../../data/transport/network';
import { LINES, MAP_LINES } from '../../data/transport/routes';
import { MAP_SLOT, ROUTE_SPANS } from '../../services/lineInfo';
import { offsetPolyline, samplers } from '../../services/pathGeometry';
import { densify } from '../../utils/geometry2d';
import { useAppStore } from '../../state/useAppStore';

const LIFT = 1.4; // metres above the ground, clear of the road surface
const WIDTH_PX = 3.5;
const GAP_PX = 1.2;
/** zoom bands: the line spacing is recomputed when metres-per-pixel changes by this factor */
const BAND = 1.3;

/**
 * Shuttle routes drawn on the roads, metro-map style: lines sharing a road run side by side.
 * Spacing is in screen pixels, so the bundle stays readable from the whole-campus view down to
 * street level. Both directions of a line use the same slot, so on two-way roads they coincide
 * and only one-way loops (roundabouts) show the two directions apart. They can be switched off
 * in the shuttle panel (on by default); a line picked with "Show on map" is still drawn.
 */
export function RouteLines() {
  const highlighted = useAppStore((s) => s.highlightedLine);
  const show = useAppStore((s) => s.showRouteLines);
  const [band, setBand] = useState(0);
  const bandRef = useRef(0);

  useFrame(({ camera, size, controls }) => {
    const target = (controls as unknown as { target?: THREE.Vector3 } | null)?.target;
    const d = target ? camera.position.distanceTo(target) : camera.position.length();
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 38;
    const mpp = (2 * d * Math.tan(THREE.MathUtils.degToRad(fov / 2))) / Math.max(1, size.height);
    const b = Math.round(Math.log(mpp) / Math.log(BAND));
    if (b !== bandRef.current) {
      bandRef.current = b;
      setBand(b);
    }
  });

  const mpp = Math.pow(BAND, band);
  const lines = useMemo(() => {
    const spacing = Math.max(1.2, (WIDTH_PX + GAP_PX) * mpp);
    const centre = (MAP_LINES.length - 1) / 2;
    return ROUTE_SPANS.map((span) => {
      const own = span.path.startsWith('l2'); // Line 2's own road: no other line to share with
      const slot = own ? 0 : (MAP_SLOT[span.lineId] ?? 0) - centre;
      const sign = network.paths[span.path].direction === 'down' ? 1 : -1;
      const pts = offsetPolyline(densify(samplers[span.path].slice(span.s0, span.s1), 6), sign * slot * spacing);
      return {
        key: `${span.lineId}-${span.path}`,
        lineId: span.lineId,
        points: pts.map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z) + LIFT, z)),
      };
    });
  }, [mpp]);

  return (
    <group name="route-lines">
      {lines.map((l) => {
        // switched off: only a line picked with "Show on map" is drawn
        if (!show && highlighted !== l.lineId) return null;
        const line = LINES[l.lineId];
        const dim = highlighted !== null && highlighted !== l.lineId;
        const on = highlighted === l.lineId;
        return (
          <Line
            key={l.key}
            points={l.points}
            color={line.colour}
            lineWidth={on ? WIDTH_PX + 2 : WIDTH_PX}
            dashed={line.dashed}
            dashSize={Math.max(3, 9 * mpp)}
            gapSize={Math.max(2, 6 * mpp)}
            transparent
            opacity={dim ? 0.18 : 0.95}
            depthWrite={false}
            renderOrder={on ? 3 : 2}
          />
        );
      })}
    </group>
  );
}
