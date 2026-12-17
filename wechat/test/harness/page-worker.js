/* global WeChatEnv */
importScripts('./wechat-env.js');

/**
 * Runs the Mini Program's page (lib/core.js → indexPage) as WeChat would: Page() options with
 * setData and createSelectorQuery, onLoad with the launch query, onReady, and the page's event
 * handlers called with WeChat-shaped events. setData patches go to harness/page.html, which draws
 * them; SelectorQuery requests are answered by page.html from its layout.
 */
const { real, loadModule, wxCanvas, makeWx, log } = WeChatEnv;
let core;
let page;
let canvasNode;
let size;
let frames = 0;
const queries = new Map();
let nextQuery = 1;

function selectorQuery() {
  const reqs = [];
  const q = {
    select: (sel) => ({ fields: (f) => (reqs.push({ sel, all: false, f }), q), boundingClientRect: () => (reqs.push({ sel, all: false, f: { rect: true, size: true } }), q) }),
    selectAll: (sel) => ({ fields: (f) => (reqs.push({ sel, all: true, f }), q), boundingClientRect: () => (reqs.push({ sel, all: true, f: { rect: true, size: true } }), q) }),
    in: () => q,
    exec(cb) {
      // the canvas node: here, not across to the page
      if (reqs.length === 1 && reqs[0].sel === '#map' && reqs[0].f.node) {
        setTimeout(() => cb([{ node: canvasNode, width: size.width, height: size.height }]), 0);
        return q;
      }
      const id = nextQuery++;
      queries.set(id, cb);
      real.post({ type: 'query', id, reqs: reqs.map((r) => ({ sel: r.sel, all: r.all })) });
      return q;
    },
  };
  return q;
}

function makePage() {
  const p = Object.create(core.indexPage);
  p.data = JSON.parse(JSON.stringify(core.indexPage.data));
  p.setData = (d, cb) => {
    // (top-level fields are kept, as WeChat keeps this.data; the page reads "cv" back)
    for (const [k, v] of Object.entries(d)) if (!/[.[]/.test(k)) p.data[k] = v;
    real.post({ type: 'data', patch: d });
    if (cb) setTimeout(cb, 0);
  };
  p.createSelectorQuery = selectorQuery;
  return p;
}

const ev = (i, detail = {}) => ({ currentTarget: { dataset: { i } }, target: { dataset: { i } }, detail });

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'start') {
      size = { width: m.width, height: m.height };
      const wx = makeWx(m);
      self.__wx = wx;
      core = await loadModule('/miniprogram/lib/core.js', wx);
      // app.js
      core.setRequireAsync(async (p) => loadModule(`/miniprogram/${p.replace(/^\.\//, '')}`, wx));
      // counts the frames drawn: on the page's canvas, or in the simulator on the off-screen one
      const counted = (node) => {
        const raf = node.requestAnimationFrame;
        node.requestAnimationFrame = (cb) => raf((t) => { frames++; cb(t); });
        return node;
      };
      if (m.sim) {
        const make = wx.createOffscreenCanvas;
        wx.createOffscreenCanvas = (o) => (o.type === 'webgl' ? counted(make(o)) : make(o));
      } else canvasNode = counted(wxCanvas(m.canvas));
      page = makePage();
      const t0 = Date.now();
      page.onLoad(m.query);
      page.onReady();
      const waitFirst = () => (frames > 0 ? log('log', [`scene started in ${Date.now() - t0} ms`]) : setTimeout(waitFirst, 50));
      waitFirst();
      setInterval(() => real.post({ type: 'frames', frames }), 500);
    } else if (m.type === 'queryResult') {
      const cb = queries.get(m.id);
      queries.delete(m.id);
      if (cb) cb(m.res);
    } else if (m.type === 'touch') {
      page[{ start: 'ts', move: 'tm', end: 'te', cancel: 'tc' }[m.phase]](m.event);
    } else if (m.type === 'ui') {
      // a WeChat event on a UI view: u (tap), down, ui (input), uf, ub, uc, us (slider)
      const i = m.i === null ? undefined : m.i;
      page[m.handler](m.handler === 'down' ? { currentTarget: { dataset: {} }, target: { dataset: { i } }, detail: {} } : ev(i, m.detail));
    } else if (m.type === 'store') {
      core.useAppStore.getState()[m.fn](...(m.args || []));
    } else if (m.type === 'location') {
      self.__wx.__emitLocation(m.res);
    } else if (m.type === 'state') {
      const s = core.useAppStore.getState();
      const value = {};
      for (const k of m.keys) value[k] = s[k];
      if (m.insets) value.insets = core.hudInsets({ width: size.width, height: size.height });
      real.post({ type: 'answer', id: m.id, value: JSON.parse(JSON.stringify(value)) });
    }
  } catch (err) {
    log('error', [err]);
  }
};
