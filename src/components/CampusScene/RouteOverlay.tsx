import { Html, Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { terrain } from '../../data/campus';
import { LINES } from '../../data/transport/routes';
import { routeEnds, routeLegs } from '../../services/routeView';
import { useAppStore } from '../../state/useAppStore';
import type { XZ } from '../../types/geography';
import { densify } from '../../utils/geometry2d';

/** violet: no shuttle line uses it (Lines 1 and 1-Support are blue, 2 orange, 3 green) */
const WALK_COLOUR = '#7c3aed';
/** above the shuttle route lines (1.4 m) and the path ribbons */
const LIFT = 2.2;
const toWorld = (pts: XZ[]) => densify(pts, 5).map(([x, z]) => new THREE.Vector3(x, terrain.heightAt(x, z) + LIFT, z));

type LineRef = { material: { dashOffset: number } } | null;

/** Dashes that run along a walking stretch in the walking direction. */
function MarchingDashes({ points }: { points: THREE.Vector3[] }) {
  const ref = useRef<LineRef>(null);
  const reduced = useAppStore((s) => s.reducedMotion);
  useFrame((_, dt) => {
    if (!reduced && ref.current) ref.current.material.dashOffset -= Math.min(dt, 0.1) * 9;
  });
  return (
    <Line
      ref={ref as never}
      points={points}
      color="#ffffff"
      lineWidth={2}
      dashed
      dashSize={4}
      gapSize={10}
      transparent
      opacity={0.95}
      depthWrite={false}
      renderOrder={7}
    />
  );
}

/** Above the stop markers (28-25) and bus badges, below a selected bus (29, drawn earlier). */
function Pin({ at, label, colour }: { at: XZ; label: string; colour: string }) {
  const [x, z] = at;
  return (
    <Html position={[x, terrain.heightAt(x, z) + LIFT, z]} center zIndexRange={[29, 29]} style={{ pointerEvents: 'none' }}>
      <div
        className="grid size-7 -translate-y-3 place-items-center rounded-full border-2 border-white text-xs font-bold text-white shadow-lg"
        style={{ backgroundColor: colour }}
        aria-hidden
      >
        {label}
      </div>
    </Html>
  );
}

/** The chosen route of the Directions panel, drawn on the map. */
export function RouteOverlay() {
  const plan = useAppStore((s) => s.routePlan);
  const choice = useAppStore((s) => s.routeChoice);
  // from "my location", the blue dot marks the start
  const fromMe = useAppStore((s) => s.routeFromId === 'me');

  const drawn = useMemo(() => {
    if (!plan) return null;
    const legs = routeLegs(plan, choice).filter((l) => l.points.length > 1).map((l) => ({ ...l, world: toWorld(l.points) }));
    return { legs, ends: routeEnds(plan, choice) };
  }, [plan, choice]);

  if (!drawn) return null;
  return (
    <group name="route-overlay">
      {drawn.legs.map((l, i) => {
        if (l.kind === 'unmapped') {
          return <Line key={i} points={l.world} color={WALK_COLOUR} lineWidth={3} dashed dashSize={2} gapSize={2} transparent opacity={0.85} depthWrite={false} renderOrder={6} />;
        }
        const colour = l.kind === 'ride' && l.lineId ? LINES[l.lineId].colour : WALK_COLOUR;
        return (
          <group key={i}>
            <Line points={l.world} color="#ffffff" lineWidth={l.kind === 'ride' ? 11 : 9} transparent opacity={0.9} depthWrite={false} renderOrder={5} />
            {/* transparent too, so it is drawn after its casing in the same pass */}
            <Line points={l.world} color={colour} lineWidth={l.kind === 'ride' ? 7 : 5.5} transparent opacity={1} depthWrite={false} renderOrder={6} />
            {l.kind === 'walk' && <MarchingDashes points={l.world} />}
          </group>
        );
      })}
      {drawn.legs.filter((l) => l.kind === 'ride').map((l, i) => (
        <group key={`ride-${i}`}>
          <Pin at={l.points[0]} label={LINES[l.lineId!].short} colour={LINES[l.lineId!].colour} />
          <Pin at={l.points[l.points.length - 1]} label={LINES[l.lineId!].short} colour={LINES[l.lineId!].colour} />
        </group>
      ))}
      {drawn.ends && (
        <>
          {!fromMe && <Pin at={drawn.ends[0]} label="A" colour="#059669" />}
          <Pin at={drawn.ends[1]} label="B" colour="#e11d48" />
        </>
      )}
    </group>
  );
}
