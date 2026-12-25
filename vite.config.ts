/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the site from https://teojancek.github.io/poker-trainer/
// so every asset URL must be prefixed with /poker-trainer/.
const BASE = '/poker-trainer/';

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Streetwise: poker trainer',
        short_name: 'Streetwise',
        description: 'Learn No-Limit Hold’em from your first cards to the river: preflop ranges, postflop decisions, lessons and a coach that finds your leaks.',
        id: BASE,
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'any',
        background_color: '#0d0f0e',
        theme_color: '#0d0f0e',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Web Worker chunks (the postflop coach) are plain .js files, so they are precached too.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        // Only Latin font subsets are needed offline.
        globIgnores: ['**/inter-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2'],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
