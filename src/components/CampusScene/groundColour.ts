import { surroundings } from '../../data/geography/surroundings';
import { createCoverSampler } from '../../services/surroundings';

const cover = createCoverSampler(surroundings.cover);
/** hill tops: a deeper, cooler green */
const HIGH: [number, number, number] = [0.40, 0.61, 0.40];

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Ground colour outside the campus outlines, from the OSM land cover, darker on the hills. Shared by
 * the campus ground and the surroundings so the two meshes meet without a seam.
 */
export function offCampusColour(x: number, z: number, h: number, out: [number, number, number] = [0, 0, 0]) {
  cover.colourAt(x, z, out);
  const k = 0.6 * smoothstep(30, 110, h);
  for (let i = 0; i < 3; i++) out[i] += (HIGH[i] - out[i]) * k;
  return out;
}
