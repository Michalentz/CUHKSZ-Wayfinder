import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { buildingById, terrain } from '../../data/campus';
import { geography } from '../../data/geography';
import { LANDMARKS, PLACES, placeById, walkGraph } from '../../data/navigation';
import { LINES } from '../../data/transport/routes';
import { STOPS } from '../../data/transport/stops';
import { useCampusNow } from '../../hooks/useCampusNow';
import { AREA_LABEL, useT, type Strings } from '../../i18n/strings';
import { TEMPLATES, towardsOf } from '../../services/busSimulation';
import type { ViewPoint } from '../../services/cameraViews';
import { campusClock, formatHM } from '../../services/campusTime';
import { startLocating } from '../../services/deviceLocation';
import { startNavigation } from '../../services/navigationMode';
import { arrowRelative, distanceToCampus, headingAlong, lengthOf, MY_LOCATION_ID, nearestPlace, onCampus, type LocationFix } from '../../services/myLocation';
import { searchPlaces, type Place } from '../../services/places';
import type { BusOption, TripPlan } from '../../services/tripPlanner';
import { chosenOption, routeLegs } from '../../services/routeView';
import { bearing, walkSteps, type WalkStep } from '../../services/walkDirections';
import { useAppStore, type Language } from '../../state/useAppStore';
import type { XZ } from '../../types/geography';
import type { WalkPath } from '../../types/navigation';
import type { Platform } from '../../types/transport';
import { LineBadge } from '../Transport/badges';
import { focusById, viewportWidth } from '../../platform';

export const hm = (epoch: number) => formatHM(Math.floor(campusClock(epoch).minutes));
export const mins = (s: number) => Math.max(1, Math.round(s / 60));

export function placeName(p: Place, lang: Language): string {
  return lang === 'zh' ? p.nameZh ?? p.nameEn : p.nameEn;
}
/** The name of a route end: a place, or "my location". */
export function endName(id: string | null, t: Strings, lang: Language): string {
  if (id === MY_LOCATION_ID) return t.myLocation;
  const p = id ? placeById.get(id) : undefined;
  return p ? placeName(p, lang) : '';
}
export const platformName = (p: Platform, lang: Language) =>
  lang === 'zh' ? p.nameZh ?? STOPS[p.stopId].nameZh : p.nameEn ?? STOPS[p.stopId].nameEn;

/** Fly the camera to a few points of a route (a step, a stop). */
export function showPoints(pts: XZ[]) {
  if (!pts.length) return;
  const vp = pts.map(([x, z]) => [x, terrain.heightAt(x, z), z] as ViewPoint);
  useAppStore.getState().requestFit(vp, { minDistance: 80 });
  if (viewportWidth() < 768) useAppStore.getState().setPanelOpen(false);
}

/** Start the directions to (or from) a place: used by the building and stop cards. */
export function directionsWith(placeId: string, which: 'from' | 'to') {
  const s = useAppStore.getState();
  s.clearSelection();
  s.setPanelTab('directions');
  s.setRouteEnd(which, placeId);
}

