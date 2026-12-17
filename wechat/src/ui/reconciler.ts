import { createContext, type ReactNode } from 'react';
// React Three Fiber bundles react-reconciler (0.34, for React 19.3); wechat/build.mjs exposes its
// factory as this module so the UI renderer shares that copy instead of bundling a second one.
import { createReconciler } from 'wf:react-reconciler';
import { Container, markKids, markProps, registry, WxElement, WxText, type Props } from './nodes';

/**
 * The Mini Program's UI renderer: react-reconciler with a host config whose "DOM" is ui/nodes.ts.
 * It renders the website's own UI components unchanged (TopBar, SidePanel, the cards, the
 * navigation overlay…), and the labels inside the 3D scene's <Html>.
 */

const NoEventPriority = 0;
export const DiscreteEventPriority = 2;
const DefaultEventPriority = 32;
let currentUpdatePriority = NoEventPriority;

interface HostContext {
  svg: boolean;
}
const ROOT_CONTEXT: HostContext = { svg: false };
const SVG_CONTEXT: HostContext = { svg: true };

function append(parent: WxElement | Container, child: WxElement | WxText) {
  const i = parent.children.indexOf(child);
  if (i >= 0) parent.children.splice(i, 1);
  parent.children.push(child);
  child.parent = parent;
}

function insert(parent: WxElement | Container, child: WxElement | WxText, before: WxElement | WxText) {
  const i = parent.children.indexOf(child);
  if (i >= 0) parent.children.splice(i, 1);
  const at = parent.children.indexOf(before);
  parent.children.splice(at < 0 ? parent.children.length : at, 0, child);
  child.parent = parent;
}

function remove(parent: WxElement | Container, child: WxElement | WxText) {
  const i = parent.children.indexOf(child);
  if (i >= 0) parent.children.splice(i, 1);
  child.parent = null;
}

const noop = () => {};

