import * as THREE from 'three';
import type * as WebPlatform from '../../src/platform/index';
import type { Insets, Viewport } from '../../src/services/cameraFit';
import type { OffCampusBuildingsData } from '../../src/types/buildings';
import type { OffCampusTreesData } from '../../src/types/geography';
import { gcj02ToWgs84 } from './gcj';
import { listen } from './ui/events';
import { findById } from './ui/nodes';
import { uiContainer } from './ui/root';

/**
 * The platform layer for the WeChat Mini Program: the same exports as src/platform/index.ts (the
 * website's), built on wx APIs. wechat/build.mjs puts this file in place of the website's.
 *
 * Unsupported browser APIs and what stands in for them:
 *  - localStorage                      → wx.getStorageSync / wx.setStorageSync
 *  - navigator.language                → wx.getAppBaseInfo().language
 *  - window.innerWidth / innerHeight   → wx.getWindowInfo()
 *  - location.search (demo links)      → the page's launch query (setLaunchQuery)
 *  - navigator.geolocation             → wx.startLocationUpdate + wx.onLocationChange (GCJ-02,
 *                                        converted back to WGS-84 for the OpenStreetMap data)
 *  - DeviceOrientationEvent (compass)  → wx.startCompass + wx.onCompassChange
 *  - speechSynthesis                   → none in the base library: spoken directions are off
 *  - document.createElement('canvas')  → wx.createOffscreenCanvas({ type: '2d' })
 *  - CanvasTexture                     → the canvas's pixels (getImageData) in a DataTexture
 *  - TextureLoader / <img>             → the WebGL canvas's createImage()
 *  - import('…json') for large data    → require.async of the scenery subpackage
 *  - DOM measuring of panels           → the page measures views tagged data-hud (setHudRects)
 *  - document.body for portals         → the UI renderer's root container (portalTarget)
 *  - document listeners, focus by id   → the UI renderer's events and nodes (listenDocument, focusById)
 *  - CSS variable --wf-heading         → a listener the page uses to rotate the compass
 */

declare const wx: WechatMiniprogram.Wx;

export const PLATFORM: 'web' | 'wechat' = 'wechat';

/** WeChat Developer Tools' simulator (it draws every canvas above the page: scene/frames.ts) */
export function isDevTools(): boolean {
  try {
    const w = wx as unknown as { getDeviceInfo?: () => { platform?: string } };
    return (w.getDeviceInfo ? w.getDeviceInfo().platform : wx.getSystemInfoSync().platform) === 'devtools';
  } catch {
    return false;
  }
}

function windowInfo(): { windowWidth: number; windowHeight: number; pixelRatio: number } {
  try {
    return wx.getWindowInfo();
  } catch {
    return wx.getSystemInfoSync();
  }
}

export const viewportWidth = () => windowInfo().windowWidth;
export const viewportHeight = () => windowInfo().windowHeight;
export const devicePixelRatio = () => windowInfo().pixelRatio || 2;

/** WeChat's language setting: "zh_CN", "zh_TW", "en", … */
export function systemLanguage(): string | null {
  try {
    return wx.getAppBaseInfo().language || null;
  } catch {
    try {
      return wx.getSystemInfoSync().language || null;
    } catch {
      return null;
    }
  }
}

export function storageGet(key: string): string | null {
  try {
    const v = wx.getStorageSync(key);
    return typeof v === 'string' && v !== '' ? v : null;
  } catch {
    return null;
  }
}

export function storageSet(key: string, value: string) {
  try {
    wx.setStorageSync(key, value);
  } catch {
    // storage full or unavailable: the setting lasts for this visit only
  }
}

/** WeChat has no reduced-motion setting to read; the app's own switch still works. */
export const prefersReducedMotion = () => false;

let launchSearch: string | null = null;
const toSearch = (q: Record<string, string | undefined>) => {
  const parts = Object.keys(q)
    .filter((k) => q[k] !== undefined && q[k] !== '')
    .map((k) => {
      let v = String(q[k]);
      try {
        v = decodeURIComponent(v);
      } catch {
        // already decoded
      }
      return `${encodeURIComponent(k)}=${encodeURIComponent(v)}`;
    });
  return parts.length ? `?${parts.join('&')}` : '';
};

