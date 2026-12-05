// Phase 4 (food) rules: N1 one ranking score with baby and specialty foods held back, N2 forgiving search,
// N4 Add food opens on likely foods for this time of day.
// Open Food Facts is blocked in tests; where branded results matter, foodSearch is replaced with a fake that feeds raw
// products through offItem, the same way the real one does.
const { test, expect, act } = require('./helpers');

const names = app => app.locator('#fd-res [data-a="fd-pick"] .nm').evaluateAll(l => l.map(e => e.firstChild.textContent.trim()));
async function search(app, q) {
  await app.locator('#fd-q').fill(q);
  await expect(app.locator('#fd-res [data-a="fd-pick"]').first()).toBeVisible({ timeout: 10000 });
  await expect(app.locator('#fd-wait')).toHaveCount(0, { timeout: 10000 });
  return names(app);
}
// fake product database: raw Open Food Facts products, put through offItem like the real search
const fakeOFF = products => `foodSearch=async()=>(${JSON.stringify(products)}).map(offItem).filter(Boolean)`;
const prod = (name, brand, kcal, extra = {}) => Object.assign({ code: String(Math.random()).slice(2, 15), product_name: name, brands: brand, countries_tags: ['en:australia'],
  nutriments: { 'energy-kcal_100g': kcal, proteins_100g: 5, carbohydrates_100g: 10, fat_100g: 2 } }, extra);

test('N2 a typo still finds it, and cooked chicken breast comes before raw', async ({ app }) => {
  await app.evaluate(() => { go('food'); addSheet(); });
  const n = await search(app, 'chiken brest');
  expect(n[0].toLowerCase()).toMatch(/chicken.*breast/);
  expect(n[0].toLowerCase()).not.toContain('raw');
  const exact = await search(app, 'chicken breast');
  expect(exact[0].toLowerCase()).toMatch(/chicken.*breast/);
  expect(exact[0].toLowerCase()).not.toContain('raw');
  expect(exact.some(x => /chicken.*breast.*raw/i.test(x))).toBe(true); // raw is still there, further down
});

test('N2 spacing, punctuation and other names are ignored', async ({ app }) => {
  await app.evaluate(() => { S.foods.unshift({ n: 'Weet-Bix', b: 'Sanitarium', per: { k: 355, p: 12, c: 67, f: 1.4 }, serv: 30 }); go('food'); addSheet(); });
  for (const q of ['weetbix', 'weet bix', 'Weet-Bix', 'WEET BIX']) expect((await search(app, q))[0], q).toBe('Weet-Bix');
  const y = await search(app, 'greek yogurt'); // AFCD spells it yoghurt
  expect(y[0].toLowerCase()).toContain('yoghurt');
});

test('N2 an exact match always ranks above a fuzzy one, even a favourite', async ({ app }) => {
  await app.evaluate(() => { S.foods.unshift({ n: 'Rics crackers', b: '', per: { k: 400, p: 8, c: 80, f: 4 }, fav: true }); go('food'); addSheet(); });
  const n = await search(app, 'rice');
  expect(n[0].toLowerCase()).toContain('rice');
  const fav = n.indexOf('Rics crackers');
  if (fav >= 0) expect(n.slice(0, fav).every(x => /rice/i.test(x))).toBe(true);
});

test('N1 your own foods first, then AFCD, then branded by scans and complete data', async ({ app }) => {
  await app.evaluate(f => { eval(f); S.foods.unshift({ n: 'Oat milk', b: 'Mine', per: { k: 45, p: 1, c: 7, f: 1.5 } }); go('food'); addSheet(); },
    fakeOFF([prod('Oat milk barista', 'Rare brand', 80, { unique_scans_n: 2, completeness: 0.3 }), prod('Oat milk barista', 'Popular brand', 59, { unique_scans_n: 5000, completeness: 0.9 })]));
  await search(app, 'oat milk');
  const subs = await app.locator('#fd-res [data-a="fd-pick"] .nm span').allInnerTexts();
  expect(subs[0]).toContain('Your food');
  const all = await names(app), withSubs = all.map((x, i) => x + ' | ' + subs[i]);
  const pop = withSubs.findIndex(x => x.includes('Popular brand')), rare = withSubs.findIndex(x => x.includes('Rare brand'));
  expect(pop).toBeGreaterThan(0);
  expect(pop).toBeLessThan(rare);
});

