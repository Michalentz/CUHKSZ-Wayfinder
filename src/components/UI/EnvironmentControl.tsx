import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCampusNow } from '../../hooks/useCampusNow';
import { useT } from '../../i18n/strings';
import { isDemoTime } from '../../services/appClock';
import { campusClock, formatHM } from '../../services/campusTime';
import { lightPhase, moonAt, sunAt, sunTimesOn, toDegrees, type LightPhase, type LightingPreview } from '../../services/solar';
import { useAppStore } from '../../state/useAppStore';

const PREVIEWS: (LightingPreview | null)[] = [null, 'morning', 'noon', 'sunset', 'night'];

/** HH:MM in campus time (Asia/Shanghai) for an epoch-ms moment, to the nearest minute (for sun times). */
const campusHM = (epochMs: number) => formatHM(campusClock(epochMs).minutes);

/** The device's own clock and time zone (not the campus time; differs for visitors abroad and with a demo link). */
function deviceClock(lang: 'en' | 'zh') {
  const now = new Date();
  const time = new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const offset = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(now).find((p) => p.type === 'timeZoneName')?.value;
  return { time, zone: offset && offset !== zone ? `${zone} (${offset})` : zone };
}

function PhaseIcon({ phase, className = 'size-5' }: { phase: LightPhase; className?: string }) {
  if (phase === 'night') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden>
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" fill="#6f7fd6" />
      </svg>
    );
  }
  if (phase === 'dawn' || phase === 'dusk' || phase === 'sunrise' || phase === 'sunset') {
    // the sun on the horizon
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden>
        <path d="M5 16a7 7 0 0 1 14 0Z" fill="#f59e3b" />
        <path d="M12 4.5v2.5M5.2 8.2l1.7 1.7M18.8 8.2l-1.7 1.7M2.5 16h19" stroke="#e0782a" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M6 19.5h12" stroke="#e0a06a" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="4.6" fill="#f7b731" />
      <path
        d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"
        stroke="#f0a020" strokeWidth="1.8" strokeLinecap="round"
      />
    </svg>
  );
}

/** "Play the day" and "look at the sun / moon" (owner, Prompt 15, D37). */
function SunMoonControls({ onLook }: { onLook: () => void }) {
  const t = useT();
  const timelapse = useAppStore((s) => s.timelapse);
  const setTimelapse = useAppStore((s) => s.setTimelapse);
  const setSkyLook = useAppStore((s) => s.setSkyLook);
  const now = useCampusNow(5000);
  const sunUp = sunAt(now).altitude > 0;
  const moonUp = moonAt(now).altitude > 0;
  const look = (body: 'sun' | 'moon') => {
    setSkyLook(body);
    onLook();
  };
  const btn = 'rounded-lg bg-white px-2 py-1.5 text-[12px] font-semibold text-ink ring-1 ring-black/10 hover:bg-brand/5';
  return (
    <fieldset className="mt-3">
      <legend className="text-[13px] font-semibold">{t.sunAndMoon}</legend>
      <div className="mt-1 grid grid-cols-3 gap-1">
        <button type="button" aria-pressed={timelapse} onClick={() => setTimelapse(!timelapse)} className={timelapse ? 'rounded-lg bg-amber-500 px-2 py-1.5 text-[12px] font-semibold text-white shadow-sm' : btn}>
          {timelapse ? t.stopDay : t.playDay}
        </button>
        <button type="button" onClick={() => look('sun')} className={btn} title={sunUp ? undefined : `${t.skySun}: ${t.belowHorizon}`}>{t.lookAtSun}</button>
        <button type="button" onClick={() => look('moon')} className={btn} title={moonUp ? undefined : `${t.skyMoon}: ${t.belowHorizon}`}>{t.lookAtMoon}</button>
      </div>
      <p className="mt-1 text-[12px] leading-snug text-ink-soft">{t.playDayNote} {t.sunMoonNote}</p>
    </fieldset>
  );
}

/**
 * Top-right clock and lighting control (master prompt Parts 11 and 17): campus time with a
 * day/night icon; it opens a panel with the device clock, the sun times, brightness, the
 * lighting preview and reduced motion. None of these settings touches the bus clock.
 */
