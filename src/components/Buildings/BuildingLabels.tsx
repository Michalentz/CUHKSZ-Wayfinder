import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { campusBuildings, terrain } from '../../data/campus';
import { geography } from '../../data/geography';
import { isNamedGate, namedGates } from '../../data/gates';
import { AREA_LABEL, AREA_SHORT } from '../../i18n/strings';
import { STOP_MARKERS } from '../../services/stopMarkers';
import { useAppStore } from '../../state/useAppStore';
import { labelPoint } from '../../utils/geometry2d';
import { buildingTopY } from './Buildings';

interface LabelDef {
  key: string;
  position: [number, number, number];
  en: string;
  zh?: string;
  /** short English name for narrow screens (area labels) */
  shortEn?: string;
  /** visible while the camera is closer than this (metres) */
  maxDistance: number;
  kind: 'building' | 'area' | 'gate';
  buildingId?: string;
}

const LANDMARK_DISTANCE = 1250;
const MINOR_DISTANCE = 420;

const buildingLabels: LabelDef[] = campusBuildings
  .filter((b) => b.nameSource !== 'UNNAMED')
  .map((b) => ({
    key: b.id,
    position: [b.centroid[0], (buildingTopY.get(b.id) ?? 0) + 5, b.centroid[1]],
    en: b.nameEn,
    zh: b.nameZh,
    maxDistance: b.landmark ? LANDMARK_DISTANCE : MINOR_DISTANCE,
    kind: 'building',
    buildingId: b.id,
  }));

// area names sit well inside each campus and away from the shuttle stop badges
const stopPoints = STOP_MARKERS.map((m) => m.position);
const areaLabels: LabelDef[] = geography.campusAreas.map((a) => {
  const [cx, cz] = labelPoint(a.polygon, stopPoints);
  return { key: `area-${a.id}`, position: [cx, terrain.heightAt(cx, cz) + 90, cz], en: AREA_LABEL[a.id].en, zh: AREA_LABEL[a.id].zh, shortEn: AREA_SHORT[a.id].en, maxDistance: 99999, kind: 'area' };
});

const GATE_DISTANCE = 900;
const gateLabels: LabelDef[] = namedGates(geography.gates)
  .filter(isNamedGate)
  .map((g) => ({
    key: g.osmId,
    position: [g.position[0], terrain.heightAt(g.position[0], g.position[1]) + 6, g.position[1]],
    en: g.nameEn ?? g.name ?? '',
    zh: g.name ?? undefined,
    maxDistance: GATE_DISTANCE,
    kind: 'gate',
  }));

const ALL = [...areaLabels, ...gateLabels, ...buildingLabels];
const tmp = new THREE.Vector3();

export function BuildingLabels() {
  const lang = useAppStore((s) => s.language);
  const selectedId = useAppStore((s) => s.selectedBuildingId);
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useFrame(({ camera }) => {
    ALL.forEach((l, i) => {
      const el = refs.current[i];
      if (!el) return;
      const d = camera.position.distanceTo(tmp.set(...l.position));
      let visible: boolean;
      if (l.kind === 'area') visible = d > 900; // area names only when zoomed out
      else visible = l.buildingId === selectedId || d < l.maxDistance;
      const v = visible ? '1' : '0';
      if (el.style.opacity !== v) {
        el.style.opacity = v;
        el.style.visibility = visible ? 'visible' : 'hidden';
      }
    });
  });

  return (
    <group name="labels">
      {ALL.map((l, i) => {
        const primary = lang === 'zh' ? l.zh ?? l.en : l.en;
        const selected = l.buildingId != null && l.buildingId === selectedId;
        return (
          <Html key={l.key} position={l.position} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
            <div
              ref={(el) => { refs.current[i] = el; }}
              className={
                l.kind === 'area'
                  ? 'label-area'
                  : l.kind === 'gate'
                    ? 'label-building label-gate'
                    : selected
                    ? 'label-building label-selected'
                    : 'label-building'
              }
              style={{ opacity: 0, visibility: 'hidden' }}
            >
              {l.kind === 'area' ? (
                <>
                  {/* short form on phones, where the three area labels can sit close together */}
                  <span className="sm:hidden">{lang === 'zh' ? primary : l.shortEn}</span>
                  <span className="hidden sm:inline">{primary}</span>
                  {lang === 'en' && l.zh ? <span className="label-sub"> {l.zh}</span> : null}
                </>
              ) : primary}
            </div>
          </Html>
        );
      })}
    </group>
  );
}