function PlaceIcon({ kind }: { kind: Place['kind'] }) {
  if (kind === 'me') {
    return (
      <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-blue-600" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="12" cy="12" r="6.5" /><circle cx="12" cy="12" r="2.4" fill="currentColor" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      </svg>
    );
  }
  if (kind === 'stop') {
    return (
      <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <rect x="5" y="3" width="14" height="14" rx="3" /><path d="M5 11h14M8 21v-4M16 21v-4" />
      </svg>
    );
  }
  if (kind === 'gate') {
    return (
      <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M4 21V7l8-4 8 4v14M9 21v-7h6v7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M4 21V5l8-2v18M12 7l8 3v11M3 21h18" />
    </svg>
  );
}

/** A start or destination field: type to search buildings, stops and gates. */
function PlaceField({ which }: { which: 'from' | 'to' }) {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const placeId = useAppStore((s) => (which === 'from' ? s.routeFromId : s.routeToId));
  const setEnd = useAppStore((s) => s.setRouteEnd);
  const selectedBuilding = useAppStore((s) => s.selectedBuildingId);
  const myStatus = useAppStore((s) => s.myStatus);
  const hasFix = useAppStore((s) => Boolean(s.myFix));
  const shown = endName(placeId, t, lang);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchPlaces(PLACES, query, 8), [query]);
  const selectedPlace = selectedBuilding ? placeById.get(`b:${selectedBuilding}`) : undefined;

  const pick = (p: Place) => {
    setEnd(which, p.id);
    setQuery('');
    setOpen(false);
  };
  const pickMe = () => {
    // a tap: the browser may ask for permission now
    if (!hasFix || myStatus !== 'on') startLocating();
    setEnd(which, MY_LOCATION_ID);
    setQuery('');
    setOpen(false);
  };

  const label = which === 'from' ? t.from : t.to;
  return (
    <div className="relative">
      <label className="flex items-center gap-2 rounded-xl border border-black/5 bg-white/90 px-2.5 py-1.5 shadow-inner focus-within:ring-2 focus-within:ring-brand/40">
        <span
          className={`grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold text-white ${which === 'from' ? 'bg-emerald-600' : 'bg-rose-600'}`}
          aria-hidden
        >
          {which === 'from' ? 'A' : 'B'}
        </span>
        <span className="sr-only">{label}</span>
        <input
          ref={input}
          id={`route-${which}-input`}
          type="text"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          value={open || !shown ? query : shown}
          placeholder={which === 'from' ? t.chooseStart : t.chooseDestination}
          onFocus={() => { setOpen(true); setQuery(''); setActive(0); }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => { setQuery(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            else if (e.key === 'Enter' && results[active]) { e.preventDefault(); pick(results[active]); input.current?.blur(); }
            else if (e.key === 'Escape') { setOpen(false); input.current?.blur(); }
          }}
          className="min-w-0 flex-1 bg-transparent py-1 text-sm text-ink outline-none placeholder:text-ink-soft/70"
        />
        {placeId && !open && (
          <button type="button" onClick={() => setEnd(which, null)} className="rounded-lg p-1 text-ink-soft hover:bg-black/5 hover:text-ink" aria-label={`${t.clearField} ${label}`}>
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        )}
      </label>
      {open && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-xl bg-white p-1 shadow-xl ring-1 ring-black/10">
          {!query.trim() && placeId !== MY_LOCATION_ID && (
            <li role="option" aria-selected={false}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={pickMe} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-medium text-blue-700 hover:bg-blue-50">
                <PlaceIcon kind="me" />
                {t.myLocation}
              </button>
            </li>
          )}
          {!query.trim() && selectedPlace && (
            <li role="option" aria-selected={false}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(selectedPlace)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-medium text-brand hover:bg-brand/8">
                <PlaceIcon kind="building" />
                {t.useSelected(placeName(selectedPlace, lang))}
              </button>
            </li>
          )}
          {query.trim() && results.length === 0 && <li className="px-2 py-2 text-sm text-ink-soft">{t.noPlaceMatch} “{query}”</li>}
          {results.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-brand/8 ${i === active ? 'bg-brand/10' : ''}`}
              >
                <PlaceIcon kind={p.kind} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{placeName(p, lang)}</span>
                  <span className="block truncate text-xs text-ink-soft">
                    {t.placeKind[p.kind]}{p.area ? ` · ${AREA_LABEL[p.area][lang]}` : ''}{lang === 'zh' ? (p.nameEn !== placeName(p, lang) ? ` · ${p.nameEn}` : '') : p.nameZh ? ` · ${p.nameZh}` : ''}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function stepText(s: WalkStep, t: Strings, lang: Language, destination: string): string {
  const dist = t.distance(s.distanceM);
  const along = s.universityDrive && s.along !== 'crossing' && s.along !== 'steps' ? t.universityDrivePavement : t.alongLabel[s.along ?? 'path'];
  const name = s.name ? t.namedWay(lang === 'zh' ? s.name : s.nameEn ?? s.name) : '';
  const extra = `${name}${s.covered ? t.covered : ''}`;
  const landmark = s.landmarkId ? buildingById.get(s.landmarkId) : undefined;
  const by = landmark ? t.byLandmark(lang === 'zh' ? landmark.nameZh ?? landmark.nameEn : landmark.nameEn) : '';
  switch (s.kind) {
    case 'depart':
      if (s.along === 'crossing') return s.universityDrive ? t.stepCrossDrive(dist) : t.stepCross(dist);
      if (s.along === 'steps') return t.stepSteps(t.turnLabel.straight, dist);
      return t.stepDepart(t.heading[s.heading ?? 'n'], along + extra, dist);
    case 'turn': return t.stepTurn(t.turnLabel[s.turn ?? 'straight'], along + extra, dist) + by;
    case 'steps': return t.stepSteps(t.turnLabel[s.turn ?? 'straight'], dist) + by;
    case 'cross': return (s.universityDrive ? t.stepCrossDrive(dist) : t.stepCross(dist)) + by;
    case 'arrive': return t.stepArrive(destination);
  }
}

export function TurnIcon({ step, className = 'size-5 shrink-0 text-brand' }: { step: WalkStep; className?: string }) {
  const cls = className;
  if (step.kind === 'arrive') {
    return <svg viewBox="0 0 24 24" className={cls.includes('text-white') ? cls : `${cls} text-rose-600`} fill="currentColor" aria-hidden><path d="M12 2C8 2 5 5.1 5 9c0 5.3 7 13 7 13s7-7.7 7-13c0-3.9-3-7-7-7Zm0 9.6A2.6 2.6 0 1 1 12 6.4a2.6 2.6 0 0 1 0 5.2Z" /></svg>;
  }
  if (step.kind === 'steps') {
    return <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M3 20h5v-5h5v-5h5V5h3" /></svg>;
  }
  if (step.kind === 'cross') {
    return <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden><path d="M6 4v16M10 4v16M14 4v16M18 4v16" strokeDasharray="2.5 2.5" /></svg>;
  }
  const rot: Record<string, number> = { straight: 0, 'slight-left': -40, 'slight-right': 40, left: -90, right: 90, 'sharp-left': -135, 'sharp-right': 135 };
  const deg = step.kind === 'depart' ? 0 : rot[step.turn ?? 'straight'];
  return (
    <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: `rotate(${deg}deg)` }} aria-hidden>
      <path d="M12 20V5M6 11l6-6 6 6" />
    </svg>
  );
}

function WalkStepList({ path, destination }: { path: WalkPath; destination: string }) {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const steps = useMemo(() => walkSteps(path, walkGraph, LANDMARKS), [path]);
  const first = steps[0];
  const last = steps[steps.length - 1];
  return (
    <ol className="space-y-0.5">
      {steps.map((s, i) => (
        <li key={i}>
          <button
            type="button"
            onClick={() => showPoints(s.points.length ? s.points : [s.at])}
            className="flex w-full items-start gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-brand/8"
            title={t.showStep}
          >
            <TurnIcon step={s} />
            <span className="min-w-0 flex-1 text-[13px] leading-snug text-ink">
              {stepText(s, t, lang, destination)}
              {s === first && (s.connectorM ?? 0) >= 5 && <span className="block text-[12px] text-ink-soft">{t.unmappedStart(t.distance(s.connectorM!))}</span>}
              {s === last && (s.connectorM ?? 0) >= 5 && <span className="block text-[12px] text-ink-soft">{t.unmappedEnd(t.distance(s.connectorM!))}</span>}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function BusSteps({ bus, destination }: { bus: BusOption; destination: string }) {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const tpl = TEMPLATES[bus.lineId];
  const line = LINES[bus.lineId];
  const i = tpl.calls.indexOf(bus.board);
  const j = tpl.calls.indexOf(bus.alight);
  const towards = STOPS[towardsOf(tpl, i)];
  const boardName = platformName(bus.board.platform, lang);
  const alightName = platformName(bus.alight.platform, lang);
  const lineName = lang === 'zh' ? line.nameZh : line.nameEn;
  return (
    <div className="space-y-2">
      <WalkStepList path={bus.walkTo} destination={boardName} />
      <button
        type="button"
        onClick={() => showPoints(bus.ridePoints)}
        className="flex w-full items-start gap-2.5 rounded-xl px-2 py-2 text-left ring-1 ring-black/5 hover:bg-brand/8"
        style={{ backgroundColor: `${line.colour}14` }}
      >
        <LineBadge line={line} />
        <span className="min-w-0 flex-1 text-[13px] leading-snug text-ink">
          <span className="block font-semibold">{t.stepBoard(lineName, boardName, lang === 'zh' ? towards.nameZh : towards.nameEn)}</span>
          <span className="block text-ink-soft">{t.busAt(hm(bus.boardAt), bus.boardTimeKind === 'timetable' ? t.timetableTime : t.estimated)}</span>
          <span className="block">{t.stepRide(j - i, mins((bus.alightAt - bus.boardAt) / 1000))}</span>
          <span className="block font-semibold">{t.stepAlight(alightName)} · ~{hm(bus.alightAt)}</span>
        </span>
      </button>
      <WalkStepList path={bus.walkFrom} destination={destination} />
    </div>
  );
}

/** A big arrow: with a compass, relative to where the phone points; without, as on the map. */
function GuideArrow({ bearingDeg, fix }: { bearingDeg: number; fix: LocationFix }) {
  const t = useT();
  const heading = useAppStore((s) => s.myHeading);
  const compass = heading !== null && !fix.demo;
  const transform = compass ? `rotate(${arrowRelative(bearingDeg, heading).toFixed(0)}deg)` : `rotate(calc(var(--wf-heading, 0deg) + ${bearingDeg.toFixed(0)}deg))`;
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <div className="grid size-14 place-items-center rounded-full bg-blue-600 text-white shadow-md" title={compass ? t.arrowCompass : t.arrowMap}>
        <svg viewBox="0 0 24 24" className="size-9 transition-transform duration-300" style={{ transform }} fill="currentColor" aria-hidden>
          <path d="M12 2 19 20l-7-4-7 4Z" />
        </svg>
      </div>
    </div>
  );
}

/** Live guidance at the top of a route that starts at "my location". */
function MyGuidance({ plan, choice, fix, destination }: { plan: TripPlan; choice: number; fix: LocationFix; destination: string }) {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const heading = useAppStore((s) => s.myHeading);
  const bus = chosenOption(plan, choice);
  const walk = bus ? bus.walkTo : plan.walk;
  const steps = useMemo(() => (walk ? walkSteps(walk, walkGraph, LANDMARKS) : []), [walk]);
  const route = useMemo(() => routeLegs(plan, choice).flatMap((l, i) => (i ? l.points.slice(1) : l.points)), [plan, choice]);
  if (!walk) return null;
  const arriveAt = bus ? bus.arriveAt : plan.at + walk.seconds * 1000;
  const left = lengthOf(route);
  const near = walk.distanceM < 20;
  let main: string;
  let then: string | null = null;
  if (near && !bus) main = t.guideArrived(destination);
  else if (near && bus) main = t.guideAtStop(lang === 'zh' ? LINES[bus.lineId].nameZh : LINES[bus.lineId].nameEn, platformName(bus.board.platform, lang), hm(bus.boardAt));
  else {
    main = stepText(steps[0], t, lang, bus ? platformName(bus.board.platform, lang) : destination);
    if (steps[1]) then = stepText(steps[1], t, lang, bus ? platformName(bus.board.platform, lang) : destination);
  }
  return (
    <section aria-live="polite" className="mb-3 rounded-2xl bg-blue-50 p-3 ring-1 ring-blue-200">
      <div className="flex items-start gap-3">
        {!(near && !bus) && <GuideArrow bearingDeg={headingAlong(route, fix.xz)} fix={fix} />}
        <div className="min-w-0 flex-1 text-[13px] leading-snug text-ink">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-800">{t.guideNext}</p>
          <p className="font-semibold">{main}</p>
          {then && <p className="mt-1 text-ink-soft"><span className="font-semibold">{t.guideThen}:</span> {then}</p>}
          {!(near && !bus) && <p className="mt-1 text-xs text-ink-soft">{t.guideLeft(t.distance(left), mins((arriveAt - plan.at) / 1000))} · {t.arriveAt(hm(arriveAt))}</p>}
        </div>
      </div>
      <p className="mt-2 text-[11px] leading-snug text-ink-soft">
        {fix.demo ? t.demoLocation : `${t.myLocation}: ${t.accuracy(Math.round(fix.accuracyM))}.`} {t.replanNote} {heading !== null && !fix.demo ? t.arrowCompass : t.arrowMap}
      </p>
    </section>
  );
}

/** "My location" too far from the campus paths: the direction to the nearest gate, in a straight line. */
/**
 * "My location" is off the campus (owner, Prompt 15, D38): say so, and ask for a starting point
 * (or destination) on the campus. The nearest gate, in a straight line, is offered as one.
 */
function OffCampus({ fix, which }: { fix: LocationFix; which: 'from' | 'to' }) {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const setEnd = useAppStore((s) => s.setRouteEnd);
  const gate = nearestPlace(PLACES, fix.xz, 'gate');
  const away = distanceToCampus(geography.campusAreas, fix.xz);
  const choose = () => {
    setEnd(which, null);
    setTimeout(() => focusById(`route-${which}-input`), 0);
  };
  return (
    <section role="alert" className="mb-3 rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-300">
      <div className="flex items-start gap-3">
        {gate && <GuideArrow bearingDeg={bearing(fix.xz, gate.place.anchor)} fix={fix} />}
        <div className="min-w-0 flex-1 text-[13px] leading-snug text-ink">
          <p className="text-[15px] font-bold text-amber-950">{t.notOnCampus}</p>
          <p className="mt-0.5">{which === 'from' ? t.notOnCampusStart(t.distance(away)) : t.notOnCampusEnd(t.distance(away))}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={choose} className="rounded-lg bg-brand px-2.5 py-1 text-xs font-semibold text-white shadow-sm hover:bg-brand/90">
              {which === 'from' ? t.chooseCampusStart : t.chooseCampusEnd}
            </button>
            {gate && which === 'from' && (
              <button type="button" onClick={() => setEnd('from', gate.place.id)} className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-brand ring-1 ring-brand/30 hover:bg-brand/5">
                {t.fromGate(placeName(gate.place, lang))}
              </button>
            )}
          </div>
          {gate && <p className="mt-2 text-ink-soft">{t.nearestGate(placeName(gate.place, lang), t.distance(gate.distanceM))}</p>}
        </div>
      </div>
      <p className="mt-2 text-[11px] leading-snug text-ink-soft">{t.straightLineNote} {fix.demo ? t.demoLocation : t.locPrivacy}</p>
    </section>
  );
}

export function DirectionsPanel() {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const fromId = useAppStore((s) => s.routeFromId);
  const toId = useAppStore((s) => s.routeToId);
  const plan = useAppStore((s) => s.routePlan);
  const choice = useAppStore((s) => s.routeChoice);
  const choose = useAppStore((s) => s.chooseRoute);
  const swap = useAppStore((s) => s.swapRouteEnds);
  const clear = useAppStore((s) => s.clearRoute);
  const refresh = useAppStore((s) => s.refreshRoute);
  const now = useCampusNow(30_000);

  // bus options move on with the clock
  useEffect(() => {
    if (useAppStore.getState().routePlan) refresh();
  }, [now, refresh]);

  const destination = endName(toId, t, lang);
  const fix = useAppStore((s) => s.myFix);
  const myStatus = useAppStore((s) => s.myStatus);
  const fromMe = fromId === MY_LOCATION_ID;
  const toMe = toId === MY_LOCATION_ID;
  // "my location" off the campus: no route from (or to) it, and the panel says why (D38)
  const offCampus = (fromMe || toMe) && fix ? !onCampus(geography.campusAreas, walkGraph, fix.xz) : false;
  const walkArrive = plan?.walk ? plan.at + plan.walk.seconds * 1000 : Infinity;
  const fastest = plan ? Math.min(walkArrive, ...plan.buses.map((b) => b.arriveAt)) : Infinity;
  const chosenBus = plan && choice >= 0 ? plan.buses[choice] : undefined;
  const lineName = (id: keyof typeof LINES) => (lang === 'zh' ? LINES[id].nameZh : LINES[id].nameEn);
  const stopName = (id: keyof typeof STOPS) => (lang === 'zh' ? STOPS[id].nameZh : STOPS[id].nameEn);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative mx-3 mb-2 space-y-1.5">
        <PlaceField which="from" />
        <PlaceField which="to" />
        <div className="flex items-center justify-end gap-1">
          <button type="button" onClick={swap} disabled={!fromId && !toId} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-black/5 hover:text-ink disabled:opacity-40" aria-label={t.swapEnds} title={t.swapEnds}>
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" /></svg>
            {t.swapEnds}
          </button>
          {(fromId || toId) && (
            <button type="button" onClick={clear} className="rounded-lg px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-black/5 hover:text-ink">
              {t.clearRoute}
            </button>
          )}
        </div>
      </div>

      {toId && (plan?.walk || fromMe) && !offCampus && (
        <div className="mx-3 mb-2">
          <button
            type="button"
            onClick={startNavigation}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-800"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden><path d="M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7z" /></svg>
            {t.navStartLong}
          </button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {fix && offCampus && <OffCampus fix={fix} which={fromMe ? 'from' : 'to'} />}
        {fromMe && !fix && (myStatus === 'locating' || myStatus === 'on') && <p className="px-1 py-3 text-sm text-ink-soft">{t.locating}</p>}
        {fromMe && plan && fix && <MyGuidance plan={plan} choice={choice} fix={fix} destination={destination} />}
        {!plan && !offCampus && !(fromMe && (fix || myStatus === 'locating')) && <p className="px-1 py-3 text-sm leading-relaxed text-ink-soft">{t.directionsHint}</p>}
        {plan && !plan.walk && <p className="px-1 py-3 text-sm text-ink-soft">{t.noRoute}</p>}
        {plan?.walk && (
          <>
            <h3 className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{t.options}</h3>
            <div role="radiogroup" aria-label={t.options} className="space-y-1.5">
              <button
                type="button"
                role="radio"
                aria-checked={choice === -1}
                onClick={() => choose(-1)}
                className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left ring-1 transition ${choice === -1 ? 'bg-white ring-brand/50 shadow-sm' : 'bg-white/50 ring-black/5 hover:bg-white/80'}`}
              >
                <svg viewBox="0 0 24 24" className="size-6 shrink-0 text-violet-600" fill="currentColor" aria-hidden>
                  <circle cx="13" cy="4" r="2" /><path d="M10.5 8.5 8 20h2.2l1.6-7 2.2 2.2V20h2v-6l-2.2-2.3.7-3.2A6 6 0 0 0 19 11V9a4 4 0 0 1-3.4-1.9l-1-1.6A2 2 0 0 0 12.9 5.5L8 7.5V12h2V8.9z" />
                </svg>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="text-sm font-bold text-ink">{t.walk} · {t.min(mins(plan.walk.seconds))}</span>
                    {walkArrive <= fastest && <span className="rounded-full bg-emerald-100 px-1.5 text-[10px] font-semibold text-emerald-800">{t.fastest}</span>}
                  </span>
                  <span className="block text-xs text-ink-soft">
                    {t.distance(plan.walk.distanceM)} · {t.climb(Math.round(plan.walk.climbM), Math.round(plan.walk.descentM))}
                  </span>
                </span>
                <span className="text-right text-xs text-ink-soft tabular-nums">{t.arriveAt(hm(walkArrive))}</span>
              </button>
              {plan.buses.map((b, k) => {
                const line = LINES[b.lineId];
                return (
                  <button
                    key={b.lineId}
                    type="button"
                    role="radio"
                    aria-checked={choice === k}
                    onClick={() => choose(k)}
                    className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left ring-1 transition ${choice === k ? 'bg-white ring-brand/50 shadow-sm' : 'bg-white/50 ring-black/5 hover:bg-white/80'}`}
                  >
                    <LineBadge line={line} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="truncate text-sm font-bold text-ink">{t.min(mins((b.arriveAt - plan.at) / 1000))}</span>
                        {b.arriveAt <= fastest && b.arriveAt < walkArrive && <span className="rounded-full bg-emerald-100 px-1.5 text-[10px] font-semibold text-emerald-800">{t.fastest}</span>}
                        {b.disputed && <span className="rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-900">!</span>}
                      </span>
                      <span className="block truncate text-xs text-ink-soft">{t.busLegSummary(mins(b.walkTo.seconds), mins((b.alightAt - b.boardAt) / 1000), mins(b.walkFrom.seconds))}</span>
                      <span className="block truncate text-xs text-ink-soft">{b.leaveAt <= plan.at + 60_000 ? t.leaveNow : t.leaveAt(hm(b.leaveAt))}</span>
                    </span>
                    <span className="text-right text-xs text-ink-soft tabular-nums">{t.arriveAt(hm(b.arriveAt))}</span>
                  </button>
                );
              })}
            </div>
            {plan.buses.length === 0 && plan.walk.distanceM > 400 && <p className="mt-2 px-1 text-xs text-ink-soft">{t.walkingQuicker}</p>}
            {plan.untimed.map((u) => (
              <p key={u.lineId} className="mt-2 px-1 text-xs text-ink-soft">{t.untimedLine(lineName(u.lineId), stopName(u.board), stopName(u.alight))}</p>
            ))}
            {plan.buses.length === 0 && plan.noBusSoon.filter((l) => l !== 'L1-late').map((l) => (
              <p key={l} className="mt-1 px-1 text-xs text-ink-soft">{t.noBusSoon(lineName(l))}</p>
            ))}
            {chosenBus?.disputed && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-950 ring-1 ring-amber-200">{t.disputedStop}</p>}

            <h3 className="mb-1 mt-4 px-1 text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{t.steps}</h3>
            {chosenBus ? <BusSteps bus={chosenBus} destination={destination} /> : <WalkStepList path={plan.walk} destination={destination} />}

            <div className="mt-4 space-y-1 border-t border-black/5 px-1 pt-2 text-[11px] leading-snug text-ink-soft">
              <p>{t.walkTimeNote}</p>
              <p>{t.unmappedNote}</p>
              {plan.buses.length > 0 && <p>{t.busTimesNote}</p>}
              {plan.buses.length > 0 && <p className="font-semibold">{t.simulationNotice}</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
