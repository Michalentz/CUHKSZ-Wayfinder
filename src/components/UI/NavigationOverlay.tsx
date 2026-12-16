import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LANDMARKS, PLACES, walkGraph } from '../../data/navigation';
import { LINES } from '../../data/transport/routes';
import { STOPS } from '../../data/transport/stops';
import { useCampusNow } from '../../hooks/useCampusNow';
import { useT, type Strings } from '../../i18n/strings';
import { busesAt, TEMPLATES, towardsOf } from '../../services/busSimulation';
import { demoWalking, isDemoLocation, isDemoRide, startDemoWalk, stopDemoWalk } from '../../services/deviceLocation';
import { distanceToCampus, lengthOf, MY_LOCATION_ID, nearestPlace, onCampus, progressAlong, routeDirection, type LocationFix } from '../../services/myLocation';
import { geography } from '../../data/geography';
import { fallBackToPreview, navCamera, replacedStart, stopNavigation } from '../../services/navigationMode';
import type { BusMatch } from '../../services/onBus';
import { appNow } from '../../services/appClock';
import { chosenOption, clockReplanDue, routeLegs } from '../../services/routeView';
import type { TripPlan } from '../../services/tripPlanner';
import { bearing, walkSteps } from '../../services/walkDirections';
import { useAppStore, type Language } from '../../state/useAppStore';
import type { XZ } from '../../types/geography';
import { LineBadge } from '../Transport/badges';
import { endName, hm, mins, placeName, platformName, showPoints, stepText, TurnIcon } from './DirectionsPanel';

interface Banner {
  icon: ReactNode;
  /** large: the distance to the next turn, or a short status */
  big: string;
  text: string;
  then?: string;
  /** a second line of the instruction itself (on the bus: the stop to get off at, or the next stop) */
  sub?: string;
  tone: 'go' | 'bus' | 'done' | 'wait';
  /** changes when there is something new to say */
  sayKey: string;
  bearing: number | null;
}

const lineName = (id: keyof typeof LINES, lang: Language) => (lang === 'zh' ? LINES[id].nameZh : LINES[id].nameEn);
const WHITE_ICON = 'size-10 shrink-0 text-white';

function PinIcon() {
  return <svg viewBox="0 0 24 24" className={WHITE_ICON} fill="currentColor" aria-hidden><path d="M12 2C8 2 5 5.1 5 9c0 5.3 7 13 7 13s7-7.7 7-13c0-3.9-3-7-7-7Zm0 9.6A2.6 2.6 0 1 1 12 6.4a2.6 2.6 0 0 1 0 5.2Z" /></svg>;
}

function Arrow({ deg }: { deg: number }) {
  return (
    <svg viewBox="0 0 24 24" className={WHITE_ICON} fill="currentColor" style={{ transform: `rotate(${deg}deg)` }} aria-hidden>
      <path d="M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7z" />
    </svg>
  );
}

/** What to say on the bus: the stop to get off at (if the plan rides this line) or the next stop. */
function busBanner(m: BusMatch, plan: TripPlan | null, choice: number, now: number, t: Strings, lang: Language): Banner {
  const v = busesAt(now).find((b) => b.vehicleId === m.vehicleId);
  const tpl = TEMPLATES[m.lineId];
  const option = plan ? chosenOption(plan, choice) : null;
  let text = '';
  if (v && v.callIndex >= 0) {
    const j = option && option.lineId === m.lineId ? tpl.calls.indexOf(option.alight) : -1;
    if (j >= 0) {
      const stops = j - v.callIndex + (v.mode === 'at-stop' && v.callIndex === j ? 0 : 1) - 1;
      text = t.onBusGetOff(platformName(option!.alight.platform, lang), stops);
    } else text = t.onBusNext(platformName(tpl.calls[v.callIndex].platform, lang));
  }
  return {
    icon: <span className="grid size-10 place-items-center"><LineBadge line={LINES[m.lineId]} /></span>,
    big: t.onBusBig,
    text: t.onBus(lineName(m.lineId, lang), m.vehicleId),
    sub: text || undefined,
    tone: 'bus',
    sayKey: `bus:${m.vehicleId}:${text}`,
    bearing: v ? (Math.atan2(v.tx, -v.tz) * 180) / Math.PI : null,
  };
}

