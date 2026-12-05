const { test, expect, act } = require('./helpers');

// Open Food Facts is blocked in tests, so results come from the built-in Australian list (AFCD) and your own foods.
test('search and add a food to today', async ({ app, errors }) => {
  await app.evaluate(() => go('food'));
  await act(app, 'fd-add');
  await expect(app.locator('#sheet')).toBeVisible();
  await app.locator('#fd-q').fill('banana'); // N4: the search box is on top of Add food
  const first = app.locator('#fd-res [data-a="fd-pick"]').first();
  await expect(first).toBeVisible({ timeout: 10000 });
  const name = (await first.locator('.nm').innerText()).split('\n')[0].trim();
  expect(name.toLowerCase()).toContain('banana');
  await first.click();
  await expect(app.locator('#fd-g')).toBeVisible();
  await app.locator('#fd-g').fill('120');
  await act(app, 'fd-save');

  await expect.poll(() => app.evaluate(() => (S.food[ymd(Date.now())] || []).length)).toBe(1);
  const e = await app.evaluate(() => S.food[ymd(Date.now())][0]);
  expect(e.g).toBe(120);
  await expect(app.locator('#view')).toContainText(name.slice(0, 12));

  // it is remembered as one of your foods and survives a reload
  expect(await app.evaluate(() => S.foods.length)).toBeGreaterThan(0);
  await app.evaluate(() => storeFlush());
  await app.reload();
  await app.waitForFunction(() => typeof perfRows === 'function');
  expect(await app.evaluate(() => (S.food[ymd(Date.now())] || []).length)).toBe(1);
  expect(errors).toEqual([]);
});

test('search shows a clear message when the product database is offline', async ({ app }) => {
  await app.evaluate(() => { go('food'); nutAction('fd-search'); });
  await app.locator('#fd-q').fill('zzqx brand');
  await expect(app.locator('#fd-res')).toContainText(/could not be reached|No matches/, { timeout: 10000 });
});

test('quick add with typed numbers', async ({ app }) => {
  await app.evaluate(() => { go('food'); nutAction('fd-quick'); });
  await expect(app.locator('#sheet')).toBeVisible();
  const inputs = app.locator('#sheet input[inputmode="decimal"], #sheet input[type="number"]');
  expect(await inputs.count()).toBeGreaterThan(0);
});
