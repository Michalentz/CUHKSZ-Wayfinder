import { buildingById } from '../../data/campus';
import { LINES } from '../../data/transport/routes';
import { SOURCES } from '../../data/transport/sourceMetadata';
import { STOPS } from '../../data/transport/stops';
import { useCampusNow } from '../../hooks/useCampusNow';
import { useT } from '../../i18n/strings';
import { hasPublishedTimes, nextArrivals } from '../../services/busSimulation';
import { campusClock, formatHM } from '../../services/campusTime';
import { callsAtStop } from '../../services/lineInfo';
import { stopMarkerByKey } from '../../services/stopMarkers';
import { useAppStore } from '../../state/useAppStore';
import { focusBuilding } from '../UI/BuildingList';
import { LineBadge, StatusChips } from './badges';
import { focusStop } from './StopMarkers';
import { directionsWith } from '../UI/DirectionsPanel';

/** Details of the selected stop: which lines call here and in which direction, with sources. */
export function StopCard() {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const key = useAppStore((s) => s.selectedStopKey);
  const panelOpen = useAppStore((s) => s.panelOpen);
  const selectStop = useAppStore((s) => s.selectStop);
  const now = useCampusNow(5000);
  const m = key ? stopMarkerByKey.get(key) : undefined;
  if (!m) return null;

  const stop = STOPS[m.stopId];
  const here = new Set(m.platforms.map((p) => p.id));
  const calls = callsAtStop(m.stopId).filter((c) => here.has(c.platform.id));
  const primary = lang === 'zh' ? m.nameZh : m.nameEn;
  const secondary = lang === 'zh' ? m.nameEn : m.nameZh;
  const name = (id: keyof typeof STOPS) => (lang === 'zh' ? STOPS[id].nameZh : STOPS[id].nameEn);
  const hm = (epoch: number) => formatHM(Math.floor(campusClock(epoch).minutes));
  /** next buses: printed times at the departure stop, simulation estimates elsewhere, none for lines without times */
  const nextText = (c: (typeof calls)[number]) => {
    if (!hasPublishedTimes(c.lineId)) return t.noPublishedTimes;
    const arr = nextArrivals(c.lineId, c.platform.id, now, 2);
    if (!arr.length) return t.noMoreToday;
    const printed = arr[0].kind === 'timetable';
    return `${t.nextBuses} ${arr.map((a) => (printed ? '' : '~') + hm(a.epochMs)).join(' · ')} (${printed ? t.timetableTime : t.estimated})`;
  };

  return (
    <section
      aria-live="polite"
      data-hud="card"
      className={`glass absolute inset-x-3 z-40 max-h-[44dvh] overflow-y-auto overscroll-contain rounded-3xl md:max-h-[calc(100dvh-8rem)] p-4 shadow-2xl sm:inset-x-auto sm:right-4 sm:w-[360px]
                  ${panelOpen
                    ? 'bottom-[calc(min(52dvh,30rem)+0.75rem)] md:bottom-4'
                    : 'bottom-[calc(max(1rem,env(safe-area-inset-bottom))+3.5rem)] sm:bottom-[max(1rem,env(safe-area-inset-bottom))]'}`}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-6 flex-none items-center justify-center rounded-full bg-ink text-white" aria-hidden>
          <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor"><path d="M6 3h12a3 3 0 0 1 3 3v10a2 2 0 0 1-1 1.7V20a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H7v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2.3A2 2 0 0 1 3 16V6a3 3 0 0 1 3-3Zm0 3v5h12V6H6Z" /></svg>
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold leading-snug text-ink">{primary}</h2>
          <p className="text-sm text-ink-soft">{secondary}</p>
          {m.split && <p className="mt-0.5 text-xs text-ink-soft">{t.timetableStop}: {lang === 'zh' ? stop.nameZh : stop.nameEn}</p>}
          <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
            <span className="chip">{t.busStop}</span>
            <StatusChips statuses={stop.status} lang={lang} />
          </p>
        </div>
        <button type="button" onClick={() => selectStop(null)} className="-mr-1 -mt-1 rounded-xl p-2 text-ink-soft hover:bg-black/5 hover:text-ink" aria-label={t.close}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>

      <h3 className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{t.services}</h3>
      <ul className="mt-1 space-y-1.5">
        {calls.map((c) => {
          const line = LINES[c.lineId];
          return (
            <li key={`${c.lineId}-${c.direction}`} className="flex items-center gap-2.5 text-sm">
              <LineBadge line={line} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">{c.terminates ? t.lastStop : t.towards(name(c.towards))}</span>
                <span className="block truncate text-xs text-ink-soft">{lang === 'zh' ? line.nameZh : line.nameEn}</span>
                <span className="block text-xs tabular-nums text-ink">{nextText(c)}</span>
              </span>
            </li>
          );
        })}
      </ul>

      <p className="mt-2 text-[11px] leading-snug text-ink-soft">{t.simulationNotice}</p>

      {(stop.noteEn || stop.noteZh) && (
        <p className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-[13px] text-sky-950 ring-1 ring-sky-100">{lang === 'zh' ? stop.noteZh : stop.noteEn}</p>
      )}

      {stop.nearBuildings.length > 0 && (
        <>
          <h3 className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{t.nearby}</h3>
          <p className="mt-1 flex flex-wrap gap-1.5">
            {stop.nearBuildings.map((id) => {
              const b = buildingById.get(id);
              if (!b) return null;
              return (
                <button key={id} type="button" onClick={() => focusBuilding(b)} className="chip text-xs hover:bg-brand/15">
                  {lang === 'zh' ? b.nameZh ?? b.nameEn : b.nameEn}
                </button>
              );
            })}
          </p>
        </>
      )}

      <details className="mt-3 text-xs text-ink-soft">
        <summary className="cursor-pointer select-none font-semibold">{t.dataSources}</summary>
        <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
          {stop.sources.map((id) => <li key={id}>{lang === 'zh' ? SOURCES[id].titleZh : SOURCES[id].titleEn}</li>)}
          <li>{t.stopPosition}</li>
        </ul>
      </details>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => focusStop(m)} className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm hover:brightness-110">
          {t.flyHere}
        </button>
        <button type="button" onClick={() => directionsWith(`s:${m.stopId}`, 'to')} className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-brand shadow-sm ring-1 ring-brand/30 hover:bg-brand/8">
          {t.directionsHere}
        </button>
        <button type="button" onClick={() => directionsWith(`s:${m.stopId}`, 'from')} className="rounded-xl px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-black/5 hover:text-ink">
          {t.fromHere}
        </button>
      </div>
    </section>
  );
}
