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

// ---------- U2 opening screen ----------
test('U2 the opening screen applies on a fresh launch only', async ({ app }) => {
  expect(await app.evaluate(() => tab)).toBe('home'); // default: Home, as before
  await app.evaluate(() => { S.settings.pers = { open: 'train' }; save('settings'); });
  await app.waitForTimeout(400);
  await app.reload();
  await app.waitForFunction(() => typeof persGet === 'function' && document.querySelector('#view') && document.querySelector('#view').children.length);
  expect(await app.evaluate(() => tab)).toBe('train');
  // coming back to an open app keeps the screen you were on
  await app.evaluate(() => { go('body'); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pageshow')); });
  expect(await app.evaluate(() => tab)).toBe('body');
  await app.evaluate(() => { S.settings.pers = { open: 'food' }; save('settings'); });
  await app.waitForTimeout(400);
  await app.reload();
  await app.waitForFunction(() => typeof persGet === 'function' && document.querySelector('#view') && document.querySelector('#view').children.length);
  expect(await app.evaluate(() => tab)).toBe('food');
});

// ---------- U3 week start ----------
test('U3 weekly totals and the calendar follow the week start', async ({ app }) => {
  await app.clock.setFixedTime(new Date('2026-12-09T12:00:00')); // a Wednesday
  const r = await app.evaluate(() => {
    const at = s => new Date(s).getTime(), w = (id, t) => ({ id, name: 'W', start: at(t), end: at(t) + 36e5, exercises: [{ exId: 'bench', sets: [{ w: 60, r: 8 }] }] });
    S.workouts = [w('a', '2026-12-06T10:00:00'), w('b', '2026-12-08T10:00:00')]; recomputePRs(S.workouts);
    const thisWeek = () => S.workouts.filter(x => x.start >= weekStart()).length, head = () => { go('history'); return [...document.querySelectorAll('#view .cal .cw')].map(e => e.textContent).join('') };
    const out = {};
    S.settings.pers = { week: 'mon' }; out.mon = { start: new Date(weekStart()).getDay(), n: thisWeek(), head: head(), streak: streak(S.workouts) };
    S.settings.pers = { week: 'sun' }; out.sun = { start: new Date(weekStart()).getDay(), n: thisWeek(), head: head(), streak: streak(S.workouts) };
    return out;
  });
  expect(r.mon).toEqual({ start: 1, n: 1, head: 'MTWTFSS', streak: 2 }); // Sunday the 6th is last week
  expect(r.sun).toEqual({ start: 0, n: 2, head: 'SMTWTFS', streak: 1 }); // both in this week
  // not chosen: the region decides (Monday when it cannot tell)
  expect(await app.evaluate(() => { delete S.settings.pers; return [0, 1].includes(wkDay0()) })).toBe(true);
});

// ---------- U4 filled-in numbers ----------
test('U4 filled-in numbers look filled in but never count until typed in or ticked', async ({ app }) => {
  await app.evaluate(() => {
    const t = Date.now() - 3 * 864e5; S.workouts = [{ id: 'prev', name: 'P', start: t, end: t + 36e5, exercises: [{ exId: 'bench', sets: [{ w: 60, r: 10 }, { w: 60, r: 10 }, { w: 60, r: 10 }] }] }]; recomputePRs(S.workouts);
    S.settings.pers = { last: 'fill' }; go('train'); startWorkout(['bench']); render();
  });
  const w0 = app.locator('#w-0-0'), r1 = app.locator('#r-0-1');
  await expect(w0).toHaveClass(/pf/);
  expect(await w0.inputValue()).not.toBe('');
  expect(await app.evaluate(() => S.active.exercises[0].sets.every(s => s.w == null && s.r == null && !s.done))).toBe(true); // shown, not stored
  // typing makes it real and plain
  await r1.fill('7'); await r1.dispatchEvent('input');
  await expect(r1).not.toHaveClass(/pf/);
  expect(await app.evaluate(() => S.active.exercises[0].sets[1].r)).toBe(7);
  // ticking takes the filled-in numbers
  await app.locator('[data-a="check"][data-x="0"][data-s="0"]').click();
  const s = await app.evaluate(() => S.active.exercises[0].sets.map(x => ({ w: x.w, r: x.r, done: !!x.done })));
  expect(s[0].done).toBe(true); expect(s[0].w).toBeGreaterThan(0); expect(s[0].r).toBeGreaterThan(0);
  expect(s[2]).toEqual({ w: null, r: null, done: false }); // untouched: nothing that could count towards PRs or volume
  // Faint (the default) keeps them as placeholders
  await app.evaluate(() => { S.settings.pers = { last: 'faint' }; render(); });
  expect(await app.locator('#w-0-2').inputValue()).toBe('');
  await expect(app.locator('#w-0-2')).not.toHaveClass(/pf/);
});

// ---------- U5 accent, U6 theme ----------
test('U5 U6 theme and accent switch at once, Dark and Standard stay the default', async ({ app }) => {
  const look = () => app.evaluate(() => ({ light: document.documentElement.classList.contains('light'), acc: document.documentElement.dataset.acc || null, bg: getComputedStyle(document.body).backgroundColor }));
  const before = await look();
  expect(before.light).toBe(false); expect(before.acc).toBe(null);
  await app.evaluate(() => settingsSheet('pers'));
  await app.locator('#sp-det [data-a="pers"][data-k="theme"][data-v="light"]').click();
  const l = await look();
  expect(l.light).toBe(true); expect(l.bg).not.toBe(before.bg);
  expect(await app.evaluate(() => JSON.parse(localStorage.getItem('apex.pers')))).toEqual({ theme: 'light' }); // copy for a flash-free start
  await app.locator('#sp-det [data-a="pers"][data-k="accent"][data-v="green"]').click();
  expect((await look()).acc).toBe('green');
  await expect(app.locator('#sp-det [data-k="accent"][data-v="green"]')).toHaveAttribute('aria-pressed', 'true');
  for (const a of ['current', 'blue', 'green', 'orange', 'pink']) await expect(app.locator(`#sp-det [data-k="accent"][data-v="${a}"]`)).toHaveAttribute('aria-label', /\w/);
  await app.locator('#sp-det [data-a="pers"][data-k="theme"][data-v="auto"]').click();
  expect(await app.evaluate(() => S.settings.pers.theme)).toBe('auto');
});

// ---------- U7 storage and sync ----------
async function fakeCloud(page) {
  await page.evaluate(() => {
    window.__writes = [];
    fb = { db: 'db', F: { doc: (db, ...p) => p.join('/'), serverTimestamp: () => 'ts', setDoc: async (path, d) => { window.__writes.push([path, JSON.parse(JSON.stringify(d))]); } } };
    fbUser = { uid: 'test-user' }; cloudReady = true; cloudState = 'synced';
  });
}
test('U7 choices sync to the account when signed in, and the account wins on sign-in', async ({ app }) => {
  await fakeCloud(app);
  await app.evaluate(() => settingsSheet('pers'));
  await app.locator('#sp-det [data-a="pers"][data-k="sets"][data-v="both"]').click();
  await expect.poll(() => app.evaluate(() => (__writes.filter(w => w[0] === 'users/test-user/data/settings').pop() || [])[1]?.settings?.pers)).toEqual({ sets: 'both' });
  // signing in on a device with its own unsynced choices: the account's saved choices win, the rest is merged as before
  const got = await app.evaluate(async () => {
    S.settings.pers = { theme: 'light', sets: 'button' }; S.weights = [{ d: '2026-11-01', kg: 80 }]; markUnsynced('settings', true); markUnsynced('weights', true); cloudReady = false;
    vaultSync = () => {}; checkOwner = () => {}; phFlush = () => {};
    const docs = [{ id: 'settings', data: () => ({ settings: { unit: 'kg', pers: { accent: 'blue' } }, custom: [], routines: [], u: { toMillis: () => 5 } }) }, { id: 'weights', data: () => ({ list: [{ d: '2026-11-02', kg: 81 }], u: { toMillis: () => 5 } }) }];
    fbUser = { uid: 'u7-new-device' }; fb.F.collection = () => 'c'; fb.F.getDocs = async () => ({ forEach: f => docs.forEach(f) });
    await pull();
    return { pers: S.settings.pers, weights: S.weights.map(w => w.d) };
  });
  expect(got.pers).toEqual({ accent: 'blue' });
  expect(got.weights).toEqual(['2026-11-01', '2026-11-02']);
});

// ---------- U8 reset ----------
test('U8 Reset to default clears every choice, with Undo', async ({ app }) => {
  await app.evaluate(() => { S.settings.pers = { theme: 'light', accent: 'pink', sets: 'button', open: 'food', week: 'sun', last: 'fill' }; save('settings'); persApply(); settingsSheet('pers'); });
  await app.locator('#sp-det [data-a="pers-reset"]').click();
  expect(await app.evaluate(() => S.settings.pers)).toBeUndefined();
  expect(await app.evaluate(() => document.documentElement.classList.contains('light'))).toBe(false);
  await expect(app.locator('#toast')).toContainText('Personalisation reset');
  await app.locator('#toast .undo').click();
  expect(await app.evaluate(() => S.settings.pers.accent)).toBe('pink');
  expect(await app.evaluate(() => document.documentElement.dataset.acc)).toBe('pink');
});