test('N1 baby and specialty foods wait behind a button unless the search names them', async ({ app }) => {
  await app.evaluate(f => { eval(f); go('food'); addSheet(); },
    fakeOFF([prod('Full cream milk', 'Dairy Co', 64, { unique_scans_n: 40 }), prod('Infant formula milk stage 1', 'Baby Co', 66, { unique_scans_n: 900 }),
      prod('Puppy milk', 'Pet Co', 70, { categories_tags: ['en:pet-food'] })]));
  let n = await search(app, 'milk');
  expect(n.some(x => /infant|puppy/i.test(x))).toBe(false);
  const btn = app.locator('#fd-res [data-a="fs-spec"]');
  await expect(btn).toHaveText(/^Show \d+ baby and specialty foods$/); // the two above, plus AFCD's breast milk
  await btn.click();
  n = await names(app);
  const firstSpec = n.findIndex(x => /infant|puppy|human/i.test(x));
  expect(n.filter(x => /infant|puppy/i.test(x)).length).toBe(2);
  expect(n.slice(firstSpec).every(x => /infant|puppy|human/i.test(x))).toBe(true); // all at the bottom
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  n = await search(app, 'infant formula');
  expect(n[0]).toMatch(/infant formula/i);
  await expect(app.locator('#fd-res [data-a="fs-spec"]')).toHaveCount(0);
  // produce is not baby food
  expect(await app.evaluate(() => fsIsSpec({ n: 'Baby spinach', b: '', per: { k: 23 } }))).toBe(false);
});

test('N1 near-duplicates collapse into one row', async ({ app }) => {
  await app.evaluate(f => { eval(f); go('food'); addSheet(); },
    fakeOFF([prod('Greek Yoghurt', 'Chobani', 97), prod('Greek yoghurt', 'chobani', 97), prod('Greek yoghurt plain', 'Chobani', 97)]));
  await search(app, 'chobani');
  const subs = await app.locator('#fd-res [data-a="fd-pick"] .nm').allInnerTexts();
  expect(subs.filter(x => /^Greek yoghurt\n/i.test(x)).length).toBe(1);
});

test('N4 Add food opens with search on top and likely foods for this meal', async ({ app }) => {
  await app.evaluate(() => {
    const m = mealNow(), day = t => ymd(new Date(foodDay + 'T12:00').getTime() - t * DAY);
    for (const d of [1, 2, 4]) S.food[day(d)] = [{ id: 'o' + d, n: 'Rolled oats', m, g: 50, k: 190, p: 6.5, c: 30, f: 4 }, { id: 'x' + d, n: 'Other meal food', m: (m + 1) % 4, g: 100, k: 100, p: 1, c: 1, f: 1 }];
    S.food[day(1)].push({ id: 'b1', n: 'Banana', m, g: 120, k: 107, p: 1.3, c: 24, f: 0.3 });
    go('food'); addSheet();
  });
  const top = await app.evaluate(() => [...document.querySelector('#sheet .sheet-body, #sheet').querySelectorAll('#fd-q, #fd-res, .lgrid')].map(e => e.id || e.className));
  expect(top).toEqual(['fd-q', 'fd-res', 'lgrid']);
  await expect(app.locator('#fd-res [data-a="fs-yday"]').first()).toContainText("Same as yesterday's");
  const first = app.locator('#fd-res [data-a="fs-pick"]').first();
  await expect(first).toContainText('Rolled oats');
  await expect(first).toContainText('50 g');
  await expect(app.locator('#fd-res')).not.toContainText('Other meal food');
  expect(await app.locator('#fd-res [data-a="fs-pick"]').count()).toBeLessThanOrEqual(8);

  // + adds the usual amount to this meal, with Undo
  await act(app, 'fs-add', '0');
  let today = await app.evaluate(() => dayList(foodDay).map(e => [e.n, e.g, e.m === mealNow()]));
  expect(today).toEqual([['Rolled oats', 50, true]]);
  await app.locator('#toast .undo').click();
  expect(await app.evaluate(() => dayList(foodDay).length)).toBe(0);

  // a row opens the amount screen at the usual amount
  await act(app, 'fs-pick', '0');
  await expect(app.locator('#fd-g')).toHaveValue('50');
  await expect(app.locator('#sheet [data-a="fd-amt"]').first()).toContainText('Usual (50 g)');

  // same as yesterday adds both foods
  await app.evaluate(() => addSheet());
  await act(app, 'fs-yday');
  today = await app.evaluate(() => dayList(foodDay).map(e => e.n).sort());
  expect(today).toEqual(['Banana', 'Rolled oats']);
});

test('N4 typing hides the other tools; clearing brings the suggestions back', async ({ app }) => {
  await app.evaluate(() => { S.foods.unshift({ n: 'Toast', b: '', per: { k: 250, p: 9, c: 45, f: 3 }, serv: 35 }); go('food'); addSheet(); });
  await expect(app.locator('#sheet .fs-more')).toBeVisible();
  await search(app, 'banana');
  await expect(app.locator('#sheet .fs-more')).toBeHidden();
  await app.locator('#fd-q').fill('');
  await expect(app.locator('#sheet .fs-more')).toBeVisible();
  await expect(app.locator('#fd-res [data-a="fs-pick"]').first()).toContainText('Toast');
});

