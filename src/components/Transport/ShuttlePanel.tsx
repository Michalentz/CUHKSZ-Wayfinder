import { useMemo, useState } from 'react';
import { MAP_LINES, RECORD_LINES } from '../../data/transport/routes';
import { SCHEDULES } from '../../data/transport/schedules';
import { SOURCES } from '../../data/transport/sourceMetadata';
import { STOP_RECORDS, STOPS } from '../../data/transport/stops';
import { useCampusNow } from '../../hooks/useCampusNow';
import { useT } from '../../i18n/strings';
import { isDemoTime } from '../../services/appClock';
import { busesAt } from '../../services/busSimulation';
import { campusClock, formatHM } from '../../services/campusTime';
import { lineViewPoints } from '../../services/cameraViews';
import { LINE_DIRECTIONS } from '../../services/lineInfo';
import { summariseLine } from '../../services/lineSummary';
import { resolveServiceDay } from '../../services/serviceCalendar';
import { markerForStop } from '../../services/stopMarkers';
import { useAppStore, type Language } from '../../state/useAppStore';
import type { LineDef, LineId, StopId } from '../../types/transport';
import { LineBadge, StatusChips } from './badges';
import { focusStop } from './StopMarkers';
import { viewportWidth } from '../../platform';

const stopName = (id: StopId | string, lang: Language) => {
  const s = STOPS[id as StopId];
  if (s) return lang === 'zh' ? s.nameZh : s.nameEn;
  const r = STOP_RECORDS.find((x) => x.id === id);
  return r ? (lang === 'zh' ? r.nameZh ?? r.nameEn : r.nameEn) : id;
};

const LINES_SHOWN_AS: Partial<Record<LineId, LineId>> = { 'L1-late': 'L1' };

function dateLabel(date: string, lang: Language) {
  return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(`${date}T00:00:00Z`));
}

export function showLine(id: LineId) {
  const s = useAppStore.getState();
  s.highlightLine(id);
  s.clearSelection(); // a building or stop card would take map space from the line
  s.requestFit(lineViewPoints(id), { minDistance: 200, overview: true }); // may turn to fit a portrait screen
  if (viewportWidth() < 768) s.setPanelOpen(false);
}

