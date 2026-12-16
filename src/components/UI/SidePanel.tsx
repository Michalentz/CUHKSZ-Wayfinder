import { useT } from '../../i18n/strings';
import { useAppStore, type PanelTab } from '../../state/useAppStore';
import { ShuttlePanel } from '../Transport/ShuttlePanel';
import { AboutPanel } from './AboutPanel';
import { BuildingList } from './BuildingList';
import { DirectionsPanel } from './DirectionsPanel';

/** Left panel on wide screens; bottom sheet on phones. */
export function SidePanel() {
  const t = useT();
  const tab = useAppStore((s) => s.panelTab);
  const open = useAppStore((s) => s.panelOpen);
  const setTab = useAppStore((s) => s.setPanelTab);
  const setOpen = useAppStore((s) => s.setPanelOpen);
  const tabs: { id: PanelTab; label: string }[] = [
    { id: 'buildings', label: t.buildings },
    { id: 'directions', label: t.directions },
    { id: 'shuttles', label: t.shuttles },
    { id: 'about', label: t.about },
  ];
  const navigating = useAppStore((s) => s.navActive);
  // the sky view fills the screen and has its own bar with the way back (D37)
  const skyView = useAppStore((s) => s.skyLook !== null);

  if (navigating || skyView) return null;
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-hud="bottom"
        className="glass absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 z-30 flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-ink shadow-lg sm:left-4 md:bottom-auto md:top-24"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M4 6h16M4 12h16M4 18h10" /></svg>
        {tabs.find((x) => x.id === tab)?.label ?? t.buildings}
      </button>
    );
  }

  return (
    <aside
      data-hud="panel"
      className="glass absolute inset-x-0 bottom-0 z-30 flex h-[min(52dvh,30rem)] flex-col rounded-t-3xl pb-[env(safe-area-inset-bottom)] shadow-2xl
                 md:inset-x-auto md:bottom-4 md:left-4 md:top-24 md:h-auto md:w-[340px] md:rounded-3xl"
    >
      <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-black/15 md:hidden" aria-hidden />
      <div className="flex items-center gap-1 px-3 pb-2 pt-2">
        <div role="tablist" className="flex flex-1 gap-1 rounded-xl bg-black/5 p-1">
          {tabs.map((x) => (
            <button
              key={x.id}
              role="tab"
              aria-selected={tab === x.id}
              type="button"
              onClick={() => setTab(x.id)}
              className={`flex-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[13px] font-semibold transition ${tab === x.id ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink'}`}
            >
              {x.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setOpen(false)} className="rounded-xl p-2 text-ink-soft hover:bg-black/5 hover:text-ink" aria-label={t.hidePanel}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
      {tab === 'buildings' ? <BuildingList /> : tab === 'directions' ? <DirectionsPanel /> : tab === 'shuttles' ? <ShuttlePanel /> : <AboutPanel />}
    </aside>
  );
}
