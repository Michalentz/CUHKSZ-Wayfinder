import * as THREE from 'three';
import type { BuildingCategory } from '../../types/buildings';
import { seededRandom } from '../../utils/geometry2d';
import { roofTexture } from '../Environment/textures';

type WindowStyle = 'ribbon' | 'curtain' | 'pair' | 'punched';

/** Pastel wall / roof / window colours and a window style per category (semi-cartoon palette). */
export const CATEGORY_STYLE: Record<BuildingCategory, { wall: string; roof: string; window: string; style: WindowStyle }> = {
  teaching: { wall: '#f3e8d2', roof: '#cbbd9f', window: '#7fa6c6', style: 'ribbon' },
  college: { wall: '#f6d9c6', roof: '#cf9f86', window: '#86a9c9', style: 'pair' },
  residence: { wall: '#e6eedd', roof: '#adc09b', window: '#86a7c0', style: 'pair' },
  library: { wall: '#e0e7f5', roof: '#9fadd0', window: '#6f93c8', style: 'curtain' },
  admin: { wall: '#ebe4f4', roof: '#b5a6d0', window: '#8199c6', style: 'punched' },
  sports: { wall: '#e2f0f3', roof: '#93c0cd', window: '#73a6bb', style: 'curtain' },
  research: { wall: '#e4ebf1', roof: '#9db0bf', window: '#7195b6', style: 'ribbon' },
  music: { wall: '#f7f3ea', roof: '#dacbb0', window: '#91adc8', style: 'punched' },
  service: { wall: '#faecd0', roof: '#d9bc84', window: '#87a6c1', style: 'punched' },
  other: { wall: '#ece8e1', roof: '#bfb6a9', window: '#8ca1b4', style: 'punched' },
};

/** One window bay is 4.2 m wide, one storey 3.8 m (UVs of the walls are in metres). */
const BAY_M = 4.2;
const STOREY_M = 3.8;
/** day facade: 4 bays × 2 storeys; night map: 8 × 8, so lit windows don't repeat closely */
const DAY_BAYS = 4;
const DAY_STOREYS = 2;
const NIGHT_BAYS = 8;
const NIGHT_STOREYS = 8;

interface Rect { x: number; y: number; w: number; h: number }

/** Glass panes in one bay (canvas pixels, y down = top of the storey first). */
function panes(style: WindowStyle, c: Rect): Rect[] {
  const { x, y, w, h } = c;
  switch (style) {
    case 'ribbon':
      return [0, 1, 2].map((i) => ({ x: x + (w / 3) * i + 1, y: y + h * 0.3, w: w / 3 - 2, h: h * 0.42 }));
    case 'curtain':
      return [0, 1].flatMap((i) => [0, 1].map((j) => ({ x: x + w * 0.04 + (w * 0.46) * i, y: y + h * 0.08 + h * 0.42 * j, w: w * 0.44, h: h * 0.4 })));
    case 'pair':
      return [{ x: x + w * 0.12, y: y + h * 0.26, w: w * 0.3, h: h * 0.48 }, { x: x + w * 0.58, y: y + h * 0.26, w: w * 0.3, h: h * 0.48 }];
    case 'punched':
      return [{ x: x + w * 0.2, y: y + h * 0.24, w: w * 0.6, h: h * 0.5 }];
  }
}

function texture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, colour: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const shade = (hex: string, k: number) => {
  const c = new THREE.Color(hex);
  return `rgb(${Math.min(255, c.r * 255 * k)},${Math.min(255, c.g * 255 * k)},${Math.min(255, c.b * 255 * k)})`;
};

