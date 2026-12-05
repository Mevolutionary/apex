const { test, expect, act } = require('./helpers');

// Every screen the dock or launcher can open, read from the app itself so new screens are covered automatically.
test('every screen draws without errors', async ({ app, errors }) => {
  const screens = await app.evaluate(() => Object.keys(ITEMS).filter(k => ITEMS[k].kind === 'screen'));
  expect(screens.length).toBeGreaterThanOrEqual(8);
  for (const id of screens) {
    await app.evaluate(id => { closeSheet(); go(id); }, id);
    await expect.poll(() => app.evaluate(() => tab)).toBe(id);
    await expect(app.locator('#view h1, #view h2').first()).toBeVisible();
    expect(await app.evaluate(() => document.querySelector('#view').innerText.trim().length)).toBeGreaterThan(20);
  }
  expect(errors).toEqual([]);
});

test('dock buttons switch screens', async ({ app }) => {
  const items = app.locator('#nav .di');
  const n = await items.count();
  expect(n).toBeGreaterThanOrEqual(2);
  const dock = await app.evaluate(() => dock());
  for (let i = n - 1; i >= 0; i--) {
    await items.nth(i).click();
    await expect.poll(() => app.evaluate(() => tab)).toBe(dock[i]);
    await expect(items.nth(i)).toHaveAttribute('aria-current', 'page');
  }
});

test('the launcher opens and lists every feature', async ({ app }) => {
  await app.evaluate(() => launcherOpen());
  await expect(app.locator('#launch')).toBeVisible();
  const n = await app.evaluate(() => Object.keys(ITEMS).length);
  await expect(app.locator('#linner .ltile')).toHaveCount(n);
  await app.evaluate(() => launcherClose());
});

test('every Settings group opens', async ({ app, errors }) => {
  await act(app, 'settings');
  await expect(app.locator('#setpage')).toBeVisible();
  const groups = await app.locator('#setpage [data-a="sp-go"]').evaluateAll(b => b.map(x => x.dataset.v));
  expect(groups).toEqual(['account', 'general', 'pers', 'workouts', 'food', 'devices', 'privacy', 'about']);
  for (const g of groups) {
    await app.locator(`#setpage [data-a="sp-go"][data-v="${g}"]`).click();
    await expect(app.locator('#sp-det .sp-title')).toBeVisible();
    expect(await app.locator('#sp-det .sp-card').innerText()).not.toBe('');
    await app.locator('#sp-det [data-a="sp-back"]').click();
    await expect(app.locator('#sp-det')).toBeHidden();
  }
  expect(errors).toEqual([]);
});

test('main sheets open and close', async ({ app, errors }) => {
  const sheets = [
    () => platesSheet(),
    () => { go('food'); nutAction('fd-add'); },
    () => { go('food'); nutAction('fd-search'); },
    () => { go('food'); nutAction('fd-goal'); },
    () => loginSheet(),
    () => { go('train'); pickSheet(); },
  ];
  for (const f of sheets) {
    await app.evaluate(`(${f})()`);
    await expect(app.locator('#scrim.on')).toBeVisible();
    await expect(app.locator('#sheet')).not.toBeEmpty();
    await app.evaluate(() => closeSheet());
    await expect(app.locator('#scrim')).not.toHaveClass(/\bon\b/, { timeout: 2000 });
  }
  expect(errors).toEqual([]);
});
