import { queue } from './sink';
import { escapeClass } from './wxclass';

/**
 * The host tree of the Mini Program's UI renderer (ui/reconciler.ts). React renders the website's
 * own components (div, button, span, svg…) into these nodes, and they turn into plain data that the
 * page draws with WXML templates (pages/index/ui.wxml):
 *   v  a view (every HTML element)      t  text
 *   in an <input> (text, search)        sl a <slider> (input type=range)
 *   cb a checkbox drawn as a view       ic an icon: the <svg> as an image (CSS mask or background)
 *   sv a <scroll-view> (an element whose classes make it scroll: overflow-y-auto and the like)
 */
export type Kind = 'v' | 't' | 'in' | 'sl' | 'cb' | 'ic' | 'sv';

export interface UINode {
  i: number;
  n: Kind;
  c?: string;
  s?: string;
  k?: UINode[];
  v?: string | number;
  p?: string;
  pc?: string;
  f?: boolean;
  ct?: string;
  d?: boolean;
  mn?: number;
  mx?: number;
  st?: number;
  on?: boolean;
  al?: string;
  h?: string;
  sx?: boolean;
  sy?: boolean;
  /** a scroll-view's inner classes: its children's layout (flex, gap, space-y…) */
  ic?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Props = Record<string, any>;

let nextUid = 1;
export const registry = new Map<number, WxElement | WxText>();

export class Container {
  children: (WxElement | WxText)[] = [];
  /** @param prefix the data path of this tree ("ui", "ov[3]"), or null while it is not on the page */
  constructor(readonly prefix: () => string | null) {}
}

export class WxText {
  readonly uid = nextUid++;
  parent: WxElement | Container | null = null;
  hidden = false;
  constructor(public text: string) {
    registry.set(this.uid, this);
  }
}

export class WxElement {
  readonly uid = nextUid++;
  parent: WxElement | Container | null = null;
  children: (WxElement | WxText)[] = [];
  hidden = false;
  /** <details> open or closed */
  open: boolean;
  /** an <input> that should have the keyboard */
  focused = false;
  /** what the user last typed (el.value reads it until React renders the new value) */
  lastInput: string | null = null;
  /** writes through a ref (el.style.display = 'none') land here and are merged with the style prop */
  readonly style: Record<string, string>;
  private readonly overrides: Record<string, string> = {};
  private icon: string | null = null;

  constructor(
    public type: string,
    public props: Props,
    readonly inSvg: boolean,
  ) {
    registry.set(this.uid, this);
    this.open = Boolean(props.open);
    const overrides = this.overrides;
    const mark = () => markProps(this);
    this.style = new Proxy(overrides, {
      get: (t, k) => (typeof k === 'string' ? (t[k] ?? '') : undefined),
      set: (t, k, v) => {
        const key = String(k);
        const val = v === null || v === undefined ? '' : String(v);
        if ((t[key] ?? '') !== val) {
          t[key] = val;
          mark();
        }
        return true;
      },
    });
  }

  get id() {
    return (this.props.id as string | undefined) ?? '';
  }
  get value() {
    return this.lastInput ?? String(this.props.value ?? '');
  }
  get checked() {
    return Boolean(this.props.checked);
  }
  get disabled() {
    return Boolean(this.props.disabled);
  }

  contains(other: unknown): boolean {
    let n: unknown = other;
    while (n instanceof WxElement || n instanceof WxText) {
      if (n === this) return true;
      n = n.parent;
    }
    return false;
  }
  focus() {
    if (this.focused) return;
    this.focused = true;
    markProps(this);
  }
  blur() {
    if (!this.focused) return;
    this.focused = false;
    markProps(this);
  }
  scrollIntoView() {}

