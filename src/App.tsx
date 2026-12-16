import { CampusScene } from './components/CampusScene/CampusScene';
import { BusCard } from './components/Transport/BusCard';
import { StopCard } from './components/Transport/StopCard';
import { BuildingCard } from './components/UI/BuildingCard';
import { NavigationOverlay } from './components/UI/NavigationOverlay';
import { SkyBar } from './components/UI/SkyBar';
import { SidePanel } from './components/UI/SidePanel';
import { TopBar } from './components/UI/TopBar';
import { useT } from './i18n/strings';
import { isDemoTime } from './services/appClock';
import { initDemoLocation } from './services/deviceLocation';
import { useAppStore } from './state/useAppStore';
import { useEffect } from 'react';

export default function App() {
  const t = useT();
  const lang = useAppStore((s) => s.language);
  // cards carry the notices themselves; the footer would show through them
  const cardOpen = useAppStore((s) => Boolean(s.selectedBuildingId || s.selectedStopKey || s.selectedBusId));
  const demoLocation = useAppStore((s) => Boolean(s.myFix?.demo));
  // navigation carries the notices in its own bottom bar
  const navigating = useAppStore((s) => s.navActive);
  useEffect(initDemoLocation, []);
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  }, [lang]);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-sky text-ink select-none">
      <CampusScene />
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
    </main>
  );
}
