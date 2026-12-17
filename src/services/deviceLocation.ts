import { terrain } from '../data/campus';
import { locationSupport, pageSearch, watchCompass, watchPosition } from '../platform';
import { useAppStore } from '../state/useAppStore';
import { localToLatLon } from '../utils/coordinates';
import { appNow } from './appClock';
import { busesAt } from './busSimulation';
import type { ViewPoint } from './cameraViews';
import { fixFrom, headingFromOrientation, lengthOf, parseDemoBus, parseDemoLocation, pointAlong, progressAlong, type LocationFix } from './myLocation';
import { createOnBusTracker } from './onBus';
import { routeLegs } from './routeView';

/**
 * "My location": the device's position and compass, through the platform layer (the W3C
 * Geolocation and DeviceOrientation APIs on the website; wx.startLocationUpdate and wx.startCompass
 * in the WeChat Mini Program). Both start only when the visitor asks (a tap), and the readings go to
 * the app's store and nowhere else (D30).
 */

let stopWatch: (() => void) | null = null;
let stopCompass: (() => void) | null = null;
let demo = false;
let demoTimer: ReturnType<typeof setInterval> | null = null;
let walkTimer: ReturnType<typeof setInterval> | null = null;
const onBusTracker = createOnBusTracker();

/** A new position: check it against the simulated buses (D34), then hand it to the store. */
function applyFix(fix: LocationFix) {
  const s = useAppStore.getState();
  s.setOnBus(onBusTracker.update(fix, busesAt(appNow())));
  s.setMyFix(fix);
}

/** Fly the camera to "my location" and keep it there. */
export function showMe() {
  const s = useAppStore.getState();
  const fix = s.myFix;
  if (!fix) return;
  const [x, z] = fix.xz;
  const r = Math.max(60, Math.min(250, fix.accuracyM * 2));
  const pts: ViewPoint[] = [[x - r, terrain.heightAt(x - r, z), z], [x + r, terrain.heightAt(x + r, z), z], [x, terrain.heightAt(x, z - r), z - r], [x, terrain.heightAt(x, z + r), z + r]];
  s.requestFit(pts, { minDistance: 160 });
  s.setFollowMe(true);
}

/** The compass, thinned to turns of 2° or more and at most ten readings a second. Must start during a tap (iOS asks). */
function startCompass() {
  if (stopCompass) return;
  let last = -999;
  let lastAt = 0;
  stopCompass = watchCompass(headingFromOrientation, (h) => {
    const now = Date.now();
    const turned = Math.abs(((h - last + 540) % 360) - 180);
    if (turned < 2 || now - lastAt < 100) return;
    last = h;
    lastAt = now;
    useAppStore.getState().setMyHeading(h);
  });
}

/** Start watching the position (call from a tap). */
export function startLocating() {
  const s = useAppStore.getState();
  if (demo) return showMe();
  const support = locationSupport();
  if (support !== 'ok') return s.setMyStatus(support);
  startCompass();
  if (stopWatch !== null) return showMe();
  s.setMyStatus('locating');
  s.setFollowMe(true);
  let first = true;
  stopWatch = watchPosition(
    (lat, lon, accuracyM, timestamp) => {
      const st = useAppStore.getState();
      applyFix(fixFrom(lat, lon, accuracyM, timestamp));
      if (first) {
        first = false;
        // a route waiting for the position frames itself; otherwise show where we are
        if (!st.routePlan) showMe();
      }
    },
    (kind) => {
      const st = useAppStore.getState();
      // keep the last position on a passing timeout; give up on a refusal
      if (kind === 'denied') {
        stopLocating();
        st.setMyStatus('denied');
      } else if (!st.myFix) st.setMyStatus('error');
    },
  );
}

/** Stop watching and forget the position. */
export function stopLocating() {
  stopWatch?.();
  stopWatch = null;
  stopCompass?.();
  stopCompass = null;
  demo = false;
  if (demoTimer !== null) clearInterval(demoTimer);
  demoTimer = null;
  stopDemoWalk();
  onBusTracker.reset();
  const s = useAppStore.getState();
  s.setOnBus(null);
  s.setMyFix(null);
  s.setMyHeading(null);
  s.setFollowMe(false);
  s.setMyStatus('off');
  if (s.routeFromId === 'me') s.setRouteEnd('from', null);
  if (s.routeToId === 'me') s.setRouteEnd('to', null);
}

const demoFix = ([x, z]: [number, number], accuracyM = 8) => {
  const { lat, lon } = localToLatLon(x, z);
  return fixFrom(lat, lon, accuracyM, Date.now(), true);
};

/**
 * Demonstrations (labelled in the app): ?loc=LAT,LON puts "my location" at a point;
 * ?loc=bus:L2 rides along with a simulated bus of that line, to show the "on the bus" message.
 */
export function initDemoLocation(search = pageSearch()) {
  if (demo) return;
  const line = parseDemoBus(search);
  if (line) {
    demo = true;
    let riding: string | null = null;
    const ride = () => {
      const buses = busesAt(appNow()).filter((b) => b.lineId === line && (b.mode === 'running' || b.mode === 'at-stop'));
      const b = buses.find((v) => v.vehicleId === riding) ?? buses[0];
      if (!b) return;
      riding = b.vehicleId;
      // sit a few metres from the bus's centre, as a passenger would
      applyFix(demoFix([b.x + 2, b.z + 1]));
    };
    ride();
    demoTimer = setInterval(ride, 1000);
    return;
  }
  const p = parseDemoLocation(search);
  if (!p) return;
  demo = true;
  applyFix(fixFrom(p.lat, p.lon, 10, Date.now(), true));
}

export const isDemoLocation = () => demo;
/** riding along with a simulated bus (?loc=bus:LINE) */
export const isDemoRide = () => demoTimer !== null;

/**
 * Demonstration only: walk "my location" along the planned route at about four times walking
 * speed, so turn-by-turn navigation can be shown without going out. Labelled in the app.
 */
export function startDemoWalk() {
  if (!demo || walkTimer !== null) return;
  walkTimer = setInterval(() => {
    const s = useAppStore.getState();
    if (!s.routePlan || !s.myFix) return;
    const route = routeLegs(s.routePlan, s.routeChoice).flatMap((l, i) => (i ? l.points.slice(1) : l.points));
    // 3 m on from the nearest point of the route (it is planned again only every few metres)
    const s0 = progressAlong(route, s.myFix.xz);
    if (lengthOf(route) - s0 < 3) return stopDemoWalk();
    applyFix(demoFix(pointAlong(route, s0 + 3)));
  }, 500);
}

export function stopDemoWalk() {
  if (walkTimer !== null) clearInterval(walkTimer);
  walkTimer = null;
}

export const demoWalking = () => walkTimer !== null;