/** The page's query (from onLoad), so the demo links (?at=…, ?loc=…) work as on the website. */
export function setLaunchQuery(query: Record<string, string | undefined>) {
  launchSearch = toSearch(query);
}

export function pageSearch(): string {
  if (launchSearch !== null) return launchSearch;
  try {
    return toSearch((wx.getLaunchOptionsSync().query ?? {}) as Record<string, string>);
  } catch {
    return '';
  }
}

/** WeChat always has the location APIs; whether the visitor allows them is asked on first use. */
export const locationSupport = (): 'ok' | 'unavailable' | 'insecure' => (typeof wx.startLocationUpdate === 'function' ? 'ok' : 'unavailable');

const denied = (err: { errMsg?: string } | undefined) => /auth|deny|denied|permission|authorize/i.test(err?.errMsg ?? '');

/**
 * Watch the position. WeChat gives GCJ-02 (China's offset coordinates) to onLocationChange; the
 * map's data are WGS-84 (OpenStreetMap), so each reading is converted back before use. The
 * reading goes to the callback and nowhere else (D30).
 */
export function watchPosition(
  onFix: (lat: number, lon: number, accuracyM: number, timestamp: number) => void,
  onError: (kind: 'denied' | 'other') => void,
): () => void {
  let active = true;
  const handler = (res: WechatMiniprogram.OnLocationChangeListenerResult) => {
    if (!active) return;
    const { lat, lon } = gcj02ToWgs84(res.latitude, res.longitude);
    const accuracy = Number(res.accuracy ?? res.horizontalAccuracy ?? 30) || 30;
    onFix(lat, lon, accuracy, Date.now());
  };
  const start = () =>
    wx.startLocationUpdate({
      type: 'gcj02',
      success: () => {
        if (active) wx.onLocationChange(handler);
      },
      fail: (err) => {
        if (!active) return;
        active = false;
        onError(denied(err) ? 'denied' : 'other');
      },
    } as WechatMiniprogram.StartLocationUpdateOption);
  const refuse = () => {
    if (!active) return;
    active = false;
    onError('denied');
  };
  // Refused before: WeChat will not ask again by itself, so offer its settings page (the usual way
  // back in a Mini Program; a tap on the dialog's button lets it open). Never asked: start, and
  // WeChat asks.
  wx.getSetting({
    success: (res) => {
      if (res.authSetting['scope.userLocation'] !== false) return start();
      wx.showModal({
        title: '位置 Location',
        content: '在设置中允许使用位置信息后，地图上会显示你的位置。位置只在本机使用。\nAllow Location in the settings to see where you are. It stays on this device.',
        confirmText: '去设置',
        cancelText: '取消',
        success: (m) => {
          if (!m.confirm) return refuse();
          wx.openSetting({
            success: (r) => (r.authSetting['scope.userLocation'] ? start() : refuse()),
            fail: refuse,
          });
        },
        fail: refuse,
      });
    },
    fail: () => start(),
  });
  return () => {
    active = false;
    try {
      wx.offLocationChange(handler);
      wx.stopLocationUpdate({});
    } catch {
      // already stopped
    }
  };
}

/** Watch the compass (degrees from north, clockwise). Returns the function that stops watching. */
export function watchCompass(
  _toHeading: (e: { alpha: number | null; absolute?: boolean; webkitCompassHeading?: number }, screenAngle: number) => number | null,
  onHeading: (deg: number) => void,
): () => void {
  let active = true;
  const handler = (res: WechatMiniprogram.OnCompassChangeListenerResult) => {
    if (active && typeof res.direction === 'number' && !Number.isNaN(res.direction)) onHeading(((res.direction % 360) + 360) % 360);
  };
  try {
    wx.startCompass({ success: () => { if (active) wx.onCompassChange(handler); } });
  } catch {
    // no compass on this device
  }
  return () => {
    active = false;
    try {
      wx.offCompassChange(handler as unknown as WechatMiniprogram.OffCompassChangeCallback);
      wx.stopCompass({});
    } catch {
      // already stopped
    }
  };
}

