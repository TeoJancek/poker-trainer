import { useEffect } from 'react';
import { AppShell } from './components/AppShell';
import { useRoute } from './router';
import { HomeScreen } from './screens/Home';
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
      {path === '/ranges' && <RangesScreen />}
      {path === '/stats' && <StatsScreen />}
      {path === '/settings' && <SettingsScreen />}
    </AppShell>
  );
}