  overrideCss() {
    let css = '';
    for (const k in this.overrides) if (this.overrides[k] !== '') css += `${kebab(k)}:${this.overrides[k]};`;
    return css;
  }
  iconStyle() {
    if (this.icon === null) this.icon = iconCss(this);
    return this.icon;
  }
  resetIcon() {
    this.icon = null;
  }
}

// ---------------------------------------------------------------------------------------------
// styles and classes

const UNITLESS = new Set([
  'opacity', 'zIndex', 'fontWeight', 'lineHeight', 'flex', 'flexGrow', 'flexShrink', 'order', 'zoom', 'scale',
  'aspectRatio', 'columnCount', 'fillOpacity', 'strokeOpacity', 'strokeWidth', 'gridRow', 'gridColumn', 'orphans', 'widows', 'tabSize',
]);

function kebab(k: string) {
  if (k.startsWith('--')) return k;
  const s = k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
  return /^(webkit|moz|ms)-/.test(s) ? `-${s}` : s;
}

export function styleString(style: Record<string, unknown> | undefined): string {
  if (!style) return '';
  let css = '';
  for (const k in style) {
    const v = style[k];
    if (v === undefined || v === null || v === '' || typeof v === 'boolean') continue;
    css += `${kebab(k)}:${typeof v === 'number' && v !== 0 && !UNITLESS.has(k) && !k.startsWith('--') ? `${v}px` : v};`;
  }
  return css;
}

function classesOf(x: WxElement): { cls: string; ph: string } {
  const own: string[] = [`t-${x.type}`];
  const ph: string[] = [];
  for (const c of String(x.props.className ?? '').split(/\s+/)) {
    if (!c) continue;
    if (c.startsWith('placeholder:')) ph.push(`ph-${escapeClass(c)}`);
    else own.push(escapeClass(c));
  }
  if (x.props.disabled) own.push('is-disabled');
  if (x.type === 'details' && x.open) own.push('is-open');
  if (x.props['data-hud']) own.push('wf-hud');
  return { cls: own.join(' '), ph: ph.join(' ') };
}

/** Classes that lay out an element's children (escaped names, any breakpoint prefix). */
const LAYOUT = /^(?:[a-z0-9]+_c)?(?:flex|inline-flex|grid|flex-col|flex-row|flex-wrap|flex-nowrap|gap-.+|space-[xy]-.+|items-.+|justify-.+|content-.+|place-items-.+|place-content-.+|divide-.+|grid-cols-.+)$/;

function cssOf(x: WxElement) {
  return styleString(x.props.style) + x.overrideCss() + (x.hidden ? 'display:none !important;' : '');
}

// ---------------------------------------------------------------------------------------------
// icons: an <svg> becomes an image. One drawn only in currentColor is used as a CSS mask over the
// text colour, so it follows the colour of its button like the website's; others are a background.

const CAMEL_SVG = new Set(['viewBox', 'preserveAspectRatio', 'gradientUnits', 'gradientTransform', 'patternUnits', 'patternTransform', 'clipPathUnits', 'markerWidth', 'markerHeight', 'refX', 'refY', 'pathLength']);
const SKIP_SVG = new Set(['children', 'className', 'style', 'role', 'title', 'focusable', 'tabIndex', 'key', 'ref']);

function escXml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function svgMarkup(x: WxElement | WxText, root: boolean): string {
  if (x instanceof WxText) return escXml(x.text);
  let attrs = root ? ' xmlns="http://www.w3.org/2000/svg"' : '';
  for (const k in x.props) {
    const v = x.props[k];
    if (SKIP_SVG.has(k) || k.startsWith('aria-') || k.startsWith('data-') || /^on[A-Z]/.test(k) || v === undefined || v === null || v === false) continue;
    const name = k === 'xlinkHref' ? 'xlink:href' : CAMEL_SVG.has(k) ? k : k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    attrs += ` ${name}="${escXml(String(v))}"`;
  }
  if (!root && x.props.style) attrs += ` style="${escXml(styleString(x.props.style))}"`;
  return `<${x.type}${attrs}>${x.children.map((c) => svgMarkup(c, false)).join('')}</${x.type}>`;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** base64 of a string's UTF-8 bytes (no btoa in a Mini Program) */
export function base64(text: string): string {
  const bytes: number[] = [];
  for (const ch of text) {
    let c = ch.codePointAt(0)!;
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else {
      bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      c = 0;
    }
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
  }
  return out;
}

function iconCss(svg: WxElement): string {
  const markup = svgMarkup(svg, true);
  if (markup.includes('currentColor')) {
    const url = `url(data:image/svg+xml;base64,${base64(markup.replace(/currentColor/g, '#000'))})`;
    return `-webkit-mask:${url} center/contain no-repeat;mask:${url} center/contain no-repeat;background-color:currentColor;`;
  }
  return `background:url(data:image/svg+xml;base64,${base64(markup)}) center/contain no-repeat;`;
}

// ---------------------------------------------------------------------------------------------
// data for the page

/** The children the page draws: a closed <details> shows only its <summary>. */
export function kidsOf(x: WxElement): (WxElement | WxText)[] {
  if (x.type === 'details' && !x.open) return x.children.filter((c) => c instanceof WxElement && c.type === 'summary');
  return x.children;
}

/** The node's own fields (no children), with every optional field present so a path update can clear it. */
function fieldsOf(x: WxElement): UINode {
  const p = x.props;
  const { cls, ph } = classesOf(x);
  const s = cssOf(x);
  if (x.type === 'svg') return { i: x.uid, n: 'ic', c: cls, s: s + x.iconStyle() };
  if (x.type === 'input') {
    const type = String(p.type ?? 'text');
    if (type === 'range') {
      return { i: x.uid, n: 'sl', c: cls, s, mn: Number(p.min ?? 0), mx: Number(p.max ?? 100), st: Number(p.step ?? 1), v: Number(p.value ?? p.defaultValue ?? 0), d: Boolean(p.disabled) };
    }
    if (type === 'checkbox' || type === 'radio') return { i: x.uid, n: 'cb', c: cls, s, on: Boolean(p.checked), d: Boolean(p.disabled) };
    return {
      i: x.uid, n: 'in', c: cls, s, v: String(p.value ?? p.defaultValue ?? ''), p: String(p.placeholder ?? ''), pc: ph,
      f: x.focused, ct: type === 'search' ? 'search' : 'done', d: Boolean(p.disabled),
    };
  }
  const al = String(p['aria-label'] ?? p.title ?? '');
  const h = String(p['data-hud'] ?? '');
  // a page that does not scroll scrolls its panels best as WeChat's own <scroll-view>
  const classes = ` ${String(p.className ?? '')} `;
  const sy = /\s(overflow-y-auto|overflow-y-scroll|overflow-auto|overflow-scroll)\s/.test(classes);
  const sx = /\s(overflow-x-auto|overflow-x-scroll|overflow-auto|overflow-scroll)\s/.test(classes);
  if (sx || sy) {
    // a scroll-view wraps its children in its own elements, so their layout moves to an inner view
    const outer: string[] = [];
    const inner: string[] = [];
    for (const c of cls.split(' ')) (LAYOUT.test(c) ? inner : outer).push(c);
    if (sx) inner.push('wf-sx');
    return { i: x.uid, n: 'sv', c: outer.join(' '), s, al, h, sx, sy, ic: inner.join(' ') };
  }
  return { i: x.uid, n: 'v', c: cls, s, al, h };
}

/** What the page last received for each element, so a re-render sends only the fields that changed. */
const sentFields = new WeakMap<WxElement, UINode>();

export function toData(x: WxElement | WxText): UINode {
  if (x instanceof WxText) return { i: x.uid, n: 't', v: x.hidden ? '' : x.text };
  const node = fieldsOf(x);
  sentFields.set(x, { ...node });
  if (node.n === 'v' || node.n === 'sv') node.k = kidsOf(x).map(toData);
  return node;
}

export const containerData = (c: Container) => c.children.map(toData);

/** The node's data path ("ui.k[0].k[3]"), or null when the page does not draw it. */
function pathOf(x: WxElement | WxText | Container): string | null {
  if (x instanceof Container) return x.prefix();
  const parts: string[] = [];
  let n: WxElement | WxText = x;
  for (;;) {
    const parent: WxElement | Container | null = n.parent;
    if (!parent) return null;
    if (parent instanceof Container) {
      const i = parent.children.indexOf(n);
      const pre = parent.prefix();
      if (i < 0 || pre === null) return null;
      parts.push(`.k[${i}]`);
      return pre + parts.reverse().join('');
    }
    if (parent.type === 'svg' || parent.inSvg) return null;
    const i = kidsOf(parent).indexOf(n);
    if (i < 0) return null;
    parts.push(`.k[${i}]`);
    n = parent;
  }
}

// ---------------------------------------------------------------------------------------------
// changes → setData paths

const dirtyKids = new Set<WxElement | Container>();
const dirtyProps = new Set<WxElement | WxText>();
let scheduled = false;
const afterFlush: (() => void)[] = [];

function svgRoot(x: WxElement | WxText): WxElement | null {
  let n: WxElement | Container | null = x instanceof WxText ? x.parent : x;
  while (n instanceof WxElement) {
    if (n.type === 'svg') return n;
    n = n.parent;
  }
  return null;
}

export function markProps(x: WxElement | WxText) {
  const inIcon = x instanceof WxText ? x.parent instanceof WxElement && (x.parent.inSvg || x.parent.type === 'svg') : x.inSvg;
  if (inIcon) {
    const svg = svgRoot(x);
    if (svg) {
      svg.resetIcon();
      dirtyProps.add(svg);
    }
  } else {
    if (x instanceof WxElement && x.type === 'svg') x.resetIcon();
    dirtyProps.add(x);
  }
  schedule();
}

export function markKids(x: WxElement | Container) {
  if (x instanceof WxElement && (x.inSvg || x.type === 'svg')) {
    const svg = svgRoot(x);
    if (svg) markProps(svg);
    return;
  }
  dirtyKids.add(x);
  schedule();
}

function schedule() {
  if (scheduled) return;
  scheduled = true;
  Promise.resolve().then(flushChanges);
}

function underDirtyKids(x: WxElement | WxText | Container): boolean {
  let n = x instanceof Container ? null : x.parent;
  while (n) {
    if (dirtyKids.has(n)) return true;
    n = n instanceof Container ? null : n.parent;
  }
  return false;
}

const FIELDS: (keyof UINode)[] = ['n', 'c', 's', 'v', 'p', 'pc', 'f', 'ct', 'd', 'mn', 'mx', 'st', 'on', 'al', 'h', 'sx', 'sy', 'ic'];

export function flushChanges() {
  scheduled = false;
  for (const x of dirtyKids) {
    if (underDirtyKids(x)) continue;
    const path = pathOf(x);
    if (path === null) continue;
    queue(`${path}.k`, x instanceof Container ? containerData(x) : kidsOf(x).map(toData));
  }
  for (const x of dirtyProps) {
    if (underDirtyKids(x)) continue;
    const path = pathOf(x);
    if (path === null) continue;
    if (x instanceof WxText) {
      queue(`${path}.v`, x.hidden ? '' : x.text);
      continue;
    }
    const node = fieldsOf(x);
    const last = sentFields.get(x);
    const kindChanged = !last || last.n !== node.n;
    for (const f of FIELDS) {
      if (!(f in node)) continue;
      // (an input's value is sent back even while typing, so the page's data always holds what the
      // input shows; otherwise clearing it later would look like no change to WeChat)
      if (!kindChanged && node[f] === last[f] && !(f === 'v' && node.n === 'in')) continue;
      queue(`${path}.${f}`, node[f]);
    }
    sentFields.set(x, node);
  }
  dirtyKids.clear();
  dirtyProps.clear();
  for (const fn of afterFlush) fn();
}

/** Runs after each batch of UI changes reaches the queue (the page measures the panels then). */
export function onFlushed(fn: () => void) {
  afterFlush.push(fn);
}

/** Elements by their id attribute (focusById). */
export function findById(id: string): WxElement | null {
  for (const n of registry.values()) if (n instanceof WxElement && n.props.id === id && n.parent) return n;
  return null;
}