function liveBanner(fix: LocationFix | null, plan: TripPlan | null, choice: number, onBus: BusMatch | null, destination: string, now: number, t: Strings, lang: Language): Banner {
  if (!fix) return { icon: <Arrow deg={0} />, big: t.locating, text: t.locPrivacy, tone: 'wait', sayKey: 'locating', bearing: null };
  if (onBus) return busBanner(onBus, plan, choice, now, t, lang);
  if (!onCampus(geography.campusAreas, walkGraph, fix.xz)) {
    // off the campus (D38): say so; the nearest gate, in a straight line, is the way back
    const gate = nearestPlace(PLACES, fix.xz, 'gate');
    return {
      icon: gate ? <Arrow deg={0} /> : <PinIcon />, big: t.notOnCampus, text: t.notOnCampusStart(t.distance(distanceToCampus(geography.campusAreas, fix.xz))),
      then: gate ? `${t.nearestGate(placeName(gate.place, lang), t.distance(gate.distanceM))} ${t.straightLineNote}` : undefined,
      tone: 'wait', sayKey: 'off-campus', bearing: gate ? bearing(fix.xz, gate.place.anchor) : null,
    };
  }
  if (!plan) return { icon: <PinIcon />, big: '', text: t.noRoute, tone: 'wait', sayKey: 'none', bearing: null };
  const option = chosenOption(plan, choice);
  const walk = option ? option.walkTo : plan.walk;
  if (!walk) return { icon: <PinIcon />, big: '', text: t.noRoute, tone: 'wait', sayKey: 'none', bearing: null };
  const route = routeLegs(plan, choice).flatMap((l, i) => (i ? l.points.slice(1) : l.points));
  const ahead = routeDirection(route, fix.xz);
  // the route is planned again only every few metres: count down from the nearest point on it
  const gone = progressAlong(route, fix.xz);
  const target = option ? platformName(option.board.platform, lang) : destination;
  if (walk.distanceM < 20) {
    if (!option) return { icon: <PinIcon />, big: t.navDone, text: t.guideArrived(destination), tone: 'done', sayKey: 'arrived', bearing: null };
    return {
      icon: <span className="grid size-10 place-items-center"><LineBadge line={LINES[option.lineId]} /></span>,
      big: hm(option.boardAt), text: t.guideAtStop(lineName(option.lineId, lang), target, hm(option.boardAt)),
      then: `${t.stepAlight(platformName(option.alight.platform, lang))}`, tone: 'bus', sayKey: `stop:${option.board.platform.id}`, bearing: ahead,
    };
  }
  const steps = walkSteps(walk, walkGraph, LANDMARKS);
  const next = steps[1] ?? steps[steps.length - 1];
  const after = steps[2];
  return {
    icon: <TurnIcon step={next} className={WHITE_ICON} />,
    big: t.navIn(t.distance(Math.max(0, steps[0].distanceM - gone))),
    text: stepText(next, t, lang, target),
    then: after ? stepText(after, t, lang, target) : undefined,
    tone: 'go',
    sayKey: `${next.kind}:${next.turn ?? ''}:${Math.round(next.at[0] / 8)}:${Math.round(next.at[1] / 8)}`,
    bearing: ahead,
  };
}

interface PreviewItem { icon: ReactNode; text: string; points: XZ[] }

function previewItems(plan: TripPlan, choice: number, destination: string, t: Strings, lang: Language): PreviewItem[] {
  const walkItems = (path: NonNullable<TripPlan['walk']>, to: string) =>
    walkSteps(path, walkGraph, LANDMARKS).map((s) => ({ icon: <TurnIcon step={s} className={WHITE_ICON} />, text: stepText(s, t, lang, to), points: s.points.length ? s.points : [s.at] }));
  const option = chosenOption(plan, choice);
  if (!option) return plan.walk ? walkItems(plan.walk, destination) : [];
  const tpl = TEMPLATES[option.lineId];
  const i = tpl.calls.indexOf(option.board);
  const j = tpl.calls.indexOf(option.alight);
  const towards = STOPS[towardsOf(tpl, i)];
  const board = platformName(option.board.platform, lang);
  return [
    ...walkItems(option.walkTo, board),
    {
      icon: <span className="grid size-10 place-items-center"><LineBadge line={LINES[option.lineId]} /></span>,
      text: `${t.stepBoard(lineName(option.lineId, lang), board, lang === 'zh' ? towards.nameZh : towards.nameEn)} · ${hm(option.boardAt)}. ${t.stepRide(j - i, mins((option.alightAt - option.boardAt) / 1000))}. ${t.stepAlight(platformName(option.alight.platform, lang))}.`,
      points: option.ridePoints,
    },
    ...walkItems(option.walkFrom, destination),
  ];
}

function WalkIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-violet-600" fill="currentColor" aria-hidden>
      <circle cx="13" cy="4" r="2" /><path d="M10.5 8.5 8 20h2.2l1.6-7 2.2 2.2V20h2v-6l-2.2-2.3.7-3.2A6 6 0 0 0 19 11V9a4 4 0 0 1-3.4-1.9l-1-1.6A2 2 0 0 0 12.9 5.5L8 7.5V12h2V8.9z" />
    </svg>
  );
}

/**
 * The ways to go while navigating (owner, Prompt 21, D45): walking, and the buses going the same
 * way, which are the trip planner's bus options, as under "Ways to go". A tap changes the guidance
 * and the camera keeps following. Lines that run now but publish no times are shown too; they
 * cannot be chosen, because there is no time to guide you to.
 */
function NavWays({ plan, choice, t, lang }: { plan: TripPlan; choice: number; t: Strings; lang: Language }) {
  if (!plan.walk) return null;
  const walkArrive = plan.at + plan.walk.seconds * 1000;
  const fastest = Math.min(walkArrive, ...plan.buses.map((b) => b.arriveAt));
  const pick = (k: number) => {
    if (k === choice) return;
    const s = useAppStore.getState();
    s.chooseRoute(k, { keepView: true });
    s.setNav({ navStep: 0 });
  };
  const chip = (on: boolean) =>
    `flex min-w-[7.5rem] max-w-[15rem] shrink-0 flex-col items-start gap-0.5 rounded-xl px-2.5 py-1.5 text-left transition ${on ? 'bg-white shadow-sm ring-2 ring-brand' : 'bg-white/60 ring-1 ring-black/10 hover:bg-white'}`;
  const tag = <span className="rounded-full bg-emerald-100 px-1.5 text-[10px] font-semibold text-emerald-800">{t.fastest}</span>;
  const stopName = (id: keyof typeof STOPS) => (lang === 'zh' ? STOPS[id].nameZh : STOPS[id].nameEn);
  return (
    <div className="mt-2">
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{t.navWays}</p>
      {plan.buses.length === 0 && <p className="text-xs leading-snug text-ink-soft">{t.walkingQuicker}</p>}
      {(plan.buses.length > 0 || plan.untimed.length > 0) && (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pt-0.5 pb-1">
          {plan.buses.length > 0 && (
            <div role="radiogroup" aria-label={t.navWays} className="flex gap-1.5">
              <button type="button" role="radio" aria-checked={choice === -1} onClick={() => pick(-1)} className={chip(choice === -1)}>
                <span className="flex items-center gap-1.5 text-sm font-bold text-ink"><WalkIcon />{t.walk}{walkArrive <= fastest && tag}</span>
                <span className="text-[11px] text-ink-soft tabular-nums">{t.arriveAt(hm(walkArrive))}</span>
              </button>
              {plan.buses.map((b, k) => {
                const stop = platformName(b.board.platform, lang);
                return (
                  <button
                    key={b.lineId}
                    type="button"
                    role="radio"
                    aria-checked={choice === k}
                    aria-label={t.navBusChoice(lineName(b.lineId, lang), stop, hm(b.boardAt), hm(b.arriveAt))}
                    onClick={() => pick(k)}
                    className={chip(choice === k)}
                  >
                    <span className="flex items-center gap-1.5">
                      <LineBadge line={LINES[b.lineId]} />
                      <span className="text-sm font-bold text-ink tabular-nums">{hm(b.boardAt)}</span>
                      {b.arriveAt <= fastest && b.arriveAt < walkArrive && tag}
                      {b.disputed && <span className="rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-900">!</span>}
                    </span>
                    <span className="block max-w-full truncate text-[11px] text-ink-soft">{stop} · {t.arriveAt(hm(b.arriveAt))}</span>
                  </button>
                );
              })}
            </div>
          )}
          {plan.untimed.map((u) => (
            <div key={u.lineId} title={t.untimedLine(lineName(u.lineId, lang), stopName(u.board), stopName(u.alight))} className="flex shrink-0 flex-col items-start justify-center gap-0.5 rounded-xl border border-dashed border-black/20 px-2.5 py-1.5">
              <span className="flex items-center gap-1.5" aria-hidden>
                <LineBadge line={LINES[u.lineId]} />
                <span className="text-[11px] text-ink-soft">{t.navUntimed}</span>
              </span>
              <span className="sr-only">{t.untimedLine(lineName(u.lineId, lang), stopName(u.board), stopName(u.alight))}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const TONE: Record<Banner['tone'], string> = {
  go: 'bg-emerald-800',
  bus: 'bg-[#3b3f8f]',
  done: 'bg-emerald-700',
  wait: 'bg-slate-700',
};

/**
 * Turn-by-turn navigation (owner, Prompt 14, D34): the next instruction across the top of the
 * screen, time, distance and arrival along the bottom, like a phone's map app. Live from "my
 * location"; a step-by-step preview when the position is not available.
 */
export function NavigationOverlay() {
  const active = useAppStore((s) => s.navActive);
  return active ? <Navigation /> : null;
}

function Navigation() {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const plan = useAppStore((s) => s.routePlan);
  const choice = useAppStore((s) => s.routeChoice);
  const fix = useAppStore((s) => s.myFix);
  const status = useAppStore((s) => s.myStatus);
  const onBus = useAppStore((s) => s.onBus);
  const follow = useAppStore((s) => s.followMe);
  const voice = useAppStore((s) => s.navVoice);
  const step = useAppStore((s) => s.navStep);
  const fromId = useAppStore((s) => s.routeFromId);
  const toId = useAppStore((s) => s.routeToId);
  const setNav = useAppStore((s) => s.setNav);
  const now = useCampusNow(1000);
  const tick = useCampusNow(30_000);
  const [walking, setWalking] = useState(demoWalking());
  // the demo walk stops by itself at the end of the route
  useEffect(() => setWalking(demoWalking()), [now, fix]);
  const destination = endName(toId, t, lang);
  const live = fromId === MY_LOCATION_ID;

  // the buses going your way move on with the clock (the directions panel is closed while navigating)
  useEffect(() => {
    const s = useAppStore.getState();
    if (s.routePlan && !s.onBus && clockReplanDue(s.routePlan, s.routeChoice, appNow())) s.refreshRoute();
  }, [tick]);

  // the position will not come: show the preview from the chosen start instead (a refusal has
  // already taken "my location" off the route, so this does not wait for it)
  useEffect(() => {
    if (!fix && (status === 'denied' || status === 'unavailable' || status === 'insecure' || status === 'error')) fallBackToPreview();
    // the position came, but off the campus: guidance cannot start there (D38)
    else if (fix && replacedStart() && !onCampus(geography.campusAreas, walkGraph, fix.xz)) fallBackToPreview();
  }, [fix, status]);

  const banner = live ? liveBanner(fix, plan, choice, onBus, destination, now, t, lang) : null;
  const items = useMemo(() => (!live && plan ? previewItems(plan, choice, destination, t, lang) : []), [live, plan, choice, destination, t, lang]);
  const k = Math.min(step, Math.max(0, items.length - 1));
  const item = items[k];

  // the camera looks along the route ahead
  useEffect(() => {
    navCamera.bearing = banner?.bearing ?? null;
  });
  // the preview shows each step on the map
  useEffect(() => {
    if (!live && item) showPoints(item.points);
  }, [live, item]);

  // spoken directions, when something new is to be done
  const said = useRef('');
  const sayKey = banner ? banner.sayKey : item ? `p${k}` : '';
  const sayText = banner
    ? banner.tone === 'go' ? `${banner.big}. ${banner.text}` : banner.sub ? `${banner.text} ${banner.sub}` : banner.text
    : item?.text ?? '';
  useEffect(() => {
    if (!voice || typeof speechSynthesis === 'undefined' || !sayKey || said.current === sayKey) return;
    said.current = sayKey;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(sayText);
    u.lang = lang === 'zh' ? 'zh-CN' : 'en-GB';
    speechSynthesis.speak(u);
  }, [voice, sayKey, sayText, lang]);

  const option = plan ? chosenOption(plan, choice) : null;
  const route = live && plan ? routeLegs(plan, choice).flatMap((l, i) => (i ? l.points.slice(1) : l.points)) : [];
  const total = lengthOf(route);
  const left = fix && total ? Math.max(0, total - progressAlong(route, fix.xz)) : total;
  // walking only: arrival moves with you; by bus it is the bus's arrival
  const arriveAt = plan
    ? option ? option.arriveAt : plan.walk ? (live && total ? now + (plan.walk.seconds * 1000 * left) / total : plan.at + plan.walk.seconds * 1000) : null
    : null;
  const done = banner?.tone === 'done';

  const top = banner ?? (item
    ? { icon: item.icon, big: t.navStepOf(k + 1, items.length), text: item.text, then: items[k + 1]?.text, tone: 'go' as const }
    : { icon: <PinIcon />, big: '', text: plan ? t.noRoute : t.navPreview, tone: 'wait' as const });

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <section aria-live="polite" className={`pointer-events-auto mx-auto max-w-xl overflow-hidden rounded-2xl text-white shadow-xl ${TONE[top.tone]}`}>
          <div className="flex items-center gap-3 px-4 py-3">
            {top.icon}
            <div className="min-w-0 flex-1">
              {top.big && <p className="text-2xl font-bold leading-tight tabular-nums">{top.big}</p>}
              <p className="text-[15px] font-semibold leading-snug">{top.text}</p>
              {'sub' in top && top.sub && <p className="mt-1 text-lg font-bold leading-snug">{top.sub}</p>}
            </div>
          </div>
          {top.then && (
            <p className="bg-black/20 px-4 py-1.5 text-[13px] leading-snug text-white/90">
              <span className="font-semibold">{t.guideThen}:</span> {top.then}
            </p>
          )}
        </section>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:right-auto md:w-[30rem]">
        <section className="glass pointer-events-auto rounded-2xl px-4 py-3 text-ink">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              {live ? (
                arriveAt !== null && !done && (
                  <>
                    <p className="text-xl font-bold leading-tight text-emerald-800 tabular-nums">{t.min(mins((arriveAt - now) / 1000))}</p>
                    <p className="text-[13px] text-ink-soft tabular-nums">{t.distance(left)} · {t.arriveAt(hm(arriveAt))}</p>
                  </>
                )
              ) : (
                <p className="text-[13px] leading-snug text-ink-soft">{t.navPreview}</p>
              )}
            </div>
            {live && !follow && fix && (
              <button type="button" onClick={() => useAppStore.getState().setFollowMe(true)} className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-brand shadow-sm ring-1 ring-brand/30">
                {t.navRecentre}
              </button>
            )}
            <button
              type="button"
              onClick={() => setNav({ navVoice: !voice })}
              className={`grid size-10 place-items-center rounded-xl ring-1 ${voice ? 'bg-brand text-white ring-brand' : 'bg-white text-ink ring-black/10'}`}
              aria-pressed={voice}
              aria-label={voice ? t.navVoiceOn : t.navVoiceOff}
              title={voice ? t.navVoiceOn : t.navVoiceOff}
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" stroke="none" />
                {voice ? <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /> : <path d="m16 9 5 6M21 9l-5 6" />}
              </svg>
            </button>
            <button type="button" onClick={stopNavigation} className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-rose-700">
              {done ? t.navDone : t.navExit}
            </button>
          </div>
          {plan && !onBus && !done && <NavWays plan={plan} choice={choice} t={t} lang={lang} />}
          {!live && items.length > 1 && (
            <div className="mt-2 flex gap-2">
              <button type="button" disabled={k === 0} onClick={() => setNav({ navStep: k - 1 })} className="flex-1 rounded-xl bg-white py-2 text-sm font-semibold text-ink ring-1 ring-black/10 disabled:opacity-40">{t.navBack}</button>
              <button type="button" disabled={k >= items.length - 1} onClick={() => setNav({ navStep: k + 1 })} className="flex-1 rounded-xl bg-brand py-2 text-sm font-semibold text-white disabled:opacity-40">{t.navNext}</button>
            </div>
          )}
          {live && fix?.demo && isDemoLocation() && !isDemoRide() && !done && (
            <button
              type="button"
              onClick={() => { if (walking) stopDemoWalk(); else startDemoWalk(); setWalking(!walking); }}
              className="mt-2 w-full rounded-xl bg-amber-100 py-1.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-200"
            >
              {walking ? t.navDemoWalkStop : t.navDemoWalk}
            </button>
          )}
          <div className="mt-2 space-y-0.5 text-[10px] leading-tight text-ink-soft">
            {onBus && <p>{t.onBusNote}</p>}
            <p>{t.simulationNotice}</p>
            {fix?.demo && <p className="font-semibold text-amber-900">{t.demoLocation}{walking ? ` ${t.navDemoNote}` : ''}</p>}
            <p>{t.attribution}</p>
          </div>
        </section>
      </div>
    </>
  );
}