/** The base library has no speech synthesis, so spoken directions are not offered. */
export const canSpeak = () => false;
export function speak(_text: string, _lang: 'en' | 'zh') {
  // not available in the Mini Program
}
export function cancelSpeech() {
  // not available in the Mini Program
}

/** A canvas that draws nothing, for devices where an offscreen canvas cannot be made. */
function blankCanvas(w: number, h: number): HTMLCanvasElement {
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (target, key) => {
      if (key in target) return target[key as string];
      if (key === 'measureText') return () => ({ width: 0 });
      if (key === 'getImageData' || key === 'createImageData') return (_x: number, _y: number, ww = w, hh = h) => ({ width: ww, height: hh, data: new Uint8ClampedArray(ww * hh * 4).fill(255) });
      if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop: () => undefined });
      return () => undefined;
    },
    set: (target, key, value) => {
      target[key as string] = value;
      return true;
    },
  });
  return { width: w, height: h, getContext: () => ctx } as unknown as HTMLCanvasElement;
}

/** A 2D drawing canvas for the procedural textures (an offscreen canvas, base library 2.16.1+). */
export function createCanvas(w: number, h: number): HTMLCanvasElement {
  try {
    const c = wx.createOffscreenCanvas({ type: '2d', width: w, height: h }) as unknown as HTMLCanvasElement;
    if (c && typeof c.getContext === 'function' && c.getContext('2d')) return c;
  } catch {
    // fall through
  }
  return blankCanvas(w, h);
}

const isPow2 = (n: number) => (n & (n - 1)) === 0 && n > 0;
const nearestPow2 = (n: number) => 2 ** Math.round(Math.log2(n));

/**
 * A texture of what was drawn on a canvas, as CanvasTexture would make it: the pixels are read
 * back (getImageData), turned upside down (CanvasTexture uploads with flipY) and, where a side is
 * not a power of two, resampled to one, because WebGL 1 can only repeat and mipmap such textures.
 */
export function canvasTexture(c: HTMLCanvasElement): THREE.Texture {
  const w = c.width;
  const h = c.height;
  let src: ArrayLike<number>;
  try {
    src = c.getContext('2d')!.getImageData(0, 0, w, h).data;
  } catch {
    src = new Uint8ClampedArray(w * h * 4).fill(255);
  }
  const W = isPow2(w) ? w : nearestPow2(w);
  const H = isPow2(h) ? h : nearestPow2(h);
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const sy = Math.min(h - 1, Math.floor(((H - 1 - y) + 0.5) * (h / H))); // flipped
    for (let x = 0; x < W; x++) {
      const sx = Math.min(w - 1, Math.floor((x + 0.5) * (w / W)));
      const i = (sy * w + sx) * 4;
      const o = (y * W + x) * 4;
      out[o] = src[i];
      out[o + 1] = src[i + 1];
      out[o + 2] = src[i + 2];
      out[o + 3] = src[i + 3];
    }
  }
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.flipY = false;
  t.unpackAlignment = 4;
  t.needsUpdate = true;
  return t;
}

interface ImageMaker { createImage(): { src: string; width: number; height: number; onload: (() => void) | null; onerror: ((e: unknown) => void) | null } }
let sceneCanvas: ImageMaker | null = null;

/** The WebGL canvas, which makes the images for textures. */
export function setSceneCanvas(canvas: ImageMaker | null) {
  sceneCanvas = canvas;
}

/** A texture of an image file in the package (the URL esbuild gives an imported .png). */
export function loadTexture(url: string): THREE.Texture {
  const t = new THREE.Texture();
  // WebGL 1 cannot mipmap a texture whose sides are not powers of two
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  if (!sceneCanvas) {
    console.warn('loadTexture before the scene canvas exists:', url);
    return t;
  }
  const img = sceneCanvas.createImage();
  img.onload = () => {
    t.image = img;
    t.needsUpdate = true;
  };
  img.onerror = (e) => console.warn('could not load', url, e);
  img.src = url;
  return t;
}

