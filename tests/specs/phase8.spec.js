// Phase 8 (personalisation): U1 removing sets by swipe, button or both.
const { test, expect } = require('./helpers');

const sets = app => app.evaluate(() => S.active.exercises[0].sets.map(s => (s.done ? 'x' : '-') + (s.w ?? '')).join(' '));

test('U1 Personalisation is its own Settings group, and Swipe is the default with no − button', async ({ app }) => {
  await app.evaluate(() => { go('train'); startWorkout(['bench']); });
  expect(await app.evaluate(() => setsMode())).toBe('swipe');
  await expect(app.locator('#view [data-a="set-rm-last"]')).toHaveCount(0);
  await expect(app.locator('#view .addset')).toHaveText('Add set');
  await expect(app.locator('#view [data-a="set-type"][data-s="0"]')).toHaveAttribute('aria-label', /Swipe left to delete/);
  await app.evaluate(() => settingsSheet());
  await expect(app.locator('#sp-root .sp-row[data-v="pers"]')).toContainText('Personalisation');
  expect(await app.evaluate(() => S.settings.pers)).toBeUndefined(); // nothing stored until someone picks
});

for (const mode of ['button', 'both']) {
  test(`U1 ${mode}: − removes the last unticked set (or the last set when all are ticked), with Undo`, async ({ app }) => {
    await app.evaluate(() => { go('train'); startWorkout(['bench']); });
    await app.evaluate(m => { S.settings.pers = { sets: m }; save('settings'); render(); }, mode);
    const minus = app.locator('#view [data-a="set-rm-last"][data-x="0"]');
    await expect(minus).toBeVisible();
    await expect(minus).toHaveAttribute('aria-label', /Remove a set from/);
    // tick the first and last of three sets: − takes the middle (last unticked) one
    await app.evaluate(() => { const s = S.active.exercises[0].sets; s.forEach((x, i) => { x.w = 60 + i; x.r = 5 }); s[0].done = true; s[2].done = true; save('active'); render(); });
    await minus.click();
    expect(await sets(app)).toBe('x60 x62');
    await expect(app.locator('#toast')).toContainText('Set deleted');
    await app.locator('#toast .undo').click();
    expect(await sets(app)).toBe('x60 -61 x62');
    // all ticked: − takes the last set
    await app.evaluate(() => { S.active.exercises[0].sets[1].done = true; save('active'); render(); });
    await minus.click();
    expect(await sets(app)).toBe('x60 x61');
    // Add set still adds, and the − goes away with the last set
    await app.locator('#view [data-a="add-set"][data-x="0"]').click();
    expect(await app.evaluate(() => S.active.exercises[0].sets.length)).toBe(3);
    for (let k = 0; k < 3; k++) await minus.click();
    expect(await app.evaluate(() => S.active.exercises[0].sets.length)).toBe(0);
    await expect(minus).toHaveCount(0);
    await expect(app.locator('#view [data-a="add-set"][data-x="0"]')).toBeVisible();
    const aria = await app.evaluate(() => { S.active.exercises[0].sets.push({ w: null, r: null, done: false }); render(); return document.querySelector('#view [data-a="set-type"][data-s="0"]').getAttribute('aria-label'); });
    if (mode === 'button') expect(aria).not.toContain('Swipe'); else expect(aria).toContain('Swipe left to delete');
  });
}

test('U1 the Settings control saves the choice, survives a reload, and Swipe again clears it', async ({ app }) => {
  await app.evaluate(() => settingsSheet('pers'));
  await expect(app.locator('#sp-det .sp-title')).toHaveText('Personalisation');
  await app.locator('#sp-det [data-a="pers"][data-v="button"]').first().click();
  expect(await app.evaluate(() => S.settings.pers)).toEqual({ sets: 'button' });
  await expect(app.locator('#sp-det [data-a="pers"][data-v="button"]').first()).toHaveClass(/on/);
  await expect(app.locator('#sp-det')).toContainText('Swiping is off');
  await app.waitForTimeout(400); // let the settings document reach IndexedDB
  await app.reload();
  await app.waitForFunction(() => typeof setsMode === 'function' && S.settings);
  expect(await app.evaluate(() => setsMode())).toBe('button');
  await app.evaluate(() => settingsSheet('pers'));
  await app.locator('#sp-det [data-a="pers"][data-v="swipe"]').first().click();
  expect(await app.evaluate(() => S.settings.pers)).toBeUndefined();
});

test('U1 Button only turns the row swipe off', async ({ app }) => {
  await app.evaluate(() => { go('train'); startWorkout(['bench']); S.settings.pers = { sets: 'button' }; render(); });
  const touch = await app.evaluate(() => { try { new Touch({ identifier: 1, target: document.body, clientX: 0, clientY: 0 }); return true } catch (e) { return false } });
  test.skip(!touch, 'this WebKit build cannot make touch events');
  await app.evaluate(() => new Promise(res => {
    const row = document.querySelector('#view .srow[data-s="1"]'), b = row.getBoundingClientRect(), x = b.right - 30, y = b.top + b.height / 2;
    const t = cx => new Touch({ identifier: 1, target: row, clientX: cx, clientY: y });
    const fire = (type, cx) => row.querySelector('.prev').dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t(cx)], changedTouches: [t(cx)] }));
    fire('touchstart', x); for (let k = 1; k <= 6; k++) fire('touchmove', x - 260 * k / 6); fire('touchend', x - 260); setTimeout(res, 350);
  }));
  expect(await app.evaluate(() => S.active.exercises[0].sets.length)).toBe(3);
});
