// Renders the app icon SVG to the PNG sizes needed for the PWA manifest and iOS.
// Usage: npm run icons   (needs Playwright + Chromium: `npm i -D playwright && npx playwright install chromium`)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// require() also honours NODE_PATH, so a globally installed Playwright works too.
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = (f) => path.join(root, 'public', f);

const SPADE =
  'M50 3C44 20 7 36 7 62c0 14 10 22 21 22 8 0 14.5-4 18.5-10C46 84 41 92 32 97h36c-9-5-14-13-14.5-23C57.5 80 64 84 72 84c11 0 21-8 21-22C93 36 56 20 50 3Z';

/**
 * An ivory ace with a mint spade over a dark card, on lit green felt. Shapes only (no fonts), so it
 * looks the same everywhere.
 * @param {{ maskable?: boolean, rounded?: boolean }} opts
 */
function iconSvg({ maskable = false, rounded = true } = {}) {
  // Maskable icons need their content inside the central 80% "safe zone".
  const scale = maskable ? 0.8 : 1;
  const r = rounded ? 112 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg" cx="50%" cy="22%" r="95%">
      <stop offset="0" stop-color="#1b7a50"/><stop offset="0.5" stop-color="#0d4029"/><stop offset="1" stop-color="#061a11"/>
    </radialGradient>
    <linearGradient id="card" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e9e6dc"/>
    </linearGradient>
    <linearGradient id="back" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#26322c"/><stop offset="1" stop-color="#0d1310"/>
    </linearGradient>
    <linearGradient id="mint" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1fd08f"/><stop offset="1" stop-color="#07774c"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${r}" fill="url(#bg)"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <g transform="rotate(-13 256 420)">
      <rect x="112" y="92" width="238" height="326" rx="34" fill="url(#back)" stroke="#3ee6a8" stroke-opacity="0.75" stroke-width="7"/>
    </g>
    <g transform="rotate(7 256 420)">
      <rect x="160" y="100" width="246" height="336" rx="36" fill="#000000" opacity="0.32"/>
      <rect x="152" y="86" width="246" height="336" rx="36" fill="url(#card)"/>
      <path d="${SPADE}" transform="translate(171 144) scale(2.08)" fill="url(#mint)"/>
    </g>
  </g>
</svg>`;
}

const targets = [
  { file: 'icon-192.png', size: 192, svg: iconSvg() },
  { file: 'icon-512.png', size: 512, svg: iconSvg() },
  { file: 'icon-maskable-512.png', size: 512, svg: iconSvg({ maskable: true, rounded: false }) },
  // iOS applies its own rounded mask, so the apple-touch-icon is square.
  { file: 'apple-touch-icon.png', size: 180, svg: iconSvg({ rounded: false }) },
];

writeFileSync(out('favicon.svg'), iconSvg());

const browser = await chromium.launch();
const page = await browser.newPage();
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${t.svg.replace('<svg ', `<svg width="${t.size}" height="${t.size}" `)}</body></html>`,
  );
  writeFileSync(out(t.file), await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: t.size, height: t.size } }));
  console.log('wrote', t.file);
}
await browser.close();
