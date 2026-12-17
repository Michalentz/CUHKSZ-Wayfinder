import type { ReactNode } from 'react';

/**
 * 'react-dom' for the Mini Program (wechat/build.mjs points imports here). The shared UI uses one
 * thing from it, createPortal (the time-and-lighting panel); a portal is a plain object that the
 * reconciler rendering it understands, here the UI renderer (ui/reconciler.ts) whose containers
 * come from platform.portalTarget().
 */
const REACT_PORTAL_TYPE = Symbol.for('react.portal');

export function createPortal(children: ReactNode, container: unknown, key?: string | null) {
  return { $$typeof: REACT_PORTAL_TYPE, key: key === undefined || key === null ? null : String(key), children, containerInfo: container, implementation: null };
}

export function flushSync<T>(fn: () => T): T {
  return fn();
}

export default { createPortal, flushSync };
