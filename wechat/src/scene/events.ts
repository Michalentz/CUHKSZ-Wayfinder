/**
 * Pointer events for the 3D scene in the Mini Program. React Three Fiber (taps on buildings,
 * buses and stops) and the map controls (drag, pinch, twist) listen for DOM pointer events on an
 * element. A WebGL canvas in a Mini Program is not an element and has no listeners; it only
 * reports touches to the page. So the page passes its canvas touches here, they become pointer
 * events, and a small stand-in element hands them to whoever listens.
 */

type Listener = (e: unknown) => void;

export class SceneElement {
  readonly style: Record<string, string> = {};
  clientWidth = 0;
  clientHeight = 0;
  private readonly listeners = new Map<string, Set<Listener>>();
  /** the map controls listen for moves and releases on the document; here that is the same element */
  get ownerDocument() {
    return this;
  }
  get parentElement() {
    return null;
  }
  setSize(w: number, h: number) {
    this.clientWidth = w;
    this.clientHeight = h;
  }
  addEventListener(type: string, fn: Listener) {
    let set = this.listeners.get(type);
    if (!set) this.listeners.set(type, (set = new Set()));
    set.add(fn);
  }
  removeEventListener(type: string, fn: Listener) {
    this.listeners.get(type)?.delete(fn);
  }
  dispatchEvent(e: { type: string }) {
    for (const fn of [...(this.listeners.get(e.type) ?? [])]) {
      try {
        fn(e);
      } catch (err) {
        console.error(err);
      }
    }
    return true;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, x: 0, y: 0, width: this.clientWidth, height: this.clientHeight, right: this.clientWidth, bottom: this.clientHeight };
  }
  setPointerCapture() {}
  releasePointerCapture() {}
  hasPointerCapture() {
    return false;
  }
  getRootNode() {
    return this;
  }
  contains() {
    return true;
  }
  focus() {}
}

/** A touch as the canvas reports it: x and y in CSS px from the canvas's top left. */
export interface CanvasTouch { identifier: number; x?: number; y?: number; clientX?: number; clientY?: number }
export interface CanvasTouchEvent { touches: CanvasTouch[]; changedTouches: CanvasTouch[] }

const TAP_MOVE_PX = 8;
const TAP_MS = 500;

export function createTouchBridge(el: SceneElement) {
  const starts = new Map<number, { x: number; y: number; t: number }>();
  let gestureTouches = 0;
  const xy = (t: CanvasTouch) => [t.x ?? t.clientX ?? 0, t.y ?? t.clientY ?? 0] as const;
  const event = (type: string, t: CanvasTouch, primary: boolean) => {
    const [x, y] = xy(t);
    return {
      type, pointerId: t.identifier + 1, pointerType: 'touch', isPrimary: primary,
      clientX: x, clientY: y, offsetX: x, offsetY: y, pageX: x, pageY: y, screenX: x, screenY: y,
      button: 0, buttons: type === 'pointerup' || type === 'click' || type === 'pointercancel' ? 0 : 1,
      pressure: 0.5, width: 1, height: 1, deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false,
      target: el, currentTarget: el, timeStamp: Date.now(),
      preventDefault() {}, stopPropagation() {},
    };
  };
  return {
    start(e: CanvasTouchEvent) {
      if (starts.size === 0) gestureTouches = 0;
      for (const t of e.changedTouches) {
        const [x, y] = xy(t);
        starts.set(t.identifier, { x, y, t: Date.now() });
        gestureTouches++;
        el.dispatchEvent(event('pointerdown', t, starts.size === 1));
      }
    },
    move(e: CanvasTouchEvent) {
      for (const t of e.changedTouches) el.dispatchEvent(event('pointermove', t, t.identifier === [...starts.keys()][0]));
    },
    end(e: CanvasTouchEvent) {
      for (const t of e.changedTouches) {
        el.dispatchEvent(event('pointerup', t, starts.size === 1));
        const s = starts.get(t.identifier);
        starts.delete(t.identifier);
        const [x, y] = xy(t);
        // a tap: one finger, barely moved, quickly lifted
        if (s && gestureTouches === 1 && starts.size === 0 && Math.hypot(x - s.x, y - s.y) < TAP_MOVE_PX && Date.now() - s.t < TAP_MS) {
          el.dispatchEvent(event('click', t, true));
        }
      }
    },
    cancel(e: CanvasTouchEvent) {
      for (const t of e.changedTouches) {
        el.dispatchEvent(event('pointercancel', t, false));
        starts.delete(t.identifier);
      }
      gestureTouches = 2; // no tap from a cancelled gesture
    },
  };
}
