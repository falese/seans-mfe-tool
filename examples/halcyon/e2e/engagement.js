/**
 * One engagement, played as a captain would: through the stations only.
 *
 *   node e2e/engagement.js          # Battle stations, fore shield, close and fire — expect victory
 *   LAZY=1 node e2e/engagement.js   # leave engineering alone — expect defeat
 *   SERVERLESS=1 SHELL_URL=http://localhost:8080/ node e2e/engagement.js   # the play/ build
 *
 * Set CHROMIUM_PATH if Playwright's own browser is missing (as check:rust-wasm does).
 * Needs the stack up (scripts/dev-up.sh, register.sh) and a fresh scenario
 * (POST :5201/api/commands/reset). Nothing here polls: every number the
 * captain reads arrives by an ADR-132 refetch, and the per-station /graphql
 * counts it prints show which slices changed.
 */
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const path = require('path');
const OUT = process.env.OUT || path.join(__dirname, 'out');
require('fs').mkdirSync(OUT, { recursive: true });
const SHELL = process.env.SHELL_URL || 'http://localhost:5200/';
const shot = (n) => path.join(OUT, `${n}.png`);
(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // React dev warnings and the browser's own favicon probe are not failures.
  page.on('console', (m) => { if (m.type() === 'error' && !/Warning:|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(`${r.status()} ${r.url()}`); });
  const calls = {};
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.pathname === '/graphql') calls[u.port] = (calls[u.port] || 0) + 1;
  });

  await page.goto(SHELL);
  // SERVERLESS=1: the play/ build, which mounts the bridge itself.
  if (!process.env.SERVERLESS) {
    await page.waitForSelector('[aria-label="daemon connected"]', { timeout: 20000 });
    execSync(path.join(__dirname, '..', 'scripts', 'bridge.sh'));
  }
  for (const id of ['bridge', 'helm', 'tactical', 'engineering']) await page.waitForSelector(`[data-testid="${id}"]`, { timeout: 20000 });
  await page.waitForFunction(() => /\d{3}/.test(document.querySelector('[data-testid="heading"]')?.textContent || ''), null, { timeout: 10000 });
  const before = { ...calls };

  // Captain's orders, all through the stations.
  const eng = page.locator('[data-testid="engineering"]');
  if (!process.env.LAZY) await eng.getByRole('button', { name: 'Battle stations', exact: true }).click();
  if (!process.env.LAZY) await eng.getByRole('button', { name: 'Order allocation', exact: true }).click();
  await page.waitForTimeout(300);
  console.log('engineering reply:', await eng.locator('[data-testid="reply"]').textContent());
  if (!process.env.LAZY) await page.locator('[data-testid="tactical"] button', { hasText: 'fore' }).click();
  await page.locator('[data-hit="K-1"]').click();
  await page.locator('[data-testid="helm"] button', { hasText: '100%' }).click();
  await page.getByRole('button', { name: '4×', exact: true }).click();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();

  const t0 = Date.now();
  let fired = 0;
  let stopped = false;
  let mid = false;
  let outcome = null;
  while (Date.now() - t0 < 90000) {
    const state = await page.evaluate(() => ({
      clock: document.querySelector('[data-testid="clock"]')?.textContent,
      outcome: document.querySelector('[data-testid="outcome"]')?.textContent || null,
      ready: /Firing solution/.test(document.querySelector('[data-testid="tactical"]')?.textContent || ''),
      charge: document.querySelector('[data-testid="beam-charge"]')?.style.width,
      range: (document.querySelector('[data-contact="K-1"]')?.textContent || '').match(/([\d.]+)km/)?.[1],
      hull: document.querySelector('[data-testid="hull"]')?.textContent,
    }));
    if (state.outcome) { console.log('OUTCOME', state.outcome); outcome = state.outcome; break; }
    if (!stopped && state.range && Number(state.range) < 6) {
      await page.locator('[data-testid="helm"] button', { hasText: 'All stop' }).click();
      stopped = true;
    }
    if (state.ready && state.charge === '100%') {
      await page.getByRole('button', { name: 'Fire beams', exact: true }).click();
      fired++;
    }
    if (!mid && fired >= 1) { mid = true; await page.screenshot({ path: shot('battle') }); console.log('mid-fight', state); }
    await page.waitForTimeout(250);
  }
  await page.screenshot({ path: shot(process.env.LAZY ? 'end-lazy' : 'end') });
  const after = {};
  for (const k of Object.keys(calls)) after[k] = calls[k] - (before[k] || 0);
  console.log('volleys', fired, '· /graphql calls during the fight by port', after);
  console.log('errors', errors.slice(0, 5));
  await browser.close();
  const expected = process.env.LAZY ? /lost/ : /destroyed/;
  if (!outcome || !expected.test(outcome) || errors.length) process.exit(1);
})();
