// End-to-end checks in a real browser against the production build: npm run build && npm run test:e2e
// Optional: SHOTS=<dir> saves screenshots, ONLY=<name,name> runs some scenarios.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = fileURLToPath(new URL('..', import.meta.url));
const server = await preview({ root, preview: { port: 4179, strictPort: true }, logLevel: 'error' });
const URL_ = 'http://localhost:4179/?debug', KEY = 'downhill-riders/v1';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;

async function scenario(name, options, fn) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) return;
  const ctx = await browser.newContext(options), page = await ctx.newPage(), errors = [], lines = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const check = (what, ok, info = '') => { if (process.env.ONLY) console.log(ok ? 'ok' : 'FAIL', what, info); lines.push(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${info !== '' ? ` (${info})` : ''}`); if (!ok) failed++; };
  const t = {
    page, ctx, check,
    open: async () => { await page.goto(URL_); await page.waitForFunction(() => window.__DR?.store.getState().ready, null, { timeout: 60000 }); },
    // Software rendering is slow, so start each scenario at the cheapest preset.
    quality: (q) => page.evaluate(([k, q]) => localStorage.setItem(k, JSON.stringify({ settings: { quality: q } })), [KEY, q]),
    get: (fn) => page.evaluate(`(() => { const { world: w, store } = __DR; const p = w.player; return ${fn}; })()`),
    until: (fn) => page.waitForFunction(`(() => { const { world: w, store } = __DR; const p = w.player; return ${fn}; })()`, null, { timeout: 15000 }),
    shot: (n) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }),
  };
  try { await fn(t); } catch (e) {
    const state = await t.get('JSON.stringify({ phase: store.getState().phase, mode: w.mode, input: w.input, s: p.s, d: p.d, h: p.h, speed: p.speed, grounded: p.grounded, bailed: p.bailed, trick: w.tricks.current })').catch(() => '');
    check('scenario completed', false, `${e.message.split('\n')[0]} ${/e2e.mjs:\d+/.exec(e.stack.split('scenario').pop() ?? '')?.[0] ?? ''} ${state}`);
  }
  check('no console errors', errors.length === 0, errors[0] ?? '');
  console.log([name, ...lines].join('\n'));
  await ctx.close();
}

const desktop = { viewport: { width: 640, height: 360 } };
const phone = { viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
const click = (t, name) => t.page.getByRole('button', { name, exact: true }).click();
const clearRoad = (t) => t.get('(w.collision.obstacles.length = 0, w.collision.cars.length = 0)');

await Promise.all([
  scenario('desktop controls', desktop, async (t) => {
    const { page, check, get, until } = t;
    await page.goto(URL_); await t.quality('low'); await t.open();
    await t.shot('menu');
    await click(t, 'Play');
    check('play starts a countdown', (await get('w.mode')) === 'countdown');
    await until("w.mode === 'racing'"); await clearRoad(t);
    await page.keyboard.down('ArrowUp'); await until('p.tuck > 0.8'); check('up tucks', true); await page.keyboard.up('ArrowUp');
    await until('p.speed > 10');
    for (const [key, dir] of [['KeyA', -1], ['ArrowRight', 1]]) {
      const d0 = await get('p.d'); await page.keyboard.down(key); await until(`(p.d - ${d0}) * ${dir} > 0.4`); await page.keyboard.up(key);
      check(`${key} steers`, true);
    }
    await page.keyboard.down('ShiftLeft'); await until('p.sliding'); await page.waitForTimeout(700); await page.keyboard.up('ShiftLeft'); await until('!p.sliding');
    check('slide scores', (await get('w.score.score')) > 0, await get('w.score.score'));
    await page.keyboard.press('Space'); await until('!p.grounded'); await page.keyboard.press('KeyE'); await until("w.tricks.current === 'kickflip'");
    check('space jumps, E kickflips', true);
    await until('p.grounded'); check('landing pays the kickflip', (await get("w.score.counts.Kickflip ?? 0")) === 1);
    await page.keyboard.press('Space'); await until('!p.grounded'); await page.keyboard.press('KeyQ'); await until("w.tricks.current === 'spin360'"); check('Q spins', true); await until('p.grounded');
    await until('!p.bailed');
    await page.keyboard.down('KeyS'); await until('p.speed < 3'); await page.keyboard.up('KeyS'); check('down brakes', true);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    const a = await get('[w.clock, w.progress.time, p.s]'); await page.waitForTimeout(600); const b = await get('[w.clock, w.progress.time, p.s]');
    check('pause freezes the simulation', a.join() === b.join()); await t.shot('pause');
    await page.keyboard.press('Escape'); await until(`w.clock > ${b[0]}`); check('escape resumes', true);
    await page.keyboard.press('Escape'); await click(t, 'Restart'); check('restart resets the run', (await get('w.progress.time + w.score.score')) === 0);
    await page.keyboard.press('Escape'); await click(t, 'Main menu'); check('main menu', (await get('store.getState().phase')) === 'menu');
  }),

  scenario('full race and persistence', desktop, async (t) => {
    const { page, check, get, until } = t;
    await page.goto(URL_); await t.quality('low'); await t.open();
    await click(t, 'Settings');
    await page.getByRole('radio', { name: 'medium' }).click(); await page.getByRole('radio', { name: 'low' }).click();
    await page.getByLabel('Music').fill('0.2'); await page.getByLabel('Steering').fill('1.25'); await t.shot('settings');
    await click(t, 'Done'); await click(t, 'Play');
    check('steering setting reaches the game', (await get('w.sensitivity')) === 1.25);
    // Ride the whole course; fast-forward the simulation between rendered frames.
    await get('(w.autopilotRace = true, 0)');
    await page.evaluate(() => new Promise((done) => { const { world: w } = window.__DR; const f = () => { for (let i = 0; i < 180 && !w.result; i++) w.step(1 / 90); if (w.result) done(); else requestAnimationFrame(f); }; f(); }));
    await until("store.getState().phase === 'results'");
    const r = await get('store.getState().result');
    check('race can be finished', r.outcome === 'finished', `${r.time.toFixed(1)} s, ${Math.round(r.score)} points`);
    check('distance is the full course', r.distance > 2500, `${Math.round(r.distance)} m`);
    await page.waitForTimeout(1500); await t.shot('results');
    check('results show the score', (await page.locator('.final strong').textContent()).replace(',', '') === String(Math.round(r.score)));
    await page.reload(); await page.waitForFunction(() => window.__DR?.store.getState().ready, null, { timeout: 60000 });
    const s = await get('store.getState()');
    check('best score persists', Math.round(s.best.score) === Math.round(r.score));
    check('settings persist', s.settings.music === 0.2 && s.settings.controls === 1.25 && s.settings.quality === 'low');
    await click(t, 'Play'); await until("w.mode === 'racing'");
    await get('(() => { for (let i = 0; i < 5; i++) { p.bailed = false; p.invuln = 0; p.bail("test"); } })()');
    await until("store.getState().result?.outcome === 'failed'"); await page.waitForTimeout(1200); check('five bails ends the run', true); await t.shot('failed');
    await click(t, 'Try again'); check('can retry after failing', (await get('w.mode')) === 'countdown' && (await get('p.bails')) === 0);
  }),
]);

await Promise.all([
  scenario('touch', phone, async (t) => {
    const { page, check, get, until } = t;
    await page.goto(URL_); await t.quality('low'); await t.open(); await t.shot('touch-menu');
    await page.getByRole('button', { name: 'Play', exact: true }).tap(); await until("w.mode === 'racing'"); await clearRoad(t); await until('p.speed > 9');
    const cdp = await t.ctx.newCDPSession(page), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
    const at = async (sel) => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const pts = { jump: await at('.p-jump'), flip: await at('.p-flip'), spin: await at('.p-spin') };
    const tap = async (n) => { await touch('touchStart', [[9, ...pts[n]]]); await touch('touchEnd', []); };
    const d0 = await get('p.d');
    await touch('touchStart', [[1, 120, 260]]); await touch('touchMove', [[1, 75, 260]]); await until(`p.d < ${d0} - 0.3`); check('stick steers', true, (await get('w.input.steer')).toFixed(2));
    await get('p.d = 1');
    const slide = await at('.p-slide'), jump = await at('.p-jump');
    await touch('touchStart', [[1, 75, 260], [2, ...slide]]); await until('p.sliding'); check('slide while steering', (await get('w.input.steer')) < -0.5); await t.shot('touch-slide');
    await touch('touchStart', [[1, 75, 260], [2, ...slide], [3, ...jump]]); await until('!p.grounded'); check('third finger jumps', true);
    /* CDP can only lift all fingers at once, so this one release is synthetic. */ await page.evaluate(() => document.querySelector('.p-slide').dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))); await until('!w.input.slide'); check('releasing one finger keeps the stick', (await get('w.input.steer')) < -0.5);
    await touch('touchEnd', []); await until('w.input.steer === 0'); check('stick recentres', true);
    // Each synthetic touch takes about a second to be acknowledged here; give the jumps enough air for two.
    await get('(window.__tricks = [], w.on((e) => { if (e.type === "trickStart") window.__tricks.push(e.label); if (e.type === "jump") queueMicrotask(() => { p.vy = 26; }); }), 0)');
    await until('p.grounded && !p.bailed && p.speed > 6');
    await tap('jump'); await until('!p.grounded'); await tap('flip'); await until('window.__tricks.includes("Kickflip")'); check('flip button', true);
    await until('p.grounded && !p.bailed'); await tap('jump'); await until('!p.grounded'); await tap('spin'); await until('window.__tricks.includes("360")'); check('spin button', true);
    await until('p.grounded && !p.bailed && p.speed > 6');
    await touch('touchStart', [[4, ...(await at('.p-brake'))]]); await until('p.speed < 3'); await touch('touchEnd', []); check('brake button', true);
    check('page did not scroll or zoom', await page.evaluate(() => scrollY === 0 && visualViewport.scale === 1));
    const overlap = await page.evaluate(() => {
      const els = [...document.querySelectorAll('.pad, .pause, .hud-speed, .hud-score, .hud-tl, .hud-progress')].map((e) => [e.className, e.getBoundingClientRect()]);
      const out = [];
      els.forEach(([a, r], i) => els.slice(i + 1).forEach(([b, q]) => {
        const round = a.includes('pad ') && b.includes('pad ');
        const hit = round ? Math.hypot(r.x + r.width / 2 - q.x - q.width / 2, r.y + r.height / 2 - q.y - q.height / 2) < (r.width + q.width) / 2 : r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom;
        if (hit) out.push(`${a} / ${b}`);
      }));
      return out.join(', ') + (els.some(([, r]) => r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) ? ' offscreen' : '');
    });
    check('no overlapping controls', overlap === '', overlap);
    await page.locator('.pause').tap(); check('pause button', (await get('store.getState().phase')) === 'paused'); await t.shot('touch-pause');
  }),

  scenario('portrait', { ...phone, viewport: { width: 360, height: 760 } }, async (t) => {
    const { page, check, until } = t;
    await page.goto(URL_); await t.quality('low'); await t.open();
    check('asks to rotate', await page.locator('.rotate').isVisible()); await t.shot('portrait');
    await page.getByRole('button', { name: 'Play upright' }).tap(); await t.shot('portrait-menu');
    await page.evaluate(() => window.__DR.store.getState().start()); await until("w.mode === 'racing' && p.speed > 9");
    check('playable upright', await page.locator('.p-jump').isVisible()); await t.shot('portrait-play');
  }),

  scenario('installable and offline', desktop, async (t) => {
    const { page, check } = t;
    await page.goto(URL_); await t.quality('low');
    const m = await page.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json());
    check('manifest', m.display === 'fullscreen' && m.orientation === 'landscape' && m.icons.length === 3);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => page.reload());
    await t.ctx.setOffline(true); await t.open(); check('loads offline', true);
    check('hidden debug API without the flag', await (async () => { await page.goto('http://localhost:4179/'); return page.evaluate(() => !('__DR' in window)); })());
  }),
]);

await browser.close(); await server.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
