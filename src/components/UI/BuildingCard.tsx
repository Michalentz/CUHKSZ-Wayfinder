import { buildingById } from '../../data/campus';
import { AREA_LABEL, CATEGORY_LABEL, HEIGHT_SOURCE_LABEL, NAME_SOURCE_LABEL, useT } from '../../i18n/strings';
import { useAppStore } from '../../state/useAppStore';
import { focusBuilding } from './BuildingList';
import { directionsWith } from './DirectionsPanel';
import { placeById } from '../../data/navigation';

/** Details of the selected building, with the provenance of every number shown. */
export function BuildingCard() {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const id = useAppStore((s) => s.selectedBuildingId);
  const panelOpen = useAppStore((s) => s.panelOpen);
  const select = useAppStore((s) => s.selectBuilding);
  const b = id ? buildingById.get(id) : undefined;
  if (!b) return null;

  const primary = lang === 'zh' ? b.nameZh ?? b.nameEn : b.nameEn;
  const secondary = lang === 'zh' ? b.nameEn : b.nameZh;
  const estimated = b.heightSource === 'ESTIMATED_FROM_OFFICIAL_MAP' || b.heightSource === 'CATEGORY_DEFAULT';

  return (
    <section
      aria-live="polite"
      data-hud="card"
      className={`glass absolute inset-x-3 z-40 rounded-3xl p-4 shadow-2xl sm:inset-x-auto sm:right-4 sm:w-[360px]
                  ${panelOpen
                    ? 'bottom-[calc(min(52dvh,30rem)+0.75rem)] md:bottom-4'
                    : /* phones: sit above the Buildings button */ 'bottom-[calc(max(1rem,env(safe-area-inset-bottom))+3.5rem)] sm:bottom-[max(1rem,env(safe-area-inset-bottom))]'}`}
    >
      <div className="flex items-start gap-3">
        <span className={`cat-dot cat-${b.category} mt-1.5`} aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold leading-snug text-ink">{primary}</h2>
          {secondary && <p className="text-sm text-ink-soft">{secondary}</p>}
          <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
            <span className="chip">{CATEGORY_LABEL[b.category][lang]}</span>
            {b.campusArea && <span className="chip">{AREA_LABEL[b.campusArea][lang]}</span>}
            <span className="chip">
              {t.height}: {estimated ? `${t.approx} ` : b.heightSource === 'OSM_PARTS' ? `${t.upTo} ` : ''}{Math.round(b.heightM)} m{b.levels ? ` · ${b.levels} ${t.storeys}` : ''}
            </span>
          </p>
        </div>
        <button type="button" onClick={() => select(null)} className="-mr-1 -mt-1 rounded-xl p-2 text-ink-soft hover:bg-black/5 hover:text-ink" aria-label={t.close}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
      {b.aliases.length > 0 && (
        <p className="mt-3 text-sm text-ink"><span className="text-ink-soft">{t.alsoKnownAs}: </span>{b.aliases.join(' · ')}</p>
      )}
      {b.note && <p className="mt-2 rounded-xl bg-sky-50 px-3 py-2 text-[13px] text-sky-950 ring-1 ring-sky-100">{lang === 'zh' ? b.noteZh ?? b.note : b.note}</p>}
      <details className="mt-3 text-xs text-ink-soft">
        <summary className="cursor-pointer select-none font-semibold">{t.dataSources}</summary>
        <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
          <li>{NAME_SOURCE_LABEL[b.nameSource][lang]}</li>
          <li>{t.footprintFromOsm} {b.osmId}</li>
          <li>{HEIGHT_SOURCE_LABEL[b.heightSource][lang]}</li>
        </ul>
      </details>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => focusBuilding(b)} className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm hover:brightness-110">
          {t.flyHere}
        </button>
        {placeById.has(`b:${b.id}`) && (
          <>
            <button type="button" onClick={() => directionsWith(`b:${b.id}`, 'to')} className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-brand shadow-sm ring-1 ring-brand/30 hover:bg-brand/8">
              {t.directionsHere}
            </button>
            <button type="button" onClick={() => directionsWith(`b:${b.id}`, 'from')} className="rounded-xl px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-black/5 hover:text-ink">
              {t.fromHere}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
