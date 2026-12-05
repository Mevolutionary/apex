// Shared setup. Every test runs cut off from the real world: any request that isn't to the local test server is blocked,
// so the live Firebase project (friends' data), Open Food Facts, USDA and Gemini are never contacted.
// config.js is replaced with a no-cloud config unless a test asks otherwise.
const { test: base, expect } = require('@playwright/test');


async function prepare(page, { welcome = false, cloudConfig = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::|blocked/i.test(m.text())) errors.push(m.text()); });
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  if (!cloudConfig) await page.route(/\/config\.js(\?|$)/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.APEX_CONFIG={firebase:null};' }));
  page.on('requestfailed', r => { if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(r.url())) page.__failed.push(r.url() + ' ' + (r.failure() || {}).errorText); });
  page.__errors = errors; page.__failed = [];
  if (!welcome) await page.addInitScript(() => { try { if (!localStorage.getItem('apex.welcome')) { localStorage.setItem('apex.welcome', '1'); localStorage.setItem('apex.v1.loginAsked', '1'); } } catch (e) {} });
  return errors;
}

// Opens the app and waits until every add-on script has loaded and the first screen is drawn.
async function boot(page) {
  await page.goto('index.html');
  try {
    await page.waitForFunction(() => typeof perfRows === 'function' && document.querySelector('#view') && document.querySelector('#view').children.length > 0, null, { timeout: 15000 });
  } catch (e) {
    // say why the app did not start instead of only timing out
    const st = await page.evaluate(() => ({ perfRows: typeof perfRows, view: (document.querySelector('#view') || {}).childElementCount, storeMode: typeof storeMode === 'undefined' ? '?' : storeMode })).catch(() => ({}));
    throw new Error('App did not draw its first screen: ' + JSON.stringify(st) + ' errors: ' + JSON.stringify(page.__errors || []) + ' failed requests: ' + JSON.stringify(page.__failed || []));
  }
}

// Taps something by its data-a action (and optional data-v), the way the app wires every control.
async function act(page, a, v, extra = '') {
  const sel = `[data-a="${a}"]${v != null ? `[data-v="${v}"]` : ''}${extra}`;
  const el = page.locator(sel).first();
  await el.scrollIntoViewIfNeeded();
  await el.click();
}

const test = base.extend({
  errors: async ({ page }, use) => { await use(await prepare(page)); },
  app: async ({ page, errors }, use) => { await boot(page); await use(page); },
});

module.exports = { test, expect, prepare, boot, act };
