import { useEffect } from 'react';
import { BusCard } from '../../../src/components/Transport/BusCard';
import { StopCard } from '../../../src/components/Transport/StopCard';
import { BuildingCard } from '../../../src/components/UI/BuildingCard';
import { NavigationOverlay } from '../../../src/components/UI/NavigationOverlay';
import { SidePanel } from '../../../src/components/UI/SidePanel';
import { SkyBar } from '../../../src/components/UI/SkyBar';
import { TopBar } from '../../../src/components/UI/TopBar';
import { useT } from '../../../src/i18n/strings';
import { isDemoTime } from '../../../src/services/appClock';
import { initDemoLocation } from '../../../src/services/deviceLocation';
import { useAppStore } from '../../../src/state/useAppStore';

/**
 * src/App.tsx for the Mini Program: the same panels, cards and notices, from the same components.
 * Two differences: the 3D scene is not a child here (the page holds the WebGL canvas under this
 * tree, see pages/index/index.wxml), so the panels are direct children of the page; and the
 * language sets the navigation bar title instead of the document's lang attribute.
 */
export function AppMP() {
  const t = useT();
  // cards carry the notices themselves; the footer would show through them
  const cardOpen = useAppStore((s) => Boolean(s.selectedBuildingId || s.selectedStopKey || s.selectedBusId));
  const demoLocation = useAppStore((s) => Boolean(s.myFix?.demo));
  // navigation carries the notices in its own bottom bar
  const navigating = useAppStore((s) => s.navActive);
  useEffect(initDemoLocation, []);
  useEffect(() => {
    wx.setNavigationBarTitle({ title: t.appName });
  }, [t.appName]);

  return (
    <>
      <TopBar />
      <SidePanel />
      <BuildingCard />
      <StopCard />
      <BusCard />
      <NavigationOverlay />
      {!navigating && <SkyBar />}
      <footer className={`pointer-events-none absolute bottom-1 right-2 z-20 hidden max-w-[60vw] rounded-lg bg-white/60 px-2 py-1 text-right text-[10px] leading-tight text-ink/70 backdrop-blur-sm ${cardOpen || navigating ? '' : 'md:block'}`}>
        <p>{t.attribution}</p>
        <p>{t.simulationNotice}</p>
        {isDemoTime && <p className="font-semibold text-amber-900">{t.demoTime}</p>}
        {demoLocation && <p className="font-semibold text-amber-900">{t.demoLocation}</p>}
        <p>{t.prototypeNotice}</p>
      </footer>
    </>
  );
}