// N5: a fake camera (a canvas stream) and a fake BarcodeDetector stand in for the phone's camera
const fakeCamera = reads => `(() => {
  navigator.mediaDevices.getUserMedia = async () => { const c = document.createElement('canvas'); c.width = 64; c.height = 48; c.getContext('2d').fillRect(0, 0, 64, 48); return c.captureStream(5) };
  HTMLVideoElement.prototype.play = function () { return Promise.resolve() }; // real playback stalls when many test pages run at once
  let n = 0; window.BarcodeDetector = class { async detect() { return ++n >= ${reads} ? [{ rawValue: '9300633600000' }] : [] } };
  window.__hap = 0; haptic = () => { window.__hap++ }; window.__code = null; lookupCode = c => { window.__code = c };
})()`;

test('N5 the camera opens at once and a read gives a haptic', async ({ app }) => {
  const ok = await app.evaluate(() => !!(navigator.mediaDevices && HTMLCanvasElement.prototype.captureStream));
  test.skip(!ok, 'this WebKit build has no canvas streams');
  await app.evaluate(f => { eval(f); go('food'); addSheet(); nutAction('fd-scan') }, fakeCamera(2));
  await expect(app.locator('#sheet')).toHaveAttribute('data-kind', 'fd-scan');
  await expect.poll(() => app.evaluate(() => window.__code), { timeout: 10000 }).toBe('9300633600000'); // generous: the suite runs in parallel
  expect(await app.evaluate(() => window.__hap)).toBe(1);
});

test('N5 after 8 seconds with no read, offer the label scan and search', async ({ app }) => {
  const ok = await app.evaluate(() => !!(navigator.mediaDevices && HTMLCanvasElement.prototype.captureStream));
  test.skip(!ok, 'this WebKit build has no canvas streams');
  await app.evaluate(f => { eval(f); go('food'); nutAction('fd-scan') }, fakeCamera(1e9));
  const help = app.locator('#scan-help');
  await expect(help).toBeHidden();
  await expect(help).toBeVisible({ timeout: 10000 });
  await expect(help).toContainText('Scan the label instead');
  await expect(help.locator('[data-a="fd-search"]')).toBeVisible();
});

test('N5 a barcode that is not in the database offers "Scan the label instead" first', async ({ app }) => {
  await app.evaluate(() => { offBarcode = async () => ({ item: null }); go('food'); lookupCode('9300633600000') });
  await expect(app.locator('#sheet h2')).toHaveText('Product not in the database');
  const primary = app.locator('#sheet .btn.primary');
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveText('Scan the label instead');
});

// N3: everyday serving units from AUSNUT 2023 food measures, grams one tap away
test('N3 the amount screen offers everyday units and starts at a medium one', async ({ app }) => {
  await app.evaluate(() => { go('food'); addSheet(); });
  await search(app, 'banana cavendish raw');
  await app.locator('#fd-res [data-a="fd-pick"]').first().click();
  const chip = app.locator('#sheet [data-a="fd-amt"]', { hasText: '1 medium banana' });
  await expect(chip).toBeVisible({ timeout: 5000 });
  await expect(chip).toContainText('127 g');
  await expect(app.locator('#fd-g')).toHaveValue('127'); // no usual amount, so it starts at the medium banana
  await app.locator('#sheet [data-a="fd-amt"]', { hasText: '1 large banana' }).click();
  await expect(app.locator('#fd-g')).toHaveValue('146'); // the grams are right there to change
  await expect(app.locator('#sheet [data-a="fd-amt"][data-v="100"]')).toBeVisible(); // plain grams still offered
});

test('N3 a remembered AFCD food keeps its units; the usual amount still wins', async ({ app }) => {
  await app.evaluate(async () => {
    await afcdLoad(); const f = afcdData.find(x => /^Egg, chicken, whole, raw/.test(x.n)); remember(f);
    go('food'); confirmSheet2(Object.assign({}, S.foods[0], { _g: 102 }), '');
  });
  await expect(app.locator('#sheet [data-a="fd-amt"]', { hasText: '1 egg' })).toBeVisible({ timeout: 5000 });
  await expect(app.locator('#fd-g')).toHaveValue('102');
});

test('N3 the measures file is credited and cached for offline use', () => {
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..', '..');
  expect(fs.existsSync(path.join(root, 'data', 'AUSNUT-LICENCE.md'))).toBe(true);
  expect(fs.readFileSync(path.join(root, 'afcd.js'), 'utf8')).toContain('AUSNUT 2023');
  expect(fs.readFileSync(path.join(root, 'sw.js'), 'utf8')).toContain('data/ausnut-measures.json?v=1');
  const m = JSON.parse(fs.readFileSync(path.join(root, 'data', 'ausnut-measures.json'), 'utf8'));
  expect(Object.keys(m).length).toBeGreaterThan(500);
});
