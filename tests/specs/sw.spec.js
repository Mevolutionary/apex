// The service worker keeps Apex opening at the gym with no signal. The app only registers it on https, so the test
// registers it by hand on the local server, then checks the saved files and an offline launch.
const { test, expect, prepare, boot } = require('./helpers');

test('service worker saves the app and it opens offline', async ({ page, context }) => {
  await prepare(page);
  await boot(page);
  const v = await page.evaluate(() => VERSION);
  await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 10000 }).toBe(true).catch(async () => {
    await page.reload(); await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 10000 }).toBe(true);
  });

  const cacheName = await page.evaluate(() => caches.keys().then(k => k.filter(n => n.startsWith('apex-shell-'))));
  expect(cacheName).toEqual([`apex-shell-v${v.replace('.', '').replace(/^0+/, '')}`]);
  const shell = await page.evaluate(async n => (await (await caches.open(n)).keys()).map(r => new URL(r.url).pathname + new URL(r.url).search), cacheName[0]);
  for (const f of ['/index.html', '/config.js', '/manifest.webmanifest', '/data/afcd-r3.json?v=1']) expect(shell).toContain(f);

  // a reload while online saves the page plus every add-on script for this version
  await page.reload();
  await page.waitForFunction(() => typeof perfRows === 'function');
  await expect.poll(async () => {
    const keys = await page.evaluate(async n => (await (await caches.open(n)).keys()).map(r => new URL(r.url).pathname + new URL(r.url).search), cacheName[0]);
    return keys.filter(k => k.endsWith('.js?v=' + v)).length;
  }, { timeout: 10000 }).toBeGreaterThanOrEqual(16);

  // no signal: the app still opens from the saved copy
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => typeof perfRows === 'function' && document.querySelector('#view').children.length > 0, null, { timeout: 15000 });
  await expect(page.locator('#nav')).toBeVisible();
  await context.setOffline(false);
});

test('the update check reads version.json past the service worker', async () => {
  const fs = require('fs'), path = require('path');
  const sw = fs.readFileSync(path.join(__dirname, '..', '..', 'sw.js'), 'utf8');
  expect(sw).toContain("searchParams.has('u')"); // ?u= requests always go to the network
});
