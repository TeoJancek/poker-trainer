import { lazy, Suspense, useEffect } from 'react';
import { AppShell } from './components/AppShell';
import { useRoute } from './router';
import { useAppSound } from './sound/useSounds';
import { useSettings } from './state/store';
import { HomeScreen } from './screens/Home';
import { TrainerScreen } from './screens/Trainer';

// Home and the trainer load with the app; every other screen is its own chunk (all precached by
// the service worker, so they still work offline).
const named = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const PlayScreen = named(() => import('./screens/Play'), 'PlayScreen');
const HandsScreen = named(() => import('./screens/Hands'), 'HandsScreen');
const PostflopScreen = named(() => import('./screens/Postflop'), 'PostflopScreen');
const LearnScreen = named(() => import('./screens/Learn'), 'LearnScreen');
const GlossaryScreen = named(() => import('./screens/Glossary'), 'GlossaryScreen');
const RangesScreen = named(() => import('./screens/Ranges'), 'RangesScreen');
const StatsScreen = named(() => import('./screens/Stats'), 'StatsScreen');
const SettingsScreen = named(() => import('./screens/Settings'), 'SettingsScreen');
const CheckupScreen = named(() => import('./screens/Checkup'), 'CheckupScreen');
const ReportScreen = named(() => import('./screens/Report'), 'ReportScreen');
const ReviewScreen = named(() => import('./screens/Review'), 'ReviewScreen');
const DailyScreen = named(() => import('./screens/Daily'), 'DailyScreen');
const ProgressScreen = named(() => import('./screens/Progress'), 'ProgressScreen');
const DesignShowcase = import.meta.env.DEV ? named(() => import('./design/Showcase'), 'DesignShowcase') : () => null;

export default function App() {
  const { path } = useRoute();
  useAppSound(useSettings().sound);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  return (
    <AppShell>
      <Suspense fallback={<div className="min-h-[60dvh]" aria-busy="true" />}>
        {path === '/' && <HomeScreen />}
        {path === '/train' && <TrainerScreen />}
        {path === '/postflop' && <PostflopScreen />}
        {path === '/play' && <PlayScreen />}
        {path === '/hands' && <HandsScreen />}
        {path === '/learn' && <LearnScreen />}
        {path === '/glossary' && <GlossaryScreen />}
        {path === '/ranges' && <RangesScreen />}
        {path === '/stats' && <StatsScreen />}
        {path === '/settings' && <SettingsScreen />}
        {path === '/checkup' && <CheckupScreen />}
        {path === '/report' && <ReportScreen />}
        {path === '/review' && <ReviewScreen />}
        {path === '/daily' && <DailyScreen />}
        {path === '/progress' && <ProgressScreen />}
        {import.meta.env.DEV && path === '/design' && <DesignShowcase />}
      </Suspense>
    </AppShell>
  );
}
