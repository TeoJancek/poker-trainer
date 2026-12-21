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

/** @param {{ maskable?: boolean, rounded?: boolean }} opts */
function iconSvg({ maskable = false, rounded = true } = {}) {
  // Maskable icons need their content inside the central 80% "safe zone".
  const scale = maskable ? 0.78 : 1;
  const r = rounded ? 112 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg" cx="70%" cy="20%" r="95%">
      <stop offset="0" stop-color="#173528"/><stop offset="0.55" stop-color="#0f1412"/><stop offset="1" stop-color="#0b0d0c"/>
    </radialGradient>
    <linearGradient id="mint" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#5cf0bb"/><stop offset="1" stop-color="#22d394"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${r}" fill="url(#bg)"/>
  <g transform="translate(256 262) scale(${scale}) translate(-256 -262)">
    <g transform="rotate(-11 200 280)">
      <rect x="112" y="136" width="200" height="280" rx="26" fill="#e9ece9"/>
      <text x="138" y="206" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="62" fill="#d92b3a">A</text>
      <text x="212" y="340" font-family="Arial, Helvetica, sans-serif" font-size="110" fill="#d92b3a" text-anchor="middle">&#9829;</text>
    </g>
    <g transform="rotate(9 312 280)">
      <rect x="212" y="120" width="200" height="280" rx="26" fill="#ffffff"/>
      <text x="238" y="190" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="62" fill="#121514">A</text>
      <text x="312" y="330" font-family="Arial, Helvetica, sans-serif" font-size="124" fill="url(#mint)" text-anchor="middle">&#9824;</text>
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
