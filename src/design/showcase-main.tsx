/** Dev-only entry for /src/design/showcase.html (not part of the production build). */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '../index.css';
import { AppShell } from '../components/AppShell';
import { DesignShowcase } from './Showcase';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppShell>
      <DesignShowcase />
    </AppShell>
  </StrictMode>,
);