function LineRow({ line, now, buses, open, onToggle }: { line: LineDef; now: number; buses: number; open: boolean; onToggle: () => void }) {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const highlighted = useAppStore((s) => s.highlightedLine);
  const sum = summariseLine(line.id, now, t, lang);
  const name = lang === 'zh' ? line.nameZh : line.nameEn;
  const workingOnly = SCHEDULES[line.id].patterns.every((p) => !p.dayTypes.includes('weekend'));

  return (
    <li className={`rounded-2xl ${open ? 'bg-white/80 shadow-sm ring-1 ring-black/5' : ''}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 rounded-2xl px-2.5 py-2.5 text-left hover:bg-black/[0.03]">
        <LineBadge line={line} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-snug text-ink">{name}</span>
          <span className="mt-0.5 block text-xs text-ink-soft">{sum.now}</span>
          {buses > 0 && <span className="mt-0.5 block text-xs font-medium text-ink">{t.busesOnRoad(buses)}</span>}
        </span>
        <span className={`mt-0.5 flex-none rounded-full px-2 py-0.5 text-[11px] font-semibold ${sum.running ? 'tone-ok' : 'bg-black/5 text-ink-soft'}`}>
          {sum.running ? t.running : t.notRunning}
        </span>
      </button>
      {open && (
        <div className="space-y-3 px-3 pb-3 text-[13px]">
          <p className="flex flex-wrap gap-1.5">
            <StatusChips statuses={line.status} lang={lang} />
            {workingOnly && <span className="rounded-full bg-black/5 px-2 py-0.5 text-[11px] font-semibold text-ink-soft">{t.workingDaysOnly}</span>}
          </p>
          {sum.hours.length > 0 && (
            <ul className="space-y-0.5 text-ink">
              {sum.hours.map((h) => <li key={h}>{h}</li>)}
            </ul>
          )}
          {(line.noteEn || line.noteZh) && (
            <p className="rounded-xl bg-sky-50 px-3 py-2 text-sky-950 ring-1 ring-sky-100">{lang === 'zh' ? line.noteZh : line.noteEn}</p>
          )}
          {LINE_DIRECTIONS[line.id].map((d) => (
            <div key={d.direction}>
              <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{t.towards(stopName(d.towards, lang))}</h4>
              <ol className="relative ml-2 border-l-2 pl-3" style={{ borderColor: line.colour, borderStyle: line.dashed ? 'dashed' : 'solid' }}>
                {d.calls.map((c) => {
                  const printed = line.timetableStops.find((x) => x.stopId === c.stopId);
                  const place = c.platform.nameEn ? (lang === 'zh' ? c.platform.nameZh : c.platform.nameEn) : undefined;
                  const conflict = c.disputed;
                  return (
                    <li key={c.stopId} className="relative py-0.5">
                      <span className="absolute -left-[1.08rem] top-[0.55rem] size-2 rounded-full bg-white" style={{ boxShadow: `0 0 0 2px ${line.colour}` }} />
                      <button type="button" onClick={() => focusStop(markerForStop(c.stopId, d.direction))} className="text-left text-ink hover:text-brand hover:underline">
                        {stopName(c.stopId, lang)}
                        {place && <span className="text-ink-soft"> · {place}</span>}
                      </button>
                      {(conflict || printed?.returnOnly) && (
                        <span className={`ml-1.5 rounded-full px-1.5 py-px text-[10px] font-semibold ${conflict ? 'tone-warn' : 'bg-black/5 text-ink-soft'}`}>
                          {conflict ? t.sourcesDisagree : t.returnOnly}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
          <button
            type="button"
            onClick={() => (highlighted === line.id ? useAppStore.getState().highlightLine(null) : showLine(line.id))}
            className="rounded-xl bg-brand px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm hover:brightness-110"
          >
            {highlighted === line.id ? t.showAllLines : t.showOnMap}
          </button>
        </div>
      )}
    </li>
  );
}

/** Show or hide the shuttle routes drawn on the roads (on by default). */
function RouteLinesSwitch() {
  const t = useT();
  const on = useAppStore((s) => s.showRouteLines);
  const set = useAppStore((s) => s.setShowRouteLines);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => set(!on)}
      className="mt-3 flex w-full items-center justify-between gap-3 rounded-2xl bg-white/70 px-3 py-2 text-left text-sm font-semibold text-ink ring-1 ring-black/5 hover:bg-white"
    >
      <span className="flex items-center gap-2">
        <svg viewBox="0 0 24 24" className="size-5 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M3 18c4-1 5-10 9-10s4 8 9 6" />
          <circle cx="3" cy="18" r="1.6" fill="currentColor" />
          <circle cx="21" cy="14" r="1.6" fill="currentColor" />
        </svg>
        {t.routeLinesOnMap}
      </span>
      <span className={`relative h-6 w-10 flex-none rounded-full transition-colors ${on ? 'bg-brand' : 'bg-black/20'}`} aria-hidden>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] ${on ? 'left-[1.125rem]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

/** The shuttle timetable as printed, read against campus time, with every status and gap shown. */
export function ShuttlePanel() {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const highlighted = useAppStore((s) => s.highlightedLine);
  const now = useCampusNow();
  const clock = campusClock(now);
  const day = useMemo(() => resolveServiceDay(clock.date), [clock.date]);
  const [open, setOpen] = useState<LineId | null>(null);
  // Line 1's late service is listed under Line 1
  const onRoad = busesAt(now).reduce<Record<string, number>>((acc, b) => {
    const id = LINES_SHOWN_AS[b.lineId] ?? b.lineId;
    acc[id] = (acc[id] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
      <div className="space-y-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[12px] leading-snug text-amber-950 ring-1 ring-amber-100">
        <p>{t.timetableNotice}</p>
        <p>{t.simulationNotice}</p>
        {isDemoTime && <p className="font-semibold">{t.demoTime}</p>}
      </div>

      <section className="mt-3 rounded-2xl bg-white/70 px-3 py-2.5 ring-1 ring-black/5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold text-ink">{dateLabel(clock.date, lang)}</h3>
          <span className="text-xs tabular-nums text-ink-soft">{t.campusTime} {formatHM(Math.floor(clock.minutes))}</span>
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-ink">
          {day.dayType === 'working' ? t.dayTypeWorking : t.dayTypeWeekend}
          {day.occasion && <span className="chip text-[11px]">{day.occasion[lang]}</span>}
          {!day.verified && <span className="tone-warn rounded-full px-2 py-0.5 text-[11px] font-semibold">{t.notVerified}</span>}
        </p>
        {day.disclosures.map((d) => (
          <p key={d.en} className="mt-1.5 text-[12px] leading-snug text-amber-900">{d[lang]}</p>
        ))}
      </section>

      <RouteLinesSwitch />
      <div className="mt-3 flex items-center justify-between px-1">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{t.lines}</h3>
        {highlighted && (
          <button type="button" onClick={() => useAppStore.getState().highlightLine(null)} className="text-xs font-semibold text-brand hover:underline">
            {t.showAllLines}
          </button>
        )}
      </div>
      <ul className="mt-1 space-y-1">
        {MAP_LINES.map((l) => (
          <LineRow key={l.id} line={l} now={now} buses={onRoad[l.id] ?? 0} open={open === l.id} onToggle={() => setOpen(open === l.id ? null : l.id)} />
        ))}
      </ul>

      <details className="mt-4 rounded-2xl bg-black/[0.03] px-3 py-2 text-[13px]">
        <summary className="cursor-pointer select-none text-sm font-semibold text-ink">{t.records}</summary>
        <p className="mt-1 text-xs text-ink-soft">{t.recordsNote}</p>
        <ul className="mt-2 space-y-3">
          {RECORD_LINES.map((l) => (
            <li key={l.id}>
              <div className="flex items-center gap-2">
                <LineBadge line={l} />
                <span className="font-semibold text-ink">{lang === 'zh' ? l.nameZh : l.nameEn}</span>
              </div>
              <p className="mt-1 flex flex-wrap gap-1.5"><StatusChips statuses={l.status} lang={lang} /></p>
              <p className="mt-1 text-xs text-ink-soft">{l.timetableStops.map((s) => stopName(s.stopId, lang)).join(' → ')}</p>
              <p className="mt-1 text-xs text-ink">{lang === 'zh' ? l.noteZh : l.noteEn}</p>
            </li>
          ))}
        </ul>
        <h4 className="mt-4 text-xs font-semibold text-ink">{t.oldStopNames}</h4>
        <ul className="mt-1 space-y-1.5 text-xs">
          {STOP_RECORDS.map((r) => (
            <li key={r.id}>
              <span className="font-semibold text-ink">{lang === 'zh' ? r.nameZh ?? r.nameEn : r.nameEn}</span>
              {r.possiblySameAs && <span className="text-ink-soft"> ({t.possibly} {stopName(r.possiblySameAs, lang)})</span>}
              <span className="text-ink-soft"> · {lang === 'zh' ? r.noteZh : r.noteEn}</span>
            </li>
          ))}
        </ul>
      </details>

      <details className="mt-2 rounded-2xl bg-black/[0.03] px-3 py-2 text-xs text-ink-soft">
        <summary className="cursor-pointer select-none text-sm font-semibold text-ink">{t.sources}</summary>
        <ul className="mt-1.5 list-disc space-y-1 pl-4">
          {(['S4', 'S4a', 'S9', 'S10', 'S11', 'S7', 'OWNER', 'S5'] as const).map((id) => {
            const s = SOURCES[id];
            const title = lang === 'zh' ? s.titleZh : s.titleEn;
            return (
              <li key={id}>
                {s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="text-brand hover:underline">{title}</a> : title}
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}

