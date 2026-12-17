/* global OffscreenCanvas, createImageBitmap */
/**
 * A stand-in for the WeChat Mini Program's JavaScript environment, for testing lib/core.js in a
 * desktop browser (wechat/test/run.mjs). It runs in a Web Worker, so there is no DOM, and it loads
 * the bundle with the browser globals that WeChat does not have shadowed to `undefined`: if the
 * code reached for window, document, navigator, location, fetch, Intl, WebGL 2 and the like, it
 * fails here as it would on a phone.
 *
 * It is not WeChat: the page's WXML is drawn by harness/page.html with plain HTML elements named
 * like WeChat's (view, input, slider) and the generated WXSS, and the GPU is the desktop's
 * (SwiftShader in headless runs). It checks the code and the layout, not the device.
 */

(() => {
// Things the stand-ins themselves need, taken before the bundle sees the globals.
const real = {
  OffscreenCanvas: self.OffscreenCanvas,
  createImageBitmap: self.createImageBitmap.bind(self),
  fetch: self.fetch.bind(self),
  rAF: self.requestAnimationFrame.bind(self),
  cAF: self.cancelAnimationFrame.bind(self),
  post: self.postMessage.bind(self),
};

/** Globals WeChat's JavaScript does not have (or that the app must not rely on). */
const SHADOWED = [
  'window', 'document', 'navigator', 'location', 'self', 'fetch', 'XMLHttpRequest', 'importScripts',
  'OffscreenCanvas', 'ImageBitmap', 'createImageBitmap', 'WebGLRenderingContext', 'WebGL2RenderingContext',
  'HTMLCanvasElement', 'HTMLImageElement', 'Image', 'MessageChannel', 'queueMicrotask', 'Intl', 'TextEncoder', 'TextDecoder',
  'structuredClone', 'Blob', 'URL', 'Worker', 'indexedDB', 'caches', 'crypto', 'WebSocket', 'localStorage', 'sessionStorage',
  'matchMedia', 'speechSynthesis', 'SpeechSynthesisUtterance', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance',
  'URLSearchParams', 'EventTarget', 'Event', 'CustomEvent', 'AbortController', 'DeviceOrientationEvent', 'screen', 'VideoFrame',
];

function log(level, args) {
  const text = args.map((a) => (a instanceof Error ? `${a.message}\n${a.stack}` : typeof a === 'object' ? safeJson(a) : String(a))).join(' ');
  real.post({ type: 'log', level, text });
}
function safeJson(o) {
  try {
    return JSON.stringify(o).slice(0, 500);
  } catch {
    return String(o);
  }
}
const console_ = {
  log: (...a) => log('log', a),
  info: (...a) => log('log', a),
  debug: () => undefined,
  warn: (...a) => log('warn', a),
  error: (...a) => log('error', a),
};
self.addEventListener('error', (e) => log('error', [`uncaught: ${e.message} at line ${e.lineno}:${e.colno}${e.error && e.error.stack ? '\n' + e.error.stack : ''}`]));
self.addEventListener('unhandledrejection', (e) => log('error', [`unhandled rejection: ${e.reason && e.reason.stack ? e.reason.stack : e.reason}`]));

/** Load a CommonJS file as WeChat does: module, exports, require, and the wx object; nothing else of the browser. */
async function loadModule(url, wx) {
  const code = await (await real.fetch(url)).text();
  const module = { exports: {} };
  const require = (p) => { throw new Error(`require(${p}) is not expected inside ${url}`); };
  // eslint-disable-next-line no-new-func
  const fn = new Function('module', 'exports', 'require', 'wx', 'console', ...SHADOWED, code);
  fn(module, module.exports, require, wx, console_, ...SHADOWED.map(() => undefined));
  return module.exports;
}

/** A WebGL 1 context, with images from createImage passed through as the bitmaps they stand for. */
function wrapGL(gl) {
  return new Proxy(gl, {
    get(t, k) {
      const v = t[k];
      if (k === 'texImage2D' || k === 'texSubImage2D') {
        return (...a) => {
          const last = a[a.length - 1];
          if (last && last.__bitmap) a[a.length - 1] = last.__bitmap;
          return v.apply(t, a);
        };
      }
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  });
}

/** What <canvas type="webgl"> gives a Mini Program: a canvas-like node with its own frame timer and images. */
function wxCanvas(off) {
  return {
    get width() { return off.width; },
    set width(v) { off.width = v; },
    get height() { return off.height; },
    set height(v) { off.height = v; },
    getContext(type, attrs) {
      if (type !== 'webgl') return null; // WeChat documents 'webgl' (WebGL 1) for this canvas
      const gl = off.getContext('webgl', attrs);
      return gl ? wrapGL(gl) : null;
    },
    requestAnimationFrame: (cb) => real.rAF(cb),
    cancelAnimationFrame: (id) => real.cAF(id),
    createImage() {
      const img = { width: 0, height: 0, onload: null, onerror: null, __bitmap: null };
      Object.defineProperty(img, 'src', {
        set(src) {
          real.fetch(src.startsWith('/') ? `/miniprogram${src}` : src)
            .then((r) => { if (!r.ok) throw new Error(`${r.status} ${src}`); return r.blob(); })
            .then((b) => real.createImageBitmap(b))
            .then((bm) => { img.__bitmap = bm; img.width = bm.width; img.height = bm.height; if (img.onload) img.onload(); })
            .catch((e) => { if (img.onerror) img.onerror(e); });
        },
      });
      return img;
    },
  };
}

/**
 * The simulator mode: what wx.createOffscreenCanvas({ type: 'webgl' }) gives in WeChat DevTools, a
 * browser canvas off the page, with toDataURL. (A worker has no synchronous image encoder, so the
 * frame comes back as a BMP whatever type is asked for; the page shows it the same way.)
 */
function simOffscreenCanvas(width, height) {
  const off = new real.OffscreenCanvas(width, height);
  const node = wxCanvas(off);
  let gl = null;
  node.getContext = (type, attrs) => {
    if (type !== 'webgl') return null;
    gl = gl || off.getContext('webgl', attrs);
    return gl ? wrapGL(gl) : null;
  };
  node.toDataURL = () => {
    const w = off.width, h = off.height;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // 32-bit BMP, rows bottom-up as readPixels gives them
    const b = new Uint8Array(54 + px.length);
    const dv = new DataView(b.buffer);
    b[0] = 0x42; b[1] = 0x4d;
    dv.setUint32(2, b.length, true); dv.setUint32(10, 54, true); dv.setUint32(14, 40, true);
    dv.setInt32(18, w, true); dv.setInt32(22, h, true); dv.setUint16(26, 1, true); dv.setUint16(28, 32, true);
    dv.setUint32(34, px.length, true);
    for (let i = 0, o = 54; i < px.length; i += 4, o += 4) { b[o] = px[i + 2]; b[o + 1] = px[i + 1]; b[o + 2] = px[i]; b[o + 3] = 255; }
    let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return `data:image/bmp;base64,${btoa(s)}`;
  };
  return node;
}

/** The wx APIs the app calls, as far as a desktop can answer them. */
function makeWx({ width, height, query, language, sim }) {
  const storage = new Map();
  const listeners = { location: new Set(), compass: new Set() };
  // privacy consent (base library 2.32.3+): a privacy API waits until the page passes on an answer,
  // and "agree" counts only with the id of its agreePrivacyAuthorization button
  let privacyListener = null;
  let privacyAgreed = false;
  const needPrivacy = (api, go, fail) => {
    if (!privacyListener || privacyAgreed) return go();
    real.post({ type: 'privacyAsked', api });
    privacyListener((a) => {
      if (a.event === 'exposureAuthorization') return;
      if (a.event === 'agree' && a.buttonId) {
        privacyAgreed = true;
        go();
      } else fail({ errMsg: `${api}:fail privacy permission is not authorized`, errno: 104 });
    }, { referrer: api });
  };
  const wx = {
    getWindowInfo: () => ({ windowWidth: width, windowHeight: height, pixelRatio: 2, screenWidth: width, screenHeight: height, statusBarHeight: 20, safeArea: { top: 20, bottom: height, left: 0, right: width, width, height: height - 20 } }),
    getSystemInfoSync: () => ({ windowWidth: width, windowHeight: height, pixelRatio: 2, language, platform: sim ? 'devtools' : 'ios' }),
    getAppBaseInfo: () => ({ language, SDKVersion: '3.7.0' }),
    getLaunchOptionsSync: () => ({ path: 'pages/index/index', query, scene: 1001 }),
    getStorageSync: (k) => (storage.has(k) ? storage.get(k) : ''),
    setStorageSync: (k, v) => storage.set(k, v),
    createOffscreenCanvas: (o) => {
      if (o.type === '2d') return new real.OffscreenCanvas(o.width, o.height);
      // WebGL off screen: only in the simulator (src/scene/frames.ts)
      if (o.type !== 'webgl' || !sim) throw new Error(`unexpected offscreen canvas ${o.type}`);
      return simOffscreenCanvas(o.width, o.height);
    },
    startLocationUpdate: (o) => needPrivacy(
      'startLocationUpdate',
      () => setTimeout(() => (o.success && o.success({ errMsg: 'startLocationUpdate:ok' })), 10),
      (e) => o.fail && o.fail(e),
    ),
    onNeedPrivacyAuthorization: (fn) => { privacyListener = fn; },
    openPrivacyContract: (o) => { real.post({ type: 'privacyContract' }); if (o && o.success) setTimeout(() => o.success({}), 0); },
    stopLocationUpdate: () => undefined,
    onLocationChange: (fn) => listeners.location.add(fn),
    offLocationChange: (fn) => listeners.location.delete(fn),
    startCompass: (o) => setTimeout(() => (o.success && o.success({})), 10),
    stopCompass: () => undefined,
    onCompassChange: (fn) => listeners.compass.add(fn),
    offCompassChange: (fn) => listeners.compass.delete(fn),
    setNavigationBarTitle: (o) => real.post({ type: 'title', title: o.title }),
    setClipboardData: (o) => { real.post({ type: 'clipboard', data: o.data }); if (o.success) setTimeout(() => o.success({}), 0); },
    showToast: (o) => real.post({ type: 'toast', title: o.title }),
    openSetting: (o) => { if (o && o.success) setTimeout(() => o.success({ authSetting: {} }), 0); },
    showModal: (o) => { real.post({ type: 'modal', title: o.title }); if (o.success) setTimeout(() => o.success({ confirm: false, cancel: true }), 0); },
    getSetting: (o) => { if (o && o.success) setTimeout(() => o.success({ authSetting: {} }), 0); },
    // test helpers (not WeChat APIs)
    __emitLocation: (res) => listeners.location.forEach((fn) => fn(res)),
    __emitCompass: (res) => listeners.compass.forEach((fn) => fn(res)),
  };
  return wx;
}

self.WeChatEnv = { real, loadModule, wxCanvas, makeWx, log };
})();