const hostConfig = {
  isPrimaryRenderer: true,
  warnsIfNotActing: false,
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  supportsMicrotasks: true,
  scheduleMicrotask: (fn: () => void) => {
    Promise.resolve().then(fn);
  },
  scheduleTimeout: setTimeout,
  cancelTimeout: clearTimeout,
  noTimeout: -1,

  getRootHostContext: () => ROOT_CONTEXT,
  getChildHostContext: (parent: HostContext, type: string) => (parent.svg || type === 'svg' ? SVG_CONTEXT : ROOT_CONTEXT),

  createInstance: (type: string, props: Props, _root: Container, ctx: HostContext) => new WxElement(type, props, ctx.svg && type !== 'svg'),
  createTextInstance: (text: string) => new WxText(text),
  appendInitialChild: (parent: WxElement, child: WxElement | WxText) => append(parent, child),
  finalizeInitialChildren: () => false,
  shouldSetTextContent: () => false,
  getPublicInstance: (x: WxElement | WxText) => x,

  prepareForCommit: () => null,
  resetAfterCommit: noop,
  preparePortalMount: noop,

  appendChild(parent: WxElement, child: WxElement | WxText) {
    append(parent, child);
    markKids(parent);
  },
  appendChildToContainer(c: Container, child: WxElement | WxText) {
    append(c, child);
    markKids(c);
  },
  insertBefore(parent: WxElement, child: WxElement | WxText, before: WxElement | WxText) {
    insert(parent, child, before);
    markKids(parent);
  },
  insertInContainerBefore(c: Container, child: WxElement | WxText, before: WxElement | WxText) {
    insert(c, child, before);
    markKids(c);
  },
  removeChild(parent: WxElement, child: WxElement | WxText) {
    remove(parent, child);
    markKids(parent);
  },
  removeChildFromContainer(c: Container, child: WxElement | WxText) {
    remove(c, child);
    markKids(c);
  },
  clearContainer(c: Container) {
    for (const child of c.children) child.parent = null;
    c.children = [];
    markKids(c);
  },

  commitUpdate(x: WxElement, _type: string, oldProps: Props, newProps: Props) {
    x.props = newProps;
    if (x.type === 'details' && newProps.open !== oldProps.open && newProps.open !== undefined) {
      x.open = Boolean(newProps.open);
      markKids(x);
    }
    if (x.type === 'input' && newProps.value !== oldProps.value && String(newProps.value) !== x.lastInput) x.lastInput = null;
    markProps(x);
  },
  commitTextUpdate(x: WxText, _old: string, text: string) {
    x.text = text;
    markProps(x);
  },
  resetTextContent: noop,
  commitMount: noop,
  hideInstance(x: WxElement) {
    x.hidden = true;
    markProps(x);
  },
  unhideInstance(x: WxElement) {
    x.hidden = false;
    markProps(x);
  },
  hideTextInstance(x: WxText) {
    x.hidden = true;
    markProps(x);
  },
  unhideTextInstance(x: WxText) {
    x.hidden = false;
    markProps(x);
  },
  detachDeletedInstance(x: WxElement | WxText) {
    registry.delete(x.uid);
  },

  getInstanceFromNode: () => null,
  beforeActiveInstanceBlur: noop,
  afterActiveInstanceBlur: noop,
  prepareScopeUpdate: noop,
  getInstanceFromScope: () => null,
  shouldAttemptEagerTransition: () => false,
  trackSchedulerEvent: noop,
  resolveEventType: () => null,
  resolveEventTimeStamp: () => -1.1,
  requestPostPaintCallback: noop,
  maySuspendCommit: () => false,
  maySuspendCommitOnUpdate: () => false,
  maySuspendCommitInSyncRender: () => false,
  preloadInstance: () => true,
  startSuspendingCommit: () => null,
  suspendInstance: noop,
  waitForCommitToBeReady: () => null,
  getSuspendedCommitReason: () => null,
  NotPendingTransition: null,
  HostTransitionContext: createContext(null),
  setCurrentUpdatePriority(p: number) {
    currentUpdatePriority = p;
  },
  getCurrentUpdatePriority: () => currentUpdatePriority,
  resolveUpdatePriority: () => (currentUpdatePriority !== NoEventPriority ? currentUpdatePriority : DefaultEventPriority),
  resetFormInstance: noop,
  rendererPackageName: 'wayfinder-wechat-ui',
  rendererVersion: '1.0.0',

  // view transitions and gestures: nothing to animate, commit straight away (as R3F does)
  applyViewTransitionName: noop,
  restoreViewTransitionName: noop,
  cancelViewTransitionName: noop,
  cancelRootViewTransitionName: noop,
  restoreRootViewTransitionName: noop,
  InstanceMeasurement: null,
  measureInstance: () => null,
  measureClonedInstance: () => null,
  wasInstanceInViewport: () => true,
  hasInstanceChanged: () => false,
  hasInstanceAffectedParent: () => false,
  suspendOnActiveViewTransition: noop,
  startViewTransition(
    _s: unknown, _r: unknown, _t: unknown, mutation: () => void, layout: () => void, _after: unknown, spawned: () => void,
    _passive: unknown, _error: unknown, _blocked: unknown, finished?: () => void,
  ) {
    mutation();
    layout();
    finished?.();
    spawned();
    return null;
  },
  startGestureTransition(_s: unknown, _r: unknown, _tl: unknown, _a: unknown, _b: unknown, _t: unknown, mutation: () => void, animate: () => void, _e: unknown, finished?: () => void) {
    mutation();
    animate();
    finished?.();
    return null;
  },
  stopViewTransition: noop,
  addViewTransitionFinishedListener: (_t: unknown, cb: () => void) => cb(),
  createViewTransitionInstance: () => null,
  getCurrentGestureOffset() {
    throw new Error('gesture transitions are not supported');
  },
  cloneMutableInstance: (x: WxElement) => x,
  cloneMutableTextInstance: (x: WxText) => x,
  cloneRootViewTransitionContainer() {
    throw new Error('not supported');
  },
  removeRootViewTransitionClone() {
    throw new Error('not supported');
  },
  createFragmentInstance: () => null,
  updateFragmentInstanceFiber: noop,
  commitNewChildToFragmentInstance: noop,
  deleteChildFromFragmentInstance: noop,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const reconciler: any = createReconciler(hostConfig);

const logError = (e: unknown) => console.error(e);

export interface UIRoot {
  container: Container;
  render(children: ReactNode): void;
  unmount(): void;
}

/** A React root that renders into a host container (the page's UI, or one label over the map). */
export function createUIRoot(container: Container): UIRoot {
  const fiber = reconciler.createContainer(container, 1, null, false, null, '', logError, logError, logError, null);
  return {
    container,
    render: (children) => reconciler.updateContainer(children, fiber, null, null),
    unmount: () => reconciler.updateContainer(null, fiber, null, null),
  };
}

/** Runs a user action (a tap, typing) at React's discrete priority, so its re-render is immediate. */
export function discrete<T>(fn: () => T): T {
  const prev = currentUpdatePriority;
  currentUpdatePriority = DiscreteEventPriority;
  try {
    return fn();
  } finally {
    currentUpdatePriority = prev;
  }
}

/** Applies pending discrete updates now (after an event handler). */
export const flushSyncWork = () => reconciler.flushSyncWork?.();
