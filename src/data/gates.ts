import type { GateFeature } from '../types/geography';

export type GateNameSource = 'OWNER' | 'OSM_NAME';

export interface GateEntry {
  nameEn: string;
  nameZh: string;
  nameSource: GateNameSource;
  note: string;
}

/**
 * Names for OSM gate nodes (keyed by OSM id), like the building catalogue. See SOURCE_AUDIT D29.
 * Gates not listed keep their OSM tags; only named gates become places and map labels.
 */
export const GATE_CATALOG: Record<string, GateEntry> = {
  'node/6861210166': {
    nameEn: 'East Gate', nameZh: '东门', nameSource: 'OWNER',
    note: 'Owner, 2026-12-06: "the east gate is in between liwen hall and the conference complex but it is closer to the road". The official campus map (May 2026) draws 东门 East Gate at the same place, on the road east of Liwen Hall. This OSM gate (barrier=gate, unnamed in OSM) is the one there.',
  },
  // OSM names these two 北门 / 南门. They are the School of Music's own gates, not the North Gate
  // of the official map (Upper Campus), so the area is added to the name (C15).
  'node/14114486461': {
    nameEn: 'School of Music North Gate', nameZh: '音乐学院北门', nameSource: 'OSM_NAME',
    note: 'OSM: name=北门, name:en=North Gate, inside the Middle Campus (School of Music) outline.',
  },
  'node/14114486440': {
    nameEn: 'School of Music South Gate', nameZh: '音乐学院南门', nameSource: 'OSM_NAME',
    note: 'OSM: name=南门, name:en=South Gate, inside the Middle Campus (School of Music) outline.',
  },
};

/** The OSM gates with the catalogue's names applied. */
export function namedGates(gates: readonly GateFeature[]): GateFeature[] {
  return gates.map((g) => {
    const c = GATE_CATALOG[g.osmId];
    return c ? { ...g, name: c.nameZh, nameEn: c.nameEn } : g;
  });
}

export const isNamedGate = (g: GateFeature) => Boolean(g.nameEn || g.name);
