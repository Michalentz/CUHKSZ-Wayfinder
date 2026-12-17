import { markKids, markProps, registry, WxElement } from './nodes';
import { discrete } from './reconciler';

/**
 * Events from the page's views to the React components. The page catches each tap on the innermost
 * view and passes its node id here; the event then bubbles through the host tree as it would in the
 * DOM (onClick on the button, then on its parents), followed by the browser's default action: a
 * checkbox or a <label> toggles, a <summary> opens its <details>, a link is copied (a Mini Program
 * cannot open web pages).
 */

interface Synthetic {
  type: string;
  target: unknown;
  currentTarget: unknown;
  defaultPrevented: boolean;
  key?: string;
  stopPropagation(): void;
  preventDefault(): void;
  isPropagationStopped(): boolean;
  isDefaultPrevented(): boolean;
  persist(): void;
  nativeEvent: Record<string, never>;
  timeStamp: number;
}

function synthetic(type: string, target: unknown, extra: Record<string, unknown> = {}): Synthetic {
  let stopped = false;
  const e: Synthetic = {
    type,
    target,
    currentTarget: target,
    defaultPrevented: false,
    stopPropagation: () => {
      stopped = true;
    },
    preventDefault: () => {
      e.defaultPrevented = true;
    },
    isPropagationStopped: () => stopped,
    isDefaultPrevented: () => e.defaultPrevented,
    persist: () => {},
    nativeEvent: {},
    timeStamp: Date.now(),
    ...extra,
  };
  return e;
}

function bubble(start: WxElement, prop: string, e: Synthetic) {
  for (let n: unknown = start; n instanceof WxElement; n = n.parent) {
    const handler = n.props[prop];
    if (typeof handler === 'function') {
      e.currentTarget = n;
      handler(e);
      if (e.isPropagationStopped()) return;
    }
  }
}

const DISABLEABLE = new Set(['button', 'input', 'select', 'textarea', 'fieldset']);
function isDisabled(el: WxElement) {
  for (let n: unknown = el; n instanceof WxElement; n = n.parent) if (DISABLEABLE.has(n.type) && n.props.disabled) return true;
  return false;
}

const isCheckbox = (el: WxElement) => el.type === 'input' && (el.props.type === 'checkbox' || el.props.type === 'radio');

function findCheckbox(root: WxElement): WxElement | null {
  if (isCheckbox(root)) return root;
  for (const c of root.children) if (c instanceof WxElement) {
    const hit = findCheckbox(c);
    if (hit) return hit;
  }
  return null;
}

function toggleCheckbox(cb: WxElement) {
  if (cb.props.disabled) return;
  const checked = cb.props.type === 'radio' ? true : !cb.props.checked;
  const target = { checked, value: cb.props.value ?? 'on', type: cb.props.type, id: cb.id };
  cb.props.onChange?.(synthetic('change', target));
}

function toggleDetails(d: WxElement) {
  d.open = !d.open;
  markKids(d);
  markProps(d);
  d.props.onToggle?.(synthetic('toggle', d));
}

let openLink = (href: string) => {
  wx.setClipboardData({ data: href });
};

/** Replaces what a tapped link does (tests). */
export function setLinkOpener(fn: (href: string) => void) {
  openLink = fn;
}

function defaultAction(el: WxElement) {
  if (isCheckbox(el)) return toggleCheckbox(el);
  for (let n: unknown = el; n instanceof WxElement; n = n.parent) {
    if (n.type === 'summary' && n.parent instanceof WxElement && n.parent.type === 'details') return toggleDetails(n.parent);
    if (n.type === 'label') {
      const cb = findCheckbox(n);
      if (cb) toggleCheckbox(cb);
      return;
    }
    if (n.type === 'a' && n.props.href) return openLink(String(n.props.href));
    if (n.type === 'button') return;
  }
}

/** A tap on the view with this node id. */
export function tap(uid: number) {
  const el = registry.get(uid);
  if (!(el instanceof WxElement) || isDisabled(el)) return;
  discrete(() => {
    const e = synthetic('click', el);
    bubble(el, 'onClick', e);
    if (!e.defaultPrevented) defaultAction(el);
  });
}

function input(uid: number) {
  const el = registry.get(uid);
  return el instanceof WxElement ? el : null;
}

/** Typing in an <input>. */
export function typed(uid: number, value: string) {
  const el = input(uid);
  if (!el) return;
  el.lastInput = value;
  discrete(() => {
    const e = synthetic('change', { value, id: el.id }, { currentTarget: el });
    el.props.onChange?.(e);
    el.props.onInput?.(e);
  });
}

export function focused(uid: number) {
  const el = input(uid);
  if (!el) return;
  el.focused = true;
  discrete(() => el.props.onFocus?.(synthetic('focus', el)));
}

export function blurred(uid: number) {
  const el = input(uid);
  if (!el) return;
  el.focused = false;
  markProps(el);
  discrete(() => el.props.onBlur?.(synthetic('blur', el)));
}

/** The keyboard's confirm key: Enter for the component. */
export function confirmed(uid: number) {
  const el = input(uid);
  if (!el) return;
  discrete(() => el.props.onKeyDown?.(synthetic('keydown', el, { key: 'Enter', code: 'Enter' })));
}

/** A <slider> moved (input type=range). */
export function slid(uid: number, value: number) {
  const el = input(uid);
  if (!el) return;
  discrete(() => {
    const e = synthetic('change', { value: String(value), valueAsNumber: value, id: el.id }, { currentTarget: el });
    el.props.onChange?.(e);
    el.props.onInput?.(e);
  });
}

// listeners on the whole page (taps outside a popover close it)
type DocType = 'pointerdown' | 'keydown';
const docListeners: Record<DocType, Set<(e: unknown) => void>> = { pointerdown: new Set(), keydown: new Set() };

export function listen(type: DocType, fn: (e: unknown) => void): () => void {
  docListeners[type].add(fn);
  return () => docListeners[type].delete(fn);
}

/** A finger went down somewhere on the page: on a UI view (its node id) or on the map (null). */
export function pointerDown(uid: number | null) {
  const set = docListeners.pointerdown;
  if (!set.size) return;
  const target = uid === null ? null : (registry.get(uid) ?? null);
  discrete(() => {
    for (const fn of [...set]) fn({ type: 'pointerdown', target });
  });
}
