// Rasterises public/icons/icon.svg into the PWA icon sizes. Needs Playwright's Chromium.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('../public/icons/', import.meta.url), svg = readFileSync(new URL('icon.svg', dir), 'utf8');
const b = await chromium.launch();
for (const [name, size, radius] of [['icon-192', 192, 42], ['icon-512', 512, 112], ['icon-maskable-512', 512, 0]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px;border-radius:${radius}px;overflow:hidden">${svg}</div>`);
  await p.screenshot({ path: new URL(`${name}.png`, dir).pathname, omitBackground: true });
}
await b.close();
