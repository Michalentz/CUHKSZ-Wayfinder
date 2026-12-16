import { useEffect, useState } from 'react';
import { LINES } from '../../data/transport/routes';
import { useT } from '../../i18n/strings';
import { showMe, startLocating, stopLocating } from '../../services/deviceLocation';
import { useAppStore } from '../../state/useAppStore';

/**
 * The "my location" button: first tap finds the position and keeps it in view; a tap while it is
 * in view turns location off; a tap after moving the map brings it back into view.
 */
export function LocateButton() {
  const t = useT();
  const status = useAppStore((s) => s.myStatus);
  const follow = useAppStore((s) => s.followMe);
  const hasFix = useAppStore((s) => Boolean(s.myFix));
  const active = status === 'on' || status === 'locating';
  const label = !active ? t.locateMe : follow ? t.locateOff : t.locateFollow;

  const onClick = () => {
    if (status === 'locating') stopLocating();
    else if (status === 'on' && hasFix) {
      if (follow) stopLocating();
      else showMe();
    } else startLocating();
  };

  const tone =
    status === 'on' && follow ? 'bg-brand text-white'
      : active ? 'glass text-brand'
        : status === 'off' ? 'glass text-ink'
          : 'glass text-amber-700';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`grid size-10 place-items-center rounded-2xl shadow-sm ${tone}`}
      aria-label={label}
      aria-pressed={active && follow}
      title={label}
    >
      <svg viewBox="0 0 24 24" className={`size-5 ${status === 'locating' ? 'animate-pulse' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="12" r="6.5" />
        <circle cx="12" cy="12" r="2.4" fill={active ? 'currentColor' : 'none'} />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      </svg>
    </button>
  );
}

/** One line under the top bar: what the location is doing, and the privacy promise. */
export function LocationNotice() {
  const t = useT();
  const status = useAppStore((s) => s.myStatus);
  const demo = useAppStore((s) => Boolean(s.myFix?.demo));
  const setStatus = useAppStore((s) => s.setMyStatus);
  const onBus = useAppStore((s) => s.onBus);
  const lang = useAppStore((s) => s.language);
  const [shownOn, setShownOn] = useState(false);

  // when the position arrives, show the privacy line for a few seconds
  useEffect(() => {
    if (status !== 'on') return setShownOn(false);
    setShownOn(true);
    const id = window.setTimeout(() => setShownOn(false), 6000);
    return () => window.clearTimeout(id);
  }, [status]);

  let text: string | null = null;
  let warn = false;
  if (status === 'locating') text = `${t.locating} ${t.locPrivacy}`;
  else if (status === 'denied') { text = t.locDenied; warn = true; }
  else if (status === 'insecure') { text = t.locInsecure; warn = true; }
  else if (status === 'unavailable') { text = t.locUnavailable; warn = true; }
  else if (status === 'error') { text = t.locError; warn = true; }
  else if (status === 'on' && shownOn) text = demo ? t.demoLocation : t.locPrivacy;
  // riding with a simulated bus (D34): said whenever it is so, with what it rests on
  if (onBus) {
    const line = LINES[onBus.lineId];
    text = `${t.onBus(lang === 'zh' ? line.nameZh : line.nameEn, onBus.vehicleId)} ${t.onBusNote} ${t.simulationNotice}${demo ? ` ${t.demoLocation}` : ''}`;
    warn = false;
  }
  if (!text) return null;

  return (
    <div
      role="status"
      className={`glass pointer-events-auto flex max-w-[min(26rem,100%)] items-start gap-2 rounded-2xl px-3 py-2 text-xs leading-snug ${warn ? 'text-amber-900' : 'text-ink'}`}
    >
      <span className="min-w-0 flex-1">{text}</span>
      {warn && (
        <button type="button" onClick={() => setStatus('off')} className="-m-1 rounded-lg p-1 text-ink-soft hover:bg-black/5" aria-label={t.close}>
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      )}
    </div>
  );
}
