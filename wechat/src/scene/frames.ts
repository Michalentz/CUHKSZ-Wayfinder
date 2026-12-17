import { queue } from '../ui/sink';
import type { WxCanvas } from './runtime';

declare const wx: WechatMiniprogram.Wx;

/**
 * For WeChat Developer Tools only. In the simulator every canvas, 2D or WebGL, is a browser canvas
 * in the app-service window, which DevTools lays over the simulated page; so nothing on the page
 * (the UI, the labels over the map) can be seen over it. Phones draw the canvas inside the page and
 * do not need this. Here the scene is drawn on an off-screen WebGL canvas, and every FRAME_MS a frame
 * goes to the page as a JPEG, shown by an <image> under the UI ("frame" in the page data). It is
 * slower and softer than a phone, but the page looks and works the same.
 */
const FRAME_MS = 80; // about 12 frames a second
const QUALITY = 0.75;

/** What wx.createOffscreenCanvas({ type: 'webgl' }) gives in DevTools: a canvas with toDataURL. */
interface WxOffscreenCanvas {
  width: number;
  height: number;
  getContext(type: 'webgl', attrs?: WebGLContextAttributes): WebGLRenderingContext | null;
  toDataURL(type?: string, quality?: number): string;
  requestAnimationFrame?(cb: (t: number) => void): number;
  cancelAnimationFrame?(id: number): void;
  createImage?(): ReturnType<WxCanvas['createImage']>;
}

export function frameCanvas(width: number, height: number): WxCanvas {
  const off = wx.createOffscreenCanvas({ type: 'webgl', width, height }) as unknown as WxOffscreenCanvas;
  let last = 0;
  let failed = false;
  return {
    get width() { return off.width; },
    set width(v: number) { off.width = v; },
    get height() { return off.height; },
    set height(v: number) { off.height = v; },
    // (the frame is read after it is drawn, so the drawing buffer must still hold it)
    getContext: (type, attrs) => off.getContext(type, { ...attrs, preserveDrawingBuffer: true }),
    requestAnimationFrame: (cb) =>
      off.requestAnimationFrame ? off.requestAnimationFrame(cb) : (setTimeout(() => cb(Date.now()), 16) as unknown as number),
    cancelAnimationFrame: (id) => (off.cancelAnimationFrame ? off.cancelAnimationFrame(id) : clearTimeout(id)),
    createImage: () => {
      if (!off.createImage) throw new Error('This simulator cannot load images for the 3D map');
      return off.createImage();
    },
    // one pixel per screen point keeps each JPEG small enough to send often
    maxDpr: 1,
    present() {
      if (failed) return true;
      const now = Date.now();
      if (now - last < FRAME_MS) return false;
      last = now;
      try {
        queue('frame', off.toDataURL('image/jpeg', QUALITY));
      } catch (e) {
        failed = true;
        console.error('The simulator could not copy the 3D map onto the page:', e);
      }
      return true;
    },
  };
}