const dayTextures = new Map<BuildingCategory, THREE.CanvasTexture>();
/** Facade by day: plaster, floor bands, framed glass reflecting the sky, sills, a few blinds. */
function facadeTexture(cat: BuildingCategory): THREE.CanvasTexture {
  let t = dayTextures.get(cat);
  if (t) return t;
  const st = CATEGORY_STYLE[cat];
  const C = 128;
  const rand = seededRandom(cat.length * 977 + 3);
  t = texture(C * DAY_BAYS, C * DAY_STOREYS, (ctx) => {
    ctx.fillStyle = st.wall;
    ctx.fillRect(0, 0, C * DAY_BAYS, C * DAY_STOREYS);
    // plaster grain
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(rand() * C * DAY_BAYS, rand() * C * DAY_STOREYS, 2, 2);
    }
    for (let j = 0; j < DAY_STOREYS; j++) {
      // floor slab band at the bottom of each storey
      ctx.fillStyle = 'rgba(0,0,0,0.07)';
      ctx.fillRect(0, (j + 1) * C - 7, C * DAY_BAYS, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(0, (j + 1) * C - 8, C * DAY_BAYS, 1);
      for (let i = 0; i < DAY_BAYS; i++) {
        for (const p of panes(st.style, { x: i * C, y: j * C, w: C, h: C })) {
          const k = 0.92 + rand() * 0.14;
          const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
          g.addColorStop(0, shade(st.window, 1.35 * k));
          g.addColorStop(0.45, shade(st.window, 1.0 * k));
          g.addColorStop(1, shade(st.window, 0.78 * k));
          ctx.fillStyle = 'rgba(255,255,255,0.75)'; // frame
          ctx.fillRect(p.x - 2, p.y - 2, p.w + 4, p.h + 4);
          ctx.fillStyle = g;
          ctx.fillRect(p.x, p.y, p.w, p.h);
          if (rand() < 0.14) {
            ctx.fillStyle = 'rgba(238,230,212,0.9)'; // blind
            ctx.fillRect(p.x, p.y, p.w, p.h * (0.3 + rand() * 0.3));
          }
          ctx.fillStyle = 'rgba(255,255,255,0.28)'; // reflection streak
          ctx.beginPath();
          ctx.moveTo(p.x + p.w * 0.15, p.y + p.h);
          ctx.lineTo(p.x + p.w * 0.45, p.y + p.h);
          ctx.lineTo(p.x + p.w * 0.75, p.y);
          ctx.lineTo(p.x + p.w * 0.45, p.y);
          ctx.fill();
          if (p.w > C * 0.4) {
            ctx.fillStyle = 'rgba(255,255,255,0.7)'; // mullion
            ctx.fillRect(p.x + p.w / 2 - 1, p.y, 2, p.h);
          }
          ctx.fillStyle = 'rgba(0,0,0,0.12)'; // sill shadow
          ctx.fillRect(p.x - 3, p.y + p.h + 2, p.w + 6, 3);
        }
      }
    }
  }, true);
  t.repeat.set(1 / (BAY_M * DAY_BAYS), 1 / (STOREY_M * DAY_STOREYS));
  dayTextures.set(cat, t);
  return t;
}

const nightTextures = new Map<WindowStyle, THREE.CanvasTexture>();
/** Lit windows at night: about 55% of panes, warm and a few cool, at varied brightness. */
function nightTexture(style: WindowStyle): THREE.CanvasTexture {
  let t = nightTextures.get(style);
  if (t) return t;
  const C = 32;
  const rand = seededRandom(style.length * 131 + 7);
  const warm = ['255,206,138', '255,222,168', '255,238,205', '255,214,150'];
  t = texture(C * NIGHT_BAYS, C * NIGHT_STOREYS, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, C * NIGHT_BAYS, C * NIGHT_STOREYS);
    for (let j = 0; j < NIGHT_STOREYS; j++) {
      for (let i = 0; i < NIGHT_BAYS; i++) {
        for (const p of panes(style, { x: i * C, y: j * C, w: C, h: C })) {
          if (rand() > 0.55) continue;
          const k = 0.55 + rand() * 0.45;
          const rgb = rand() < 0.12 ? '214,228,255' : warm[Math.floor(rand() * warm.length)];
          ctx.fillStyle = `rgba(${rgb},${k})`;
          ctx.fillRect(p.x, p.y, p.w, p.h);
        }
      }
    }
  }, true);
  t.repeat.set(1 / (BAY_M * NIGHT_BAYS), 1 / (STOREY_M * NIGHT_STOREYS));
  nightTextures.set(style, t);
  return t;
}

/**
 * Darken walls towards the ground (soft contact shading), from the per-vertex height above the
 * terrain that createBuildingGeometry stores in `aGround`.
 */
function groundShading(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGround;\nvarying float vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = aGround;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGround;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(0.6, 1.0, smoothstep(-0.4, 5.5, vGround));');
  };
  m.customProgramCacheKey = () => 'wall-ground-shading';
}

export interface BuildingMaterialSet {
  roof: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
}

function makeSet(cat: BuildingCategory, highlight: boolean): BuildingMaterialSet {
  const st = CATEGORY_STYLE[cat];
  const wall = new THREE.MeshStandardMaterial({
    color: '#ffffff', map: facadeTexture(cat), roughness: 0.82, metalness: 0, vertexColors: true,
    emissive: new THREE.Color('#ffffff'), emissiveMap: nightTexture(st.style), emissiveIntensity: 0,
  });
  groundShading(wall);
  const roofMap = roofTexture().clone();
  roofMap.repeat.set(1 / 14, 1 / 14);
  roofMap.needsUpdate = true;
  const roof = new THREE.MeshStandardMaterial({ color: st.roof, map: roofMap, roughness: 0.95, metalness: 0, vertexColors: true });
  if (highlight) {
    for (const m of [wall, roof]) {
      m.emissive = new THREE.Color('#ff9d2e');
      m.emissiveIntensity = 0.28;
    }
    wall.emissiveMap = null;
  }
  return { roof, wall };
}

const cache = new Map<string, BuildingMaterialSet>();
/** Shared materials: one set per category (+ one highlighted set per category). */
export function getBuildingMaterials(cat: BuildingCategory, highlight = false): BuildingMaterialSet {
  const key = `${cat}:${highlight}`;
  let set = cache.get(key);
  if (!set) {
    set = makeSet(cat, highlight);
    cache.set(key, set);
  }
  return set;
}

/** All non-highlighted wall materials (their windows light up at night). */
export function allWallMaterials(): THREE.MeshStandardMaterial[] {
  return [...cache.entries()].filter(([k]) => k.endsWith(':false')).map(([, v]) => v.wall);
}
