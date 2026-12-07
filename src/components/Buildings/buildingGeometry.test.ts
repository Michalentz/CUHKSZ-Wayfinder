import { describe, expect, it } from 'vitest';
import type { TerrainSampler } from '../../services/terrain';
import { createBlocksGeometry } from './buildingGeometry';

const flat: TerrainSampler = { heightAt: () => 0 } as unknown as TerrainSampler;
const square = (x: number): [number, number][] => [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]];

describe('building blocks (D41)', () => {
  it('merge into one geometry with roofs first, then walls', () => {
    const g = createBlocksGeometry(
      [{ centroid: [5, 5], tintId: 'a', blocks: [
        { footprint: square(0), holes: [], baseM: 0, topM: 20 },
        { footprint: square(10), holes: [], baseM: 6, topM: 9, kind: 'corridor' },
      ] }],
      flat,
    );
    expect(g.groups.map((x) => x.materialIndex)).toEqual([0, 1]);
    expect(g.groups[0].start).toBe(0);
    expect(g.groups[1].start).toBe(g.groups[0].count);
    expect(g.groups[0].count + g.groups[1].count).toBe(g.getAttribute('position').count);
    for (const name of ['normal', 'uv', 'aGround', 'color']) expect(g.getAttribute(name).count).toBe(g.getAttribute('position').count);
  });

  it('start a raised block at its base, and sink one on the ground below it', () => {
    const lift = createBlocksGeometry([{ centroid: [5, 5], tintId: 'a', blocks: [{ footprint: square(0), holes: [], baseM: 6, topM: 9 }] }], flat);
    const ground = createBlocksGeometry([{ centroid: [5, 5], tintId: 'a', blocks: [{ footprint: square(0), holes: [], baseM: 0, topM: 9 }] }], flat);
    lift.computeBoundingBox();
    ground.computeBoundingBox();
    expect(lift.boundingBox!.min.y).toBeCloseTo(6, 5);
    expect(lift.boundingBox!.max.y).toBeCloseTo(9, 5);
    expect(ground.boundingBox!.min.y).toBeCloseTo(-1.5, 5);
  });
});