type AsyncRequire = (path: string) => Promise<{ offCampusBuildings: OffCampusBuildingsData; offCampusTrees: OffCampusTreesData }>;
let requireAsync: AsyncRequire | null = null;
let scenery: ReturnType<AsyncRequire> | null = null;

/** app.js passes `(p) => require.async(p)`: only code outside the bundle can call require.async. */
export function setRequireAsync(fn: AsyncRequire) {
  requireAsync = fn;
}

const loadScenery = () => {
  if (!scenery) scenery = requireAsync ? requireAsync('./scenery/data.js') : Promise.reject(new Error('setRequireAsync was not called'));
  return scenery;
};

/** The buildings round the campus (D40), from the scenery subpackage, after the first frame. */
export const loadOffCampusBuildings = () => loadScenery().then((m) => m.offCampusBuildings);

/** The trees round the campus (D43), from the scenery subpackage, after the first frame. */
export const loadOffCampusTrees = () => loadScenery().then((m) => m.offCampusTrees);

/** No mouse pointer on a phone. */
export function setCursor(_cursor: '' | 'pointer') {
  // nothing to do
}

export type HudRole = 'top' | 'panel' | 'bottom' | 'card';
interface HudRect { role: HudRole; top: number; bottom: number; left: number; right: number; width: number; height: number }
const hudRects = new Map<string, HudRect>();

/** A component reports the rectangle it covers (null when it is hidden). */
export function setHudRect(name: string, rect: HudRect | null) {
  if (rect && rect.width && rect.height) hudRects.set(name, rect);
  else hudRects.delete(name);
}

/** The page measured every view tagged data-hud (the website's measure, done with a SelectorQuery). */
export function setHudRects(rects: HudRect[]) {
  hudRects.clear();
  rects.forEach((r, i) => setHudRect(`hud${i}`, r));
}

/** Popovers rendered through a React portal go to the UI renderer's root (the website: document.body). */
export const portalTarget = (): Element => uiContainer as unknown as Element;

/** A listener on the whole page: here, taps anywhere (on the UI or the map); no keyboard. */
export function listenDocument<K extends 'pointerdown' | 'keydown'>(type: K, fn: (e: DocumentEventMap[K]) => void, _capture = false): () => void {
  return listen(type, fn as (e: unknown) => void);
}

/** Gives the keyboard to the <input> with this id. */
export function focusById(id: string) {
  findById(id)?.focus();
}

/** Screen space covered by panels, from the rectangles the components reported (as the website's data-hud). */
export function hudInsets(vp: Viewport): Insets {
  const ins: Insets = { top: 0, right: 0, bottom: 8, left: 0 };
  hudRects.forEach((r) => {
    const wide = r.width > vp.width * 0.6;
    if (r.role === 'top') ins.top = Math.max(ins.top, r.bottom);
    else if (r.role === 'panel') {
      if (wide) ins.bottom = Math.max(ins.bottom, vp.height - r.top);
      else ins.left = Math.max(ins.left, r.right);
    } else if (r.role === 'bottom' && r.top > vp.height / 2) ins.bottom = Math.max(ins.bottom, vp.height - r.top);
    else if (r.role === 'card' && wide) ins.bottom = Math.max(ins.bottom, vp.height - r.top);
  });
  return ins;
}

let headingListener: ((deg: number) => void) | null = null;

/** The page rotates the compass needle and the "my location" beam with this. */
export function onHeading(fn: ((deg: number) => void) | null) {
  headingListener = fn;
}

export function publishHeading(deg: number) {
  headingListener?.(deg);
}

// The same exports as the website's platform layer, with the same types.
type Same = { [K in keyof typeof WebPlatform]: (typeof WebPlatform)[K] };
export const sameAsWeb: Same = {
  PLATFORM, viewportWidth, viewportHeight, systemLanguage, storageGet, storageSet, prefersReducedMotion, pageSearch,
  locationSupport, watchPosition, watchCompass, canSpeak, speak, cancelSpeech, createCanvas, canvasTexture, loadTexture,
  loadOffCampusBuildings, loadOffCampusTrees, setCursor, hudInsets, publishHeading, portalTarget, listenDocument, focusById,
};
