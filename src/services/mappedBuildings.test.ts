import { describe, expect, it } from 'vitest';
import type { MappedBuildingRecord } from '../types/buildings';
import { blocksFromParts, ringAreaCentroid, ringOf, structuresFrom } from './mappedBuildings';

const square = [0, 0, 10, 0, 10, 10, 0, 10];

describe('mapped buildings (D40, D41)', () => {
  it('read flat rings as points', () => {
    expect(ringOf(square)).toEqual([[0, 0], [10, 0], [10, 10], [0, 10]]);
  });

  it('measure area and centroid either way round', () => {
    const a = ringAreaCentroid(ringOf(square));
    const b = ringAreaCentroid(ringOf(square).reverse());
    expect(a.area).toBeCloseTo(100);
    expect(b.area).toBeCloseTo(100);
    expect(a.centroid[0]).toBeCloseTo(5);
    expect(b.centroid[1]).toBeCloseTo(5);
  });

  it('give a HOST piece the building\'s own height, and parts their own', () => {
    const recs: MappedBuildingRecord[] = [
      { id: 'way/1', f: 'O', s: 'L', t: 30, b: 12, p: square },
      { id: 'way/2', f: 'O', s: 'H', t: 9, b: 6, k: 'corridor', p: square },
      { id: 'way/0', f: 'O', s: 'HOST', host: true, p: square },
    ];
    const blocks = blocksFromParts(recs, 20);
    expect(blocks.map((k) => [k.baseM, k.topM, k.kind])).toEqual([[12, 30, undefined], [6, 9, 'corridor'], [0, 20, undefined]]);
  });

  it('make each structure one block at its height', () => {
    const [s] = structuresFrom([{ id: 'eabd/x', f: 'E', s: 'C', t: 7.5, p: square }]);
    expect(s.areaM2).toBe(100);
    expect(s.heightM).toBe(7.5);
    expect(s.blocks).toHaveLength(1);
    expect(s.blocks[0].baseM).toBe(0);
  });
});
