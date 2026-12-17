import type { ReactNode } from 'react';
import { Container, containerData } from '../ui/nodes';
import { createUIRoot, type UIRoot } from '../ui/reconciler';
import { onSnapshot, queue } from '../ui/sink';

/**
 * The overlay: the labels and badges that the website draws over the 3D scene as HTML (drei
 * <Html>). Each one is its own React root of the UI renderer (as drei makes a ReactDOM root for
 * each), and the page draws them as views over the WebGL canvas, in the "ov" list of its data.
 * Positions follow the camera every frame; they are sent at most about thirty times a second.
 */

export interface OvItem {
  id: number;
  x: number;
  y: number;
  z: number;
  show: boolean;
  /** drei's center: the content is centred on the point */
  ce: boolean;
  /** style of the content wrapper (e.g. pointer-events: none) */
  ws: string;
  k: ReturnType<typeof containerData>;
}

interface Entry {
  item: Omit<OvItem, 'k'>;
  container: Container;
  root: UIRoot;
}

const entries: Entry[] = [];
let nextId = 1;
let listDirty = false;
const moved = new Set<Entry>();
let lastPositions = 0;
/** positions are sent at most this often (ms) */
const POSITION_MS = 33;

const itemData = (e: Entry): OvItem => ({ ...e.item, k: containerData(e.container) });

onSnapshot(() => {
  listDirty = false;
  moved.clear();
  return { ov: entries.map(itemData) };
});

function sendList() {
  listDirty = false;
  moved.clear();
  queue('ov', entries.map(itemData));
}

export interface Label {
  render(children: ReactNode, zNear: number, ws: string, center: boolean): void;
  place(x: number, y: number, show: boolean, z: number): void;
  remove(): void;
}

/** A new label over the map. */
export function create(): Label {
  const id = nextId++;
  const entry = {} as Entry;
  entry.item = { id, x: -9999, y: -9999, z: 0, show: false, ce: true, ws: '' };
  entry.container = new Container(() => {
    if (listDirty) return null; // the whole list is about to be sent
    const i = entries.indexOf(entry);
    return i < 0 ? null : `ov[${i}]`;
  });
  entry.root = createUIRoot(entry.container);
  entries.push(entry);
  listDirty = true;
  return {
    render(children, zNear, ws, center) {
      const it = entry.item;
      if (it.show === false && it.x === -9999) it.z = zNear;
      if (it.ws !== ws || it.ce !== center) {
        it.ws = ws;
        it.ce = center;
        const i = entries.indexOf(entry);
        if (!listDirty && i >= 0) {
          queue(`ov[${i}].ws`, ws);
          queue(`ov[${i}].ce`, center);
        }
      }
      entry.root.render(children);
    },
    place(x, y, show, z) {
      const it = entry.item;
      const rx = Math.round(x * 2) / 2;
      const ry = Math.round(y * 2) / 2;
      if (it.show === show && it.z === z && (!show || (it.x === rx && it.y === ry))) return;
      it.show = show;
      it.z = z;
      if (show) {
        it.x = rx;
        it.y = ry;
      }
      moved.add(entry);
    },
    remove() {
      entry.root.unmount();
      const i = entries.indexOf(entry);
      if (i >= 0) entries.splice(i, 1);
      moved.delete(entry);
      listDirty = true;
    },
  };
}

/** After every frame: sends the list when it changed, else the positions that moved (rate-limited). */
export function flush(force = false) {
  if (listDirty) {
    sendList();
    return;
  }
  if (!moved.size) return;
  const now = Date.now();
  if (!force && now - lastPositions < POSITION_MS) return;
  lastPositions = now;
  for (const e of moved) {
    const i = entries.indexOf(e);
    if (i < 0) continue;
    queue(`ov[${i}].show`, e.item.show);
    queue(`ov[${i}].z`, e.item.z);
    if (e.item.show) {
      queue(`ov[${i}].x`, e.item.x);
      queue(`ov[${i}].y`, e.item.y);
    }
  }
  moved.clear();
}

/** For tests: the items as the page holds them. */
export const snapshot = () => entries.map(itemData);
