import { useEffect } from 'react';
import { AppShell } from './components/AppShell';
import { useRoute } from './router';
import { DesignShowcase } from './design/Showcase';
import { CheckupScreen } from './screens/Checkup';
import { DailyScreen } from './screens/Daily';
import { ProgressScreen } from './screens/Progress';
import { ReportScreen } from './screens/Report';
import { ReviewScreen } from './screens/Review';
import { GlossaryScreen } from './screens/Glossary';
import { HomeScreen } from './screens/Home';
import { LearnScreen } from './screens/Learn';
import { RangesScreen } from './screens/Ranges';
import { SettingsScreen } from './screens/Settings';
import { StatsScreen } from './screens/Stats';
import { TrainerScreen } from './screens/Trainer';

export default function App() {
  const { path } = useRoute();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  return (
    <AppShell>
      {path === '/' && <HomeScreen />}
      {path === '/train' && <TrainerScreen />}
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
    </AppShell>
  );
}
