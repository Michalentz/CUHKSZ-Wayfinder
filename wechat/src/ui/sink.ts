/**
 * Everything the page shows goes through one setData queue: the UI tree ("ui"), the labels over the
 * map ("ov") and the compass heading. Changes made in one turn of the event loop leave as one
 * setData call, with paths such as "ui.k[0].k[2].c" so only what changed crosses to the view layer.
 */
export interface DataTarget {
  setData(data: Record<string, unknown>, done?: () => void): void;
}

let target: DataTarget | null = null;
const pending = new Map<string, unknown>();
let scheduled = false;
const snapshotters: (() => Record<string, unknown>)[] = [];

/** Puts a value at a data path; a later write to a path above it replaces the queued writes below. */
export function queue(path: string, value: unknown) {
  for (const k of pending.keys()) {
    if (k.length > path.length && k.startsWith(path) && (k[path.length] === '.' || k[path.length] === '[')) pending.delete(k);
  }
  pending.delete(path); // keeps the newest write last
  pending.set(path, value);
  schedule();
}

function schedule() {
  if (scheduled) return;
  scheduled = true;
  Promise.resolve().then(flush);
}

export function flush() {
  scheduled = false;
  if (!target || pending.size === 0) return;
  const data: Record<string, unknown> = {};
  for (const [k, v] of pending) data[k] = v;
  pending.clear();
  target.setData(data);
}

/** Producers of the whole state (the UI tree, the label list), sent in full when a page attaches. */
export function onSnapshot(fn: () => Record<string, unknown>) {
  snapshotters.push(fn);
}

/** The page whose data the queue writes to (null when it closes). */
export function attach(page: DataTarget | null) {
  target = page;
  pending.clear();
  if (!page) return;
  for (const fn of snapshotters) for (const [k, v] of Object.entries(fn())) pending.set(k, v);
  schedule();
}

export const attached = () => target !== null;
