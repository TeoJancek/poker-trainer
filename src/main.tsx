import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/inter';
import './index.css';
import App from './App';

registerSW({ immediate: true });

// Dev only: `__seed()` in the console fills the app with a simulated player (see src/dev/seed.ts).
if (import.meta.env.DEV) void import('./dev/seed').then((m) => m.installDevSeed());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
