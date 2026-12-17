import { createElement } from 'react';
import './strings-mp';
import { startDemoClock } from '../../src/services/appClock';
import { useAppStore } from '../../src/state/useAppStore';
import { isDevTools, onHeading, pageSearch, setHudRects, setLaunchQuery, type HudRole } from './platform';
import { answerPrivacy, openPrivacyGuide, watchPrivacy } from './privacy';
import { frameCanvas } from './scene/frames';
import { startScene, type SceneHandle, type WxCanvas } from './scene/runtime';
import type { CanvasTouchEvent } from './scene/events';
import { AppMP } from './ui/AppMP';
import * as events from './ui/events';
import { onFlushed } from './ui/nodes';
import { createUIRoot, type UIRoot } from './ui/reconciler';
import { uiContainer } from './ui/root';
import { attach, queue } from './ui/sink';

/**
 * The one page (pages/index): the WebGL canvas with the 3D campus, the labels over it, and the
 * website's UI drawn from the "ui" tree. pages/index/index.js passes this object to Page().
 */

interface PageInstance {
  data: Record<string, unknown>;
  setData(data: Record<string, unknown>, done?: () => void): void;
  createSelectorQuery(): WechatMiniprogram.SelectorQuery;
}

interface TapEvent {
  currentTarget: { dataset: { i?: string | number } };
  target?: { dataset?: { i?: string | number } };
  detail: { value?: string | number };
}

let ui: UIRoot | null = null;
let scene: SceneHandle | null = null;
let page: PageInstance | null = null;
let measureTimer: ReturnType<typeof setTimeout> | null = null;

// An input that loses focus while a finger is still down waits for the finger to lift, so a tap on
// a suggestion below it is handled before the list closes. (The website keeps the focus with
// onMouseDown preventDefault; a Mini Program has no mousedown.)
let fingerDown = false;
let heldBlur: { id: number; timer: ReturnType<typeof setTimeout> } | null = null;
function releaseBlur() {
  if (!heldBlur) return;
  const { id, timer } = heldBlur;
  heldBlur = null;
  clearTimeout(timer);
  setTimeout(() => events.blurred(id), 60);
}
let unsubscribe: (() => void) | null = null;

/** The website's Tailwind breakpoints (sm 640, md 768, lg 1024, xl 1280) as classes on the page root. */
export function rootClass(width: number, reduced: boolean) {
  const c = ['wf-page'];
  if (width >= 640) c.push('bp-sm');
  if (width >= 768) c.push('bp-md');
  if (width >= 1024) c.push('bp-lg');
  if (width >= 1280) c.push('bp-xl');
  if (reduced) c.push('wf-reduced');
  return c.join(' ');
}

const idOf = (e: TapEvent) => Number(e.currentTarget.dataset.i);

function windowSize() {
  const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
  return { width: w.windowWidth, height: w.windowHeight };
}

/** Measures the views tagged data-hud (panels, cards, the top bar), as the website does with the DOM. */
function measureSoon() {
  if (measureTimer) clearTimeout(measureTimer);
  measureTimer = setTimeout(() => {
    measureTimer = null;
    if (!page) return;
    page
      .createSelectorQuery()
      .selectAll('.wf-hud')
      .fields({ dataset: true, rect: true, size: true }, () => {})
      .exec((res: unknown[]) => {
        const list = (res[0] ?? []) as { dataset: { hud?: string }; top: number; bottom: number; left: number; right: number; width: number; height: number }[];
        setHudRects(list.filter((r) => r.dataset?.hud).map((r) => ({ role: r.dataset.hud as HudRole, top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height })));
      });
  }, 120);
}

onFlushed(measureSoon);

