import { useEffect, useState } from 'react';
import { useCampusNow } from '../../hooks/useCampusNow';
import { useT } from '../../i18n/strings';
import { campusClock, formatHM } from '../../services/campusTime';
import { moonAt, sunAt } from '../../services/solar';
import { useAppStore } from '../../state/useAppStore';
import { lightingClock } from '../Environment/environment';

/** The moment the light is showing (the time-lapse runs ahead of the real clock). */
function useShownMoment(active: boolean) {
  const now = useCampusNow(active ? 60_000 : 5000);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setShown(lightingClock.shownAt), 250);
    return () => window.clearInterval(id);
  }, [active]);
  return active && shown !== null ? shown : now;
}

/**
 * While the sky view or the time-lapse is on (D37): what is being shown, and the way back.
 */
export function SkyBar() {
  const t = useT();
  const skyLook = useAppStore((s) => s.skyLook);
  const timelapse = useAppStore((s) => s.timelapse);
  const setSkyLook = useAppStore((s) => s.setSkyLook);
  const setTimelapse = useAppStore((s) => s.setTimelapse);
  const at = useShownMoment(timelapse);
  if (!skyLook && !timelapse) return null;
  const up = skyLook === 'sun' ? sunAt(at).altitude > 0 : skyLook === 'moon' ? moonAt(at).altitude > 0 : true;
  const btn = 'rounded-xl px-3 py-1.5 text-sm font-semibold shadow-sm';
  // phones: under the top bar, clear of the panel; wide screens: above the footer with the notices
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+7rem)] z-40 flex justify-center px-3 md:top-auto md:bottom-20">
      <section aria-live="polite" className="glass pointer-events-auto flex max-w-xl flex-wrap items-center justify-center gap-2 rounded-2xl px-3 py-2 text-ink">
        <p className="px-1 text-sm font-semibold tabular-nums">
          {timelapse && t.timelapseAt(formatHM(Math.floor(campusClock(at).minutes)))}
          {timelapse && skyLook && ' · '}
          {skyLook && `${skyLook === 'sun' ? t.skySun : t.skyMoon}${up ? '' : ` (${t.belowHorizon})`}`}
        </p>
        <button type="button" onClick={() => setTimelapse(!timelapse)} aria-pressed={timelapse} className={`${btn} ${timelapse ? 'bg-amber-500 text-white' : 'bg-white text-ink ring-1 ring-black/10'}`}>
          {timelapse ? t.stopDay : t.playDay}
        </button>
        {skyLook && (
          <button type="button" onClick={() => setSkyLook(skyLook === 'sun' ? 'moon' : 'sun')} className={`${btn} bg-white text-ink ring-1 ring-black/10`}>
            {skyLook === 'sun' ? t.lookAtMoon : t.lookAtSun}
          </button>
        )}
        {skyLook && (
          <button type="button" onClick={() => setSkyLook(null)} className={`${btn} bg-brand text-white`}>
            {t.backToMap}
          </button>
        )}
      </section>
    </div>
  );
}
