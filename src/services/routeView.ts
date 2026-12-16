import { terrain } from '../data/campus';
import type { XZ } from '../types/geography';
import type { WalkPath } from '../types/navigation';
import type { LineId } from '../types/transport';
import type { ViewPoint } from './cameraViews';
import type { BusOption, TripPlan } from './tripPlanner';

/** One stretch of a chosen route as drawn on the map. */
export interface RouteLeg {
  kind: 'walk' | 'unmapped' | 'ride';
  points: XZ[];
  lineId?: LineId;
}

/** The chosen option of a plan: walking all the way (-1) or bus option k. */
export function chosenOption(plan: TripPlan, choice: number): BusOption | null {
  return choice >= 0 ? plan.buses[choice] ?? null : null;
}

function walkLegs(w: WalkPath): RouteLeg[] {
  const out: RouteLeg[] = [];
  for (const p of w.pieces) {
    const kind = p.kind === 'connector' ? 'unmapped' : 'walk';
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.points.push(...p.points.slice(1));
    else out.push({ kind, points: [...p.points] });
  }
  return out;
}

export function routeLegs(plan: TripPlan, choice: number): RouteLeg[] {
  const bus = chosenOption(plan, choice);
  if (bus) return [...walkLegs(bus.walkTo), { kind: 'ride', points: bus.ridePoints, lineId: bus.lineId }, ...walkLegs(bus.walkFrom)];
  return plan.walk ? walkLegs(plan.walk) : [];
}

/** Start and end of the chosen route. */
export function routeEnds(plan: TripPlan, choice: number): [XZ, XZ] | null {
  const legs = routeLegs(plan, choice);
  if (!legs.length) return null;
  const first = legs[0].points[0];
  const lastLeg = legs[legs.length - 1];
  return [first, lastLeg.points[lastLeg.points.length - 1]];
}

/**
 * Points the camera must keep in view to show the chosen route: the route itself, and its
 * bounding box widened by 8 % and 25 m each side, so the ends and their pins are not at the edge.
 */
export function routeViewPoints(plan: TripPlan, choice: number): ViewPoint[] {
  const pts = routeLegs(plan, choice).flatMap((l) => l.points);
  if (!pts.length) return [];
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const mx = (x1 - x0) * 0.08 + 25;
  const mz = (z1 - z0) * 0.08 + 25;
  const box: XZ[] = [[x0 - mx, z0 - mz], [x1 + mx, z0 - mz], [x1 + mx, z1 + mz], [x0 - mx, z1 + mz]];
  return [...pts, ...box].map(([x, z]) => [x, terrain.heightAt(x, z), z] as ViewPoint);
}

/**
 * During navigation the choice of buses follows the clock (owner, Prompt 21): plan again while
 * walking, and once a chosen bus has left its stop, but not while you are on your way to a chosen
 * bus or waiting for it, so its departure does not change under you.
 */
export function clockReplanDue(plan: TripPlan, choice: number, now: number): boolean {
  const bus = chosenOption(plan, choice);
  return !bus || bus.boardAt < now;
}