export const indexPage = {
  data: { ui: { k: [] }, ov: [], root: 'wf-page', heading: '0deg', error: '', privacy: null, cv: '', frame: '' },

  onLoad(this: PageInstance, query: Record<string, string | undefined>) {
    page = this;
    // ?at= and ?loc= demo links arrive as the page's launch query (the website reads location.search)
    setLaunchQuery(query ?? {});
    startDemoClock(pageSearch());
    // first: attaching sends the whole UI and label lists and drops anything queued before
    attach(this);
    const { width } = windowSize();
    // the map: a WebGL canvas on phones; in the simulator an image of frames drawn off screen
    queue('cv', isDevTools() ? 'img' : 'webgl');
    const setRoot = () => queue('root', rootClass(width, useAppStore.getState().reducedMotion));
    setRoot();
    unsubscribe = useAppStore.subscribe((s, prev) => {
      if (s.reducedMotion !== prev.reducedMotion) setRoot();
    });
    let lastHeading = 0;
    onHeading((deg) => {
      const now = Date.now();
      if (now - lastHeading < 50) return;
      lastHeading = now;
      queue('heading', `${deg.toFixed(1)}deg`);
    });
    watchPrivacy();
    if (!ui) {
      ui = createUIRoot(uiContainer);
      ui.render(createElement(AppMP));
    }
  },

  onReady(this: PageInstance) {
    const start = async (canvas: WxCanvas, width: number, height: number) => {
      try {
        scene = await startScene(canvas, width, height, { onError: (e) => console.error(e) });
      } catch (e) {
        console.error(e);
        this.setData({ error: `The 3D map could not start: ${(e as Error).message ?? e}` });
      }
    };
    // the simulator: no canvas on the page (scene/frames.ts)
    if (isDevTools()) {
      const { width, height } = windowSize();
      void start(frameCanvas(width, height), width, height);
      return;
    }
    // (the canvas is drawn once the page has its "cv" field, which may be a moment after onReady)
    const find = (tries: number) =>
      this.createSelectorQuery()
        .select('#map')
        .fields({ node: true, size: true }, () => {})
        .exec((res: ({ node: WxCanvas; width: number; height: number } | null)[]) => {
          const hit = res[0];
          if (hit?.node) void start(hit.node, hit.width, hit.height);
          else if (tries > 0) setTimeout(() => find(tries - 1), 100);
          else this.setData({ error: 'The 3D map needs WebGL, which this device does not offer.' });
        });
    find(30);
  },

  onResize(this: PageInstance) {
    const { width, height } = windowSize();
    queue('root', rootClass(width, useAppStore.getState().reducedMotion));
    scene?.resize(width, height);
    measureSoon();
  },

  onUnload() {
    scene?.stop();
    scene = null;
    ui?.unmount();
    ui = null;
    unsubscribe?.();
    onHeading(null);
    attach(null);
    page = null;
  },

  onShareAppMessage() {
    return { title: 'CUHK-SZ Wayfinder', path: '/pages/index/index' };
  },

  // UI events (pages/index/ui.wxml)
  u(e: TapEvent) {
    events.tap(idOf(e));
  },
  down(e: TapEvent) {
    fingerDown = true;
    const i = e.target?.dataset?.i;
    events.pointerDown(i === undefined || i === '' ? null : Number(i));
  },
  up() {
    fingerDown = false;
    releaseBlur();
  },
  ui(e: TapEvent) {
    events.typed(idOf(e), String(e.detail.value ?? ''));
  },
  uf(e: TapEvent) {
    events.focused(idOf(e));
  },
  ub(e: TapEvent) {
    const id = idOf(e);
    if (heldBlur) releaseBlur();
    if (fingerDown) {
      // (and if the finger's lift never reaches the page, the blur goes through anyway)
      heldBlur = { id, timer: setTimeout(releaseBlur, 1500) };
    } else {
      setTimeout(() => events.blurred(id), 60);
    }
  },
  uc(e: TapEvent) {
    events.confirmed(idOf(e));
  },
  us(e: TapEvent) {
    events.slid(idOf(e), Number(e.detail.value));
  },

  // the privacy sheet (pages/index/index.wxml, src/privacy.ts)
  privacyYes() {
    answerPrivacy(true);
  },
  privacyNo() {
    answerPrivacy(false);
  },
  privacyRead() {
    openPrivacyGuide();
  },

  // the map (pages/index/index.wxml: the canvas's touch events)
  ts(e: CanvasTouchEvent) {
    scene?.touch.start(e);
  },
  tm(e: CanvasTouchEvent) {
    scene?.touch.move(e);
  },
  te(e: CanvasTouchEvent) {
    scene?.touch.end(e);
  },
  tc(e: CanvasTouchEvent) {
    scene?.touch.cancel(e);
  },
};
