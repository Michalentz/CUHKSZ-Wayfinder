import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import * as THREE from 'three';
import { styleString } from '../ui/nodes';
import * as overlay from './overlay';

/**
 * '@react-three/drei' for the WeChat Mini Program (wechat/build.mjs points the shared code's
 * imports here). Line, Edges, MapControls and PerformanceMonitor are drei's own. Html is
 * different: the website renders its children as HTML over the canvas with a ReactDOM root; a
 * Mini Program has no HTML, so here each <Html> gets a root of the UI renderer (ui/reconciler.ts)
 * and the page draws its content as views over the canvas (scene/overlay.ts). Refs to its elements
 * work as on the website: writes to el.style (display, opacity, visibility) reach the page.
 */

export { Line } from '@react-three/drei/core/Line.js';
export { Edges } from '@react-three/drei/core/Edges.js';
export { MapControls } from '@react-three/drei/core/MapControls.js';
export { PerformanceMonitor } from '@react-three/drei/core/PerformanceMonitor.js';

const v = new THREE.Vector3();
const cam = new THREE.Vector3();

interface HtmlProps {
  position?: [number, number, number];
  center?: boolean;
  zIndexRange?: [number, number];
  style?: CSSProperties;
  children?: ReactNode;
}

/** drei's <Html> for the Mini Program: the children are drawn by the page, over the canvas. */
export function Html({ position, center = false, zIndexRange = [16777271, 0], style, children }: HtmlProps) {
  const group = useRef<THREE.Group>(null);
  const label = useMemo(() => overlay.create(), []);
  const ws = styleString(style as Record<string, unknown>);
  const [zNear, zFar] = zIndexRange;

  useLayoutEffect(() => {
    label.render(children, zNear, ws, center);
  });
  useLayoutEffect(() => () => label.remove(), [label]);

  useFrame(({ camera, size }) => {
    const g = group.current;
    if (!g) return;
    v.setFromMatrixPosition(g.matrixWorld);
    // drei's stacking: nearer labels on top, within zIndexRange
    const pc = camera as THREE.PerspectiveCamera;
    const dist = v.distanceTo(cam.setFromMatrixPosition(camera.matrixWorld));
    const a = (zFar - zNear) / (pc.far - pc.near);
    const z = Math.round(a * dist + (zFar - a * pc.far));
    v.project(camera);
    const x = ((v.x + 1) / 2) * size.width;
    const y = ((1 - v.y) / 2) * size.height;
    // drawn while in front of the camera and near the screen
    const show = v.z > -1 && v.z < 1 && x > -200 && x < size.width + 200 && y > -200 && y < size.height + 200;
    label.place(x, y, show, z);
  });

  return <group ref={group} position={position} />;
}
