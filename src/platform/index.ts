import * as THREE from 'three';
import type { Insets, Viewport } from '../services/cameraFit';
import type { OffCampusBuildingsData } from '../types/buildings';
import type { OffCampusTreesData } from '../types/geography';

/**
 * The platform layer: everything the shared code needs from the device that differs between the
 * website and the WeChat Mini Program (storage, screen size, location, compass, speech, drawing
 * canvases, images, and the large data loaded after the first frame).
 *
 * This file is the WEBSITE version. The Mini Program build (wechat/build.mjs) swaps it for
 * wechat/src/platform.ts, which has the same exports. Keep the two in step.
 */

export const PLATFORM: 'web' | 'wechat' = 'web';

export const viewportWidth = () => (typeof window !== 'undefined' ? window.innerWidth : 1024);
export const viewportHeight = () => (typeof window !== 'undefined' ? window.innerHeight : 768);

/** The device's language tag, e.g. "zh-CN", or null when unknown. */
export const systemLanguage = (): string | null => (typeof navigator !== 'undefined' ? navigator.language ?? null : null);

export function storageGet(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

export function storageSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode or storage disabled: the setting lasts for this visit only
  }
}

export const prefersReducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The query string the app was opened with ("?at=…&loc=…"), for the labelled demo links. */
export const pageSearch = () => (typeof location !== 'undefined' ? location.search : '');

/** Whether "my location" can work here: 'ok', or why not. */
export function locationSupport(): 'ok' | 'unavailable' | 'insecure' {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return 'unavailable';
  if (typeof window !== 'undefined' && !window.isSecureContext) return 'insecure';
  return 'ok';
}

/** Watch the position (WGS-84). Returns the function that stops watching. */
export function watchPosition(
  onFix: (lat: number, lon: number, accuracyM: number, timestamp: number) => void,
  onError: (kind: 'denied' | 'other') => void,
): () => void {
  const id = navigator.geolocation.watchPosition(
    (pos) => onFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, pos.timestamp),
    (err) => onError(err.code === err.PERMISSION_DENIED ? 'denied' : 'other'),
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

const screenAngle = () => (typeof screen !== 'undefined' && screen.orientation ? screen.orientation.angle : 0) || 0;

/**
 * Watch the compass. iOS asks for permission, which must happen during a tap, so call this from
 * one. `toHeading` turns an orientation event into degrees from north (services/myLocation.ts).
 * Returns the function that stops watching.
 */
export function watchCompass(
  toHeading: (e: { alpha: number | null; absolute?: boolean; webkitCompassHeading?: number }, screenAngle: number) => number | null,
  onHeading: (deg: number) => void,
): () => void {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return () => undefined;
  let stopped = false;
  let remove: () => void = () => undefined;
  const listen = () => {
    if (stopped) return;
    const onOrientation = (e: DeviceOrientationEvent) => {
      const h = toHeading(e as DeviceOrientationEvent & { webkitCompassHeading?: number }, screenAngle());
      if (h !== null) onHeading(h);
    };
    const event = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(event, onOrientation as EventListener);
    remove = () => window.removeEventListener(event, onOrientation as EventListener);
  };
  const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
  if (typeof DOE.requestPermission === 'function') {
    DOE.requestPermission().then((r) => { if (r === 'granted') listen(); }).catch(() => undefined);
  } else listen();
  return () => {
    stopped = true;
    remove();
  };
}

/** Spoken directions: the device's own speech, offline. */
export const canSpeak = () => typeof speechSynthesis !== 'undefined';
export function speak(text: string, lang: 'en' | 'zh') {
  if (!canSpeak()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === 'zh' ? 'zh-CN' : 'en-GB';
  speechSynthesis.speak(u);
}
export function cancelSpeech() {
  if (canSpeak()) speechSynthesis.cancel();
}

/** A 2D drawing canvas for the procedural textures. */
export function createCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** A texture of what was drawn on a canvas from createCanvas (repeat wrapping, mipmaps, like CanvasTexture). */
export const canvasTexture = (c: HTMLCanvasElement): THREE.Texture => new THREE.CanvasTexture(c);

/** A texture of an image file bundled with the app (a URL from an asset import). */
export const loadTexture = (url: string): THREE.Texture => new THREE.TextureLoader().load(url);

/** The buildings round the campus (D40), scenery only. Large, so loaded after the first frame. */
export const loadOffCampusBuildings = () =>
  import('../data/geography/offCampusBuildings.generated.json').then((m) => m.default as unknown as OffCampusBuildingsData);

/** The trees round the campus (Prompt 18, D43), scenery only. Large, so loaded after the first frame. */
export const loadOffCampusTrees = () =>
  import('../data/geography/offCampusTrees.generated.json').then((m) => m.default as unknown as OffCampusTreesData);

/** The mouse pointer over the 3D scene ('pointer' over something that can be picked). */
export function setCursor(cursor: '' | 'pointer') {
  if (typeof document !== 'undefined') document.body.style.cursor = cursor;
}

/** Where popovers that escape their panel are rendered (React portals). */
export const portalTarget = (): Element => document.body;

/** A listener on the whole page (taps outside a popover, the Escape key); returns its remover. */
export function listenDocument<K extends 'pointerdown' | 'keydown'>(type: K, fn: (e: DocumentEventMap[K]) => void, capture = false): () => void {
  document.addEventListener(type, fn, capture);
  return () => document.removeEventListener(type, fn, capture);
}

/** Moves the keyboard focus to the element with this id. */
export function focusById(id: string) {
  document.getElementById(id)?.focus();
}

/** Screen space covered by panels, read from elements tagged with data-hud. */
export function hudInsets(vp: Viewport): Insets {
  const ins: Insets = { top: 0, right: 0, bottom: 8, left: 0 };
  if (typeof document === 'undefined') return ins;
  document.querySelectorAll<HTMLElement>('[data-hud]').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const role = el.dataset.hud;
    const wide = r.width > vp.width * 0.6;
    if (role === 'top') ins.top = Math.max(ins.top, r.bottom);
    else if (role === 'panel') {
      if (wide) ins.bottom = Math.max(ins.bottom, vp.height - r.top); // phone bottom sheet
      else ins.left = Math.max(ins.left, r.right);
    } else if (role === 'bottom' && r.top > vp.height / 2) ins.bottom = Math.max(ins.bottom, vp.height - r.top);
    else if (role === 'card' && wide) ins.bottom = Math.max(ins.bottom, vp.height - r.top);
  });
  return ins;
}

/** The screen angle of north (degrees), set by the camera rig; the compass needle and the "my location" beam read it. */
export function publishHeading(deg: number) {
  if (typeof document !== 'undefined') document.documentElement.style.setProperty('--wf-heading', `${deg.toFixed(1)}deg`);
}
