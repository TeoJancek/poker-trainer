/** React hook: today's LocalDate, updated at local midnight and when the app comes back to the foreground. */
import { useEffect, useState } from 'react';
import { msUntilNextMidnight, toLocalDate } from './dates';
import type { LocalDate } from './types';

export function useToday(): LocalDate {
  const [today, setToday] = useState(() => toLocalDate());
  useEffect(() => {
    let timer = 0;
    // Same string → React bails out, so calling this when nothing changed is free.
    const refresh = () => setToday(toLocalDate());
    // Re-arm after every check: a timer can fire a little early (clock changes) or very late
    // (the device slept), so it never relies on a single shot landing after midnight.
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        refresh();
        schedule();
      }, msUntilNextMidnight() + 500);
    };
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      refresh();
      schedule();
    };
    refresh(); // the day may have changed between the first render and this effect
    schedule();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('pageshow', wake);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('pageshow', wake);
    };
  }, []);
  return today;
}
