import { useEffect, useState } from 'react';
import { appNow } from '../services/appClock';

/** The current time (epoch ms, app clock), refreshed every `periodMs`. Timetable rules read it as campus time. */
export function useCampusNow(periodMs = 15_000): number {
  const [now, setNow] = useState(() => appNow());
  useEffect(() => {
    const id = setInterval(() => setNow(appNow()), periodMs);
    return () => clearInterval(id);
  }, [periodMs]);
  return now;
}
