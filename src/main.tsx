import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/inter';
import './index.css';
import App from './App';
import { initStore } from './state/store';

registerSW({ immediate: true });

// Dev only: `__seed()` in the console fills the app with a simulated player (see src/dev/seed.ts).
if (import.meta.env.DEV) void import('./dev/seed').then((m) => m.installDevSeed());

// Ask the browser not to clear saved progress when space runs low.
void navigator.storage?.persist?.().catch(() => {});

void initStore().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
