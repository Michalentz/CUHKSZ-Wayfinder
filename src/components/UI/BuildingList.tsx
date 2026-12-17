import { useMemo, useState } from 'react';
import { buildingTopY } from '../Buildings/Buildings';
import { campusBuildings } from '../../data/campus';
import { AREA_LABEL, CATEGORY_LABEL, useT } from '../../i18n/strings';
import { searchBuildings } from '../../services/campusBuildings';
import { buildingViewPoints } from '../../services/cameraViews';
import { useAppStore } from '../../state/useAppStore';
import type { CampusBuilding } from '../../types/buildings';
import type { CampusAreaId } from '../../types/geography';
import { viewportWidth } from '../../platform';

const AREA_ORDER: CampusAreaId[] = ['lower', 'middle', 'upper'];
const listed = campusBuildings.filter((b) => b.nameSource !== 'UNNAMED');

export function focusBuilding(b: CampusBuilding) {
  const s = useAppStore.getState();
  s.selectBuilding(b.id);
  s.requestFit(buildingViewPoints(b, buildingTopY.get(b.id) ?? b.heightM), { minDistance: 110 });
  if (viewportWidth() < 768) s.setPanelOpen(false);
}

export function BuildingList() {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  const selectedId = useAppStore((s) => s.selectedBuildingId);
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchBuildings(listed, query), [query]);
  const grouped = useMemo(
    () => AREA_ORDER.map((a) => ({ area: a, items: results.filter((b) => b.campusArea === a) })).filter((g) => g.items.length),
    [results],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <label className="relative mx-3 mb-2 block">
        <span className="sr-only">{t.searchBuildings}</span>
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.searchBuildings}
          className="w-full rounded-xl border border-black/5 bg-white/90 py-2.5 pl-9 pr-3 text-sm text-ink shadow-inner outline-none placeholder:text-ink-soft/70 focus:ring-2 focus:ring-brand/40"
        />
      </label>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {grouped.length === 0 && <p className="px-3 py-6 text-center text-sm text-ink-soft">{t.noResults} “{query}”</p>}
        {grouped.map((g) => (
          <section key={g.area} className="mb-2">
            <h3 className="sticky top-0 z-10 bg-white/90 px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-soft backdrop-blur">
              {AREA_LABEL[g.area][lang]}
            </h3>
            <ul>
              {g.items.map((b) => {
                const primary = lang === 'zh' ? b.nameZh ?? b.nameEn : b.nameEn;
                const secondary = lang === 'zh' ? b.nameEn : b.nameZh;
                return (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => focusBuilding(b)}
                      className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-brand/8 ${selectedId === b.id ? 'bg-brand/12 ring-1 ring-brand/30' : ''}`}
                    >
                      <span className={`cat-dot cat-${b.category}`} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{primary}</span>
                        <span className="block truncate text-xs text-ink-soft">
                          {secondary ? `${secondary} · ` : ''}{CATEGORY_LABEL[b.category][lang]}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
