/** React hook: today's LocalDate, updated at local midnight and when the app comes back to the foreground. */
import { useEffect, useState } from 'react';
import { msUntilNextMidnight, toLocalDate } from './dates';
import type { LocalDate } from './types';

export function useToday(): LocalDate {
  const [today, setToday] = useState(() => toLocalDate());
  useEffect(() => {
    const refresh = () => setToday(toLocalDate());
    const timer = window.setTimeout(refresh, msUntilNextMidnight() + 500);
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
    };
  }, [today]);
  return today;
}