export function EnvironmentControl() {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const brightness = useAppStore((s) => s.brightness);
  const setBrightness = useAppStore((s) => s.setBrightness);
  const preview = useAppStore((s) => s.lightingPreview);
  const setPreview = useAppStore((s) => s.setLightingPreview);
  const reducedMotion = useAppStore((s) => s.reducedMotion);
  const timelapse = useAppStore((s) => s.timelapse);
  const setReducedMotion = useAppStore((s) => s.setReducedMotion);
  const [open, setOpen] = useState(false);
  const now = useCampusNow(open ? 1000 : 5000);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const clock = campusClock(now);
  const sun = sunAt(now);
  const phase = lightPhase(sun);
  const alt = Math.round(toDegrees(sun.altitude));
  const times = sunTimesOn(clock.date);
  const moon = moonAt(now);
  const time = formatHM(Math.floor(clock.minutes));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const el = e.target as Node;
      if (!panel.current?.contains(el) && !button.current?.contains(el)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const device = open ? deviceClock(lang) : null;

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t.environmentButton(time, t.phase[phase])}
        title={t.timeAndLighting}
        className={`glass relative flex h-10 items-center gap-1.5 rounded-2xl px-2.5 ${preview || timelapse ? 'ring-2 ring-amber-400' : ''}`}
      >
        <PhaseIcon phase={phase} />
        <span className="text-sm font-semibold tabular-nums text-ink">{time}</span>
        {(preview || timelapse) && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-amber-400 ring-2 ring-white" aria-hidden />}
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            id={panelId}
            role="dialog"
            aria-label={t.timeAndLighting}
            className="glass fixed right-3 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.25rem)] z-50 max-h-[calc(100dvh-5rem)] w-[min(21rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl p-3 text-ink sm:right-4 sm:top-[4.25rem]"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-sm font-bold">{t.timeAndLighting}</h2>
              <button type="button" onClick={() => setOpen(false)} className="-mt-1 -mr-1 rounded-lg px-2 py-1 text-ink-soft hover:bg-white/80" aria-label={t.close}>
                ✕
              </button>
            </div>

            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
              <dt className="text-ink-soft">{t.campusTime}</dt>
              <dd className="tabular-nums">
                <span className="font-semibold">{time}</span> <span className="text-ink-soft">{t.campusZone}</span>
              </dd>
              <dt className="text-ink-soft">{t.deviceTime}</dt>
              <dd className="tabular-nums">
                <span className="font-semibold">{device?.time}</span> <span className="break-all text-ink-soft">{device?.zone}</span>
              </dd>
            </dl>
            {isDemoTime && <p className="mt-1.5 text-[12px] font-semibold leading-snug text-amber-900">{t.demoTime}</p>}

            <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-white/70 px-3 py-2 ring-1 ring-black/5">
              <PhaseIcon phase={phase} className="size-7 shrink-0" />
              <div className="min-w-0 text-[13px] leading-snug">
                <p className="font-semibold">{t.phase[phase]}</p>
                <p className="text-ink-soft">{alt >= 0 ? t.sunAbove(alt) : t.sunBelow(-alt)}</p>
                <p className="tabular-nums text-ink-soft">{t.sunriseSunset(campusHM(times.sunrise), campusHM(times.sunset))}</p>
                {toDegrees(moon.altitude) > 0 && <p className="text-ink-soft">{t.moonLit(Math.round(moon.fraction * 100))}</p>}
              </div>
            </div>

            <div className="mt-3">
              <div className="flex items-center justify-between text-[13px]">
                <label htmlFor={`${panelId}-b`} className="font-semibold">{t.brightness}</label>
                <span className="flex items-center gap-2 tabular-nums text-ink-soft">
                  {Math.round(brightness * 100)}%
                  {brightness !== 1 && (
                    <button type="button" onClick={() => setBrightness(1)} className="text-xs font-semibold text-brand hover:underline">
                      {t.reset}
                    </button>
                  )}
                </span>
              </div>
              <input
                id={`${panelId}-b`}
                type="range"
                min={50}
                max={150}
                step={5}
                value={Math.round(brightness * 100)}
                onChange={(e) => setBrightness(Number(e.target.value) / 100)}
                className="mt-1 w-full accent-[var(--color-brand)]"
              />
            </div>

            <fieldset className="mt-2">
              <legend className="text-[13px] font-semibold">{t.lightingPreview}</legend>
              <div className="mt-1 grid grid-cols-5 gap-1 rounded-xl bg-white/60 p-1 ring-1 ring-black/5">
                {PREVIEWS.map((p) => (
                  <button
                    key={p ?? 'live'}
                    type="button"
                    aria-pressed={preview === p}
                    onClick={() => setPreview(p)}
                    className={`rounded-lg px-1 py-1.5 text-[12px] font-semibold ${preview === p ? 'bg-brand text-white shadow-sm' : 'text-ink hover:bg-white'}`}
                  >
                    {p ? t.preview[p] : t.previewLive}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[12px] leading-snug text-ink-soft">{t.previewNote}</p>
            </fieldset>

            <SunMoonControls onLook={() => setOpen(false)} />

            <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-[13px]">
              <input type="checkbox" checked={reducedMotion} onChange={(e) => setReducedMotion(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-brand)]" />
              <span>
                <span className="font-semibold">{t.reduceMotion}</span>
                <span className="block text-[12px] leading-snug text-ink-soft">{t.reduceMotionNote}</span>
              </span>
            </label>

            <p className="mt-3 border-t border-black/5 pt-2 text-[11px] leading-snug text-ink-soft">{t.lightingSource}</p>
          </div>,
          document.body,
        )}
    </>
  );
}
