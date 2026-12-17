/**
 * Browser globals the shared code and its libraries expect, provided for the WeChat Mini Program,
 * whose JavaScript runs without a window or a document. wechat/build.mjs injects these: every free
 * use of `requestAnimationFrame`, `cancelAnimationFrame`, `performance` and `URLSearchParams` in the
 * bundle (React, React Three Fiber, three.js, the app) refers to the exports below.
 *
 * Deliberately NOT provided: `window`, `document`, `navigator`, `self`. Libraries test for those to
 * decide whether there is a DOM, and there is none.
 */

type FrameCallback = (time: number) => void;
interface FrameSource {
  requestAnimationFrame(cb: FrameCallback): number;
  cancelAnimationFrame(id: number): void;
}

let source: FrameSource | null = null;
const afterFrame: (() => void)[] = [];
const T0 = Date.now();

/** The WebGL canvas drives the frames once the scene has one (its requestAnimationFrame follows the display). */
export function bindFrameSource(canvas: FrameSource | null) {
  source = canvas;
}

/** Run `fn` after every animation frame (the 3D overlay labels are sent to the page then). */
export function onAfterFrame(fn: () => void) {
  afterFrame.push(fn);
}

function runAfterFrame() {
  for (const fn of afterFrame) {
    try {
      fn();
    } catch (e) {
      console.error(e);
    }
  }
}

/** Timeouts stand in for frames until the canvas exists; their ids are kept apart from the canvas's. */
const timeoutIds = new Map<number, ReturnType<typeof setTimeout>>();
let nextTimeoutId = -1;

export function requestAnimationFrame(cb: FrameCallback): number {
  const wrapped = (t?: number) => {
    cb(typeof t === 'number' ? t : performance.now());
    runAfterFrame();
  };
  if (source) return source.requestAnimationFrame(wrapped);
  const id = nextTimeoutId--;
  timeoutIds.set(id, setTimeout(() => { timeoutIds.delete(id); wrapped(); }, 16));
  return id;
}

export function cancelAnimationFrame(id: number) {
  const t = timeoutIds.get(id);
  if (t !== undefined) {
    clearTimeout(t);
    timeoutIds.delete(id);
  } else source?.cancelAnimationFrame(id);
}

/** Milliseconds since the app started (monotonic enough for animation; Date has 1 ms steps). */
export const performance = {
  now: () => Date.now() - T0,
  timeOrigin: T0,
  mark: () => undefined,
  measure: () => undefined,
};

const decode = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
};

/** The part of URLSearchParams the app uses (get and has, on a query string). */
export class URLSearchParams {
  private readonly entries = new Map<string, string>();
  constructor(init: string = '') {
    const q = String(init).replace(/^\?/, '');
    for (const part of q.split('&')) {
      if (!part) continue;
      const i = part.indexOf('=');
      const key = decode(i < 0 ? part : part.slice(0, i));
      if (!this.entries.has(key)) this.entries.set(key, i < 0 ? '' : decode(part.slice(i + 1)));
    }
  }
  get(key: string): string | null {
    return this.entries.has(key) ? this.entries.get(key)! : null;
  }
  has(key: string): boolean {
    return this.entries.has(key);
  }
}

