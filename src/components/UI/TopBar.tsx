import { AREA_LABEL, AREA_SHORT, useT } from '../../i18n/strings';
import { useAppStore } from '../../state/useAppStore';
import type { CampusAreaId } from '../../types/geography';
import { EnvironmentControl } from './EnvironmentControl';
import { LocateButton, LocationNotice } from './LocateControl';

const AREAS: (CampusAreaId | 'all')[] = ['all', 'upper', 'middle', 'lower'];

/**
 * First row: brand on the left; my location, compass (tap for north-up), the clock and lighting
 * control, and language on the right. A location notice, when there is one, goes under the rest.
 * Area buttons: second row on phones (with the location button at its end), under the language
 * button elsewhere.
 */
export function TopBar() {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const requestArea = useAppStore((s) => s.requestArea);
  const requestNorth = useAppStore((s) => s.requestNorth);
  // navigation has its own banner across the top
  const navigating = useAppStore((s) => s.navActive);
  if (navigating) return null;

  return (
    <header
      data-hud="top"
      className="pointer-events-none absolute inset-x-0 top-0 z-30 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-4"
    >
      <div className="glass pointer-events-auto flex min-w-0 max-w-full items-center gap-2.5 justify-self-start rounded-2xl px-3 py-2 sm:px-4">
        <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-brand text-white shadow-sm" aria-hidden>
          <svg viewBox="0 0 24 24" className="size-5" fill="currentColor"><path d="M12 2C8 2 5 5.1 5 9c0 5.3 7 13 7 13s7-7.7 7-13c0-3.9-3-7-7-7Zm0 9.6A2.6 2.6 0 1 1 12 6.4a2.6 2.6 0 0 1 0 5.2Z" /></svg>
        </div>
        <div className="min-w-0 leading-tight">
          <h1 className="truncate text-[15px] font-bold tracking-tight text-ink">{t.appName}</h1>
          <p className="hidden text-xs text-ink-soft sm:block">{t.tagline}</p>
        </div>
      </div>

      <div className="pointer-events-auto flex items-center gap-2 justify-self-end">
        <div className="hidden md:block">
          <LocateButton />
        </div>
        <button
          type="button"
          onClick={requestNorth}
          className="glass grid size-10 place-items-center rounded-2xl"
          aria-label={t.northUp}
          title={t.northUp}
        >
          {/* needle points to north on screen; --wf-heading is set by the camera rig every frame */}
          <svg viewBox="0 0 32 32" className="size-8" style={{ transform: 'rotate(var(--wf-heading, 0deg))' }} aria-hidden>
            <path d="M16 3 21 16H11Z" fill="#e5484d" />
            <path d="M16 29 11 16h10Z" fill="#9aa3b5" />
            <text x="16" y="13.4" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#fff">{t.north}</text>
          </svg>
        </button>
        <EnvironmentControl />
        <div className="glass flex items-center rounded-2xl p-1">
          <button
            type="button"
            onClick={() => setLanguage(lang === 'en' ? 'zh' : 'en')}
            className="rounded-xl px-3 py-1.5 text-sm font-semibold text-ink hover:bg-white/80"
            aria-label={lang === 'en' ? 'Switch to Chinese' : '切换到英文'}
          >
            {lang === 'en' ? '中文' : 'EN'}
          </button>
        </div>
      </div>

      {/* phones: a full-width second row with the areas, and the location button at its end */}
      <div className="col-span-2 row-start-2 flex min-w-0 items-center justify-between gap-2 md:col-span-1 md:col-start-2 md:justify-end">
        <nav
          className="glass pointer-events-auto flex min-w-0 max-w-full gap-1 overflow-x-auto rounded-2xl p-1"
          aria-label={lang === 'en' ? 'Campus areas' : '校园区域'}
        >
          {AREAS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => requestArea(a)}
              className="whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-medium text-ink hover:bg-white/80"
            >
              <span className="sm:hidden">{a === 'all' ? t.allCampusShort : AREA_SHORT[a][lang]}</span>
              <span className="hidden sm:inline">{a === 'all' ? t.allCampus : AREA_LABEL[a][lang]}</span>
            </button>
          ))}
        </nav>
        <div className="pointer-events-auto shrink-0 md:hidden">
          <LocateButton />
        </div>
      </div>
      <div className="col-span-2 row-start-3 flex justify-end">
        <LocationNotice />
      </div>
    </header>
  );
}
