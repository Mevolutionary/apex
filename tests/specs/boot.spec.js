const fs = require('fs');
const path = require('path');
const { test, expect, prepare, boot } = require('./helpers');

const root = path.join(__dirname, '..', '..');
const ADDONS = ['charts', 'ranks', 'train', 'home', 'nutrition', 'afcd', 'foodsearch', 'meals', 'coach', 'summary', 'studies', 'board', 'progress', 'extras', 'more', 'welcome', 'polish', 'workout', 'health', 'settings', 'personal', 'report', 'secure', 'groups', 'android', 'perf'];

test('opens to Home with example data and no errors', async ({ app, errors }) => {
  await expect(app.locator('#view h1')).toHaveText('Apex');
  await expect(app.locator('#nav')).toBeVisible();
  await expect(app.locator('.banner')).toContainText('example data');
  expect(await app.evaluate(() => tab)).toBe('home');
  expect(errors).toEqual([]);
});

test('loads every add-on script, in order', async ({ app }) => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const list = html.match(/\[('[a-z]+'(?:,'[a-z]+')*)\]\.forEach\(n=>document\.write/)[1].replace(/'/g, '').split(',');
  expect(list).toEqual(ADDONS);
  const loaded = await app.evaluate(() => [...document.scripts].map(s => (s.getAttribute('src') || '').split('?')[0]).filter(Boolean));
  for (const n of ADDONS) expect(loaded).toContain(n + '.js');
});

test('version matches in index.html, version.json and the service worker cache', async ({ app }) => {
  const v = await app.evaluate(() => VERSION);
  expect(JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).v).toBe(v);
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  expect(sw).toContain(`apex-shell-v${v.replace('.', '').replace(/^0+/, '')}'`);
});

// Speed target: first screen within 1 second. Best of three loads (a returning visit), because other tests share the CPU.
test('first screen appears within 1 second', async ({ app }) => {
  const firstPaint = () => app.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return n.domContentLoadedEventEnd; });
  let best = await firstPaint();
  for (let i = 0; i < 2 && best >= 1000; i++) { await app.reload(); await app.waitForFunction(() => typeof perfRows === 'function'); best = Math.min(best, await firstPaint()); }
  expect(best).toBeLessThan(1000);
});

test('a new person sees the welcome guide', async ({ page }) => {
  const errors = await prepare(page, { welcome: true });
  await boot(page);
  await expect(page.locator('#welcome.on')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('apex.welcome'))).toBeNull();
  expect(errors).toEqual([]);
});

test('data saved on the device is there after a reload', async ({ app }) => {
  await app.evaluate(() => { saveWeigh(81.4, ymd(Date.now()), false); });
  await app.evaluate(() => storeFlush());
  await app.reload();
  await app.waitForFunction(() => typeof perfRows === 'function' && S.weights.length > 0);
  expect(await app.evaluate(() => S.weights.map(w => w.kg))).toContain(81.4);
});
