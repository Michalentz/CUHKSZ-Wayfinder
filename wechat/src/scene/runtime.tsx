import { _roots, createRoot, events as createPointerEvents, extend, type ReconcilerRoot, type RootState } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG } from '../../../src/config';
import { useAppStore } from '../../../src/state/useAppStore';
import { devicePixelRatio, setSceneCanvas } from '../platform';
import { bindFrameSource, onAfterFrame } from '../shims/globals';
import { CampusSceneMP } from './CampusSceneMP';
import { createTouchBridge, SceneElement } from './events';
import * as overlay from './overlay';

/**
 * Starts the 3D scene on the page's WebGL canvas: the same React Three Fiber scene as the
 * website (src/components), rendered by three.js through WeChat's WebGL 1 context.
 */

/** What the Mini Program gives for <canvas type="webgl">: a canvas-like node. */
export interface WxCanvas {
  width: number;
  height: number;
  getContext(type: 'webgl', attrs?: WebGLContextAttributes): WebGLRenderingContext | null;
  requestAnimationFrame(cb: (t: number) => void): number;
  cancelAnimationFrame(id: number): void;
  createImage(): { src: string; width: number; height: number; onload: (() => void) | null; onerror: ((e: unknown) => void) | null };
  /**
   * After each frame, when the drawing goes through an off-screen canvas (scene/frames.ts): shows
   * it, and says whether it did (the labels over the map move with the frames the page shows).
   */
  present?(): boolean;
  /** the most pixels per screen point to draw */
  maxDpr?: number;
}

export interface SceneHandle {
  touch: ReturnType<typeof createTouchBridge>;
  resize(width: number, height: number): void;
  stop(): void;
  /** the root state, for tests */
  state(): RootState;
}

/** phones draw this share of the trees round the campus, to keep their frame rate (as the website) */
export const PHONE_TREE_SHARE = 0.6;

let flushHooked = false;
let current: WxCanvas | null = null;

/**
 * The canvas as three.js sees it (renderer.domElement). three.js listens for 'webglcontextlost'
 * on it, and the map controls may attach to it before the pointer events are connected; WeChat's
 * canvas node has no listeners or style. So three.js gets this stand-in: the size goes through to
 * the real canvas, listeners go to the scene's pointer element.
 */
function rendererCanvas(c: WxCanvas, el: SceneElement) {
  return {
    get width() { return c.width; },
    set width(v: number) { c.width = v; },
    get height() { return c.height; },
    set height(v: number) { c.height = v; },
    get clientWidth() { return el.clientWidth; },
    get clientHeight() { return el.clientHeight; },
    style: el.style,
    get ownerDocument() { return el; },
    addEventListener: (type: string, fn: (e: unknown) => void) => el.addEventListener(type, fn),
    removeEventListener: (type: string, fn: (e: unknown) => void) => el.removeEventListener(type, fn),
    setPointerCapture() {},
    releasePointerCapture() {},
    getContext: (type: 'webgl', attrs?: WebGLContextAttributes) => c.getContext(type, attrs),
    getBoundingClientRect: () => el.getBoundingClientRect(),
  };
}

export async function startScene(canvas: WxCanvas, width: number, height: number, opts: { onError?: (e: unknown) => void } = {}): Promise<SceneHandle> {
  const small = Math.min(width, height) < 700;
  // sharp on high-density screens, within limits (as the website: 1.5 on phones, 2 elsewhere)
  const dpr = Math.min(devicePixelRatio(), small ? 1.5 : 2, canvas.maxDpr ?? Infinity);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  bindFrameSource(canvas);
  setSceneCanvas(canvas);
  current = canvas;
  if (!flushHooked) {
    flushHooked = true;
    onAfterFrame(() => {
      if (!current?.present) overlay.flush();
      else if (current.present()) overlay.flush(true);
    });
  }

  // WebGL 1 is what WeChat documents for <canvas type="webgl">; three.js r162 is the last release that draws with it
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' } as WebGLContextAttributes);
  if (!gl) throw new Error('WebGL is not available on this device');
  const el = new SceneElement();
  el.setSize(width, height);
  const touch = createTouchBridge(el);
  const renderer = new THREE.WebGLRenderer({ canvas: rendererCanvas(canvas, el) as unknown as HTMLCanvasElement, context: gl, antialias: true });
  renderer.setPixelRatio(dpr);

  // <mesh>, <fog> and the rest: the web <Canvas> registers three.js's classes like this
  extend(THREE as unknown as Parameters<typeof extend>[0]);
  const root: ReconcilerRoot<HTMLCanvasElement> = createRoot(canvas as unknown as HTMLCanvasElement);
  await root.configure({
    gl: renderer,
    size: { width, height, top: 0, left: 0 },
    dpr,
    shadows: 'percentage',
    camera: { fov: CONFIG.camera.fov, near: 2, far: 9000, position: [400, 1600, 1200] },
    frameloop: 'always',
    // the pointer events of the stand-in element, whatever the root would connect them to
    events: (store) => {
      const ev = createPointerEvents(store);
      return { ...ev, connect: () => ev.connect?.(el as unknown as HTMLElement) };
    },
    // a tap on empty ground clears the selection (the bridge only sends taps that barely moved)
    onPointerMissed: () => useAppStore.getState().clearSelection(),
  });
  // Neutral tone mapping keeps the pastel base colours true (as the website)
  renderer.toneMapping = THREE.NeutralToneMapping;

  try {
    root.render(<CampusSceneMP treeShare={small ? PHONE_TREE_SHARE : 1} shadowMapSize={small ? 1024 : 2048} />);
  } catch (e) {
    opts.onError?.(e);
    throw e;
  }

  // the root's store (React Three Fiber keeps it by canvas)
  const getState = () => _roots.get(canvas as unknown as HTMLCanvasElement)!.store.getState();

  return {
    touch,
    resize(w, h) {
      el.setSize(w, h);
      getState().setSize(w, h, 0, 0);
    },
    stop() {
      root.unmount();
      current = null;
      bindFrameSource(null);
      setSceneCanvas(null);
    },
    state: getState,
  };
}