// Newer built-ins the shared code uses, for older iOS and Android WebViews' JavaScript engines.
/* eslint-disable no-extend-native */
const AP = Array.prototype as unknown as Record<string, unknown>;
if (!AP.at) {
  AP.at = function at(this: unknown[], n: number) {
    const i = Math.trunc(n) || 0;
    return this[i < 0 ? this.length + i : i];
  };
}
if (!AP.findLast) {
  AP.findLast = function findLast(this: unknown[], f: (v: unknown, i: number, a: unknown[]) => boolean) {
    for (let i = this.length - 1; i >= 0; i--) if (f(this[i], i, this)) return this[i];
    return undefined;
  };
}
if (!AP.findLastIndex) {
  AP.findLastIndex = function findLastIndex(this: unknown[], f: (v: unknown, i: number, a: unknown[]) => boolean) {
    for (let i = this.length - 1; i >= 0; i--) if (f(this[i], i, this)) return i;
    return -1;
  };
}
const O = Object as unknown as Record<string, unknown>;
if (!O.hasOwn) O.hasOwn = (o: object, k: PropertyKey) => Object.prototype.hasOwnProperty.call(o, k);
const SP = String.prototype as unknown as Record<string, unknown>;
if (!SP.replaceAll) {
  SP.replaceAll = function replaceAll(this: string, a: string | RegExp, b: string) {
    return typeof a === 'string' ? this.split(a).join(b) : this.replace(a, b);
  };
}
if (!AP.flat) {
  AP.flat = function flat(this: unknown[], depth = 1): unknown[] {
    const out: unknown[] = [];
    const add = (a: unknown[], d: number) => {
      for (const v of a) if (Array.isArray(v) && d > 0) add(v, d - 1);
      else out.push(v);
    };
    add(this, depth);
    return out;
  };
}
if (!AP.flatMap) {
  AP.flatMap = function flatMap(this: unknown[], f: (v: unknown, i: number, a: unknown[]) => unknown) {
    const out: unknown[] = [];
    this.forEach((v, i, a) => {
      const r = f(v, i, a);
      if (Array.isArray(r)) out.push(...r);
      else out.push(r);
    });
    return out;
  };
}
if (!O.fromEntries) {
  O.fromEntries = (entries: Iterable<[PropertyKey, unknown]>) => {
    const o: Record<PropertyKey, unknown> = {};
    for (const [k, v] of entries) o[k] = v;
    return o;
  };
}

// Intl: JavaScriptCore on iOS has it; some Android engines in WeChat do not. The app formats two
// things with it (a date heading in the shuttle panel, the device clock in the lighting panel);
// where it is missing, this stand-in covers those two, in English and Chinese. (Injected like the
// globals above: every free use of Intl in the bundle refers to the export.)
const nativeIntl: typeof Intl | undefined = typeof Intl !== 'undefined' ? Intl : undefined;
let IntlStandIn: unknown = nativeIntl;
if (!nativeIntl) {
  const WEEKDAYS = { en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], zh: ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'] };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const pad = (n: number) => String(n).padStart(2, '0');
  const zoneName = (d: Date) => {
    const m = -d.getTimezoneOffset();
    return `GMT${m >= 0 ? '+' : '-'}${Math.floor(Math.abs(m) / 60)}${Math.abs(m) % 60 ? `:${pad(Math.abs(m) % 60)}` : ''}`;
  };
  class Formatter {
    private readonly zh: boolean;
    constructor(locale?: string, private readonly o: Record<string, unknown> = {}) {
      this.zh = String(locale ?? '').startsWith('zh');
    }
    formatToParts(date: Date | number = new Date()) {
      const d = new Date(date);
      const utc = this.o.timeZone === 'UTC';
      const day = utc ? d.getUTCDate() : d.getDate();
      const month = utc ? d.getUTCMonth() : d.getMonth();
      const wd = utc ? d.getUTCDay() : d.getDay();
      const parts: { type: string; value: string }[] = [];
      if (this.o.hour) {
        parts.push({ type: 'hour', value: pad(d.getHours()) }, { type: 'literal', value: ':' }, { type: 'minute', value: pad(d.getMinutes()) });
      } else if (this.o.weekday || this.o.month) {
        if (this.zh) parts.push({ type: 'literal', value: `${month + 1}月${day}日${this.o.weekday ? WEEKDAYS.zh[wd] : ''}` });
        else parts.push({ type: 'literal', value: `${this.o.weekday ? `${WEEKDAYS.en[wd]} ` : ''}${day} ${MONTHS[month]}` });
      }
      if (this.o.timeZoneName) parts.push({ type: 'literal', value: ' ' }, { type: 'timeZoneName', value: zoneName(d) });
      return parts;
    }
    format(date: Date | number = new Date()) {
      return this.formatToParts(date).map((p) => p.value).join('');
    }
    resolvedOptions() {
      return { locale: this.zh ? 'zh-CN' : 'en-GB', timeZone: zoneName(new Date()) };
    }
  }
  // callable with or without `new`, as the real one (the lighting panel calls Intl.DateTimeFormat())
  function DateTimeFormat(locale?: string, o?: Record<string, unknown>) {
    return new Formatter(locale, o);
  }
  IntlStandIn = { DateTimeFormat };
}
export { IntlStandIn as Intl };
