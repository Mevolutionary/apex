// Phase 5 (structure): V2 Settings page, V4 Home list, V5 gesture map, F2 empty screens, F3 Report a problem.
const fs = require('fs'), path = require('path');
const { test, expect, act } = require('./helpers');

test('V2 Settings is a full page with grouped rows, search, and back', async ({ app }) => {
  await app.evaluate(() => settingsSheet());
  const page = app.locator('#setpage');
  await expect(page).toBeVisible();
  const box = await page.boundingBox(), vp = app.viewportSize();
  expect(box.height).toBeGreaterThanOrEqual(vp.height - 1); // full page, not a sheet
  await expect(app.locator('#scrim.on')).toHaveCount(0);
  // search finds the control itself, and it works from the results
  await app.locator('#sp-q').fill('units');
  await expect(app.locator('#sp-body section:not(.sp-off)')).toHaveCount(1);
  await app.locator('#sp-body [data-a="set"][data-k="unit"][data-v="lb"]').click();
  expect(await app.evaluate(() => S.settings.unit)).toBe('lb');
  await app.locator('#sp-q').fill('notifications'); // a keyword with no control of its own links to the group
  await expect(app.locator('#sp-body section:not(.sp-off) [data-a="sp-go"][data-v="devices"]')).toHaveCount(1);
  await app.locator('#sp-q').fill('lock'); // only the matching controls, not the whole group
  expect(await app.locator('#sp-body section[data-g="privacy"] .sp-card > :not(.sp-off)').count()).toBeLessThanOrEqual(2);
  await app.locator('#sp-q').fill('zzqx');
  await expect(app.locator('#sp-body .sp-none')).toContainText('No settings match');
  await app.locator('#setpage [data-a="sp-clear"]').click();
  await expect(app.locator('#setpage [data-a="sp-go"]')).toHaveCount(7);
  // old links to tabs land on the new groups
  await app.evaluate(() => settingsSheet('security'));
  await expect(app.locator('#sp-det .sp-title')).toHaveText('Privacy');
  // a sheet opened from Settings sits on top of it
  await app.locator('#sp-det [data-a="pin-lock"]').click();
  await expect(app.locator('#scrim.on')).toBeVisible();
  await app.evaluate(() => closeSheet());
  // Back: group, then page
  await app.evaluate(() => spBack());
  await expect(app.locator('#sp-det')).toBeHidden();
  await app.locator('#setpage [data-a="sp-close"]').click();
  await expect(page).toBeHidden();
});

test('V2 a swipe in from the left edge goes back', async ({ app }) => {
  const touch = await app.evaluate(() => { try { new Touch({ identifier: 1, target: document.body, clientX: 0, clientY: 0 }); return true } catch (e) { return false } });
  test.skip(!touch, 'this WebKit build cannot make touch events');
  await app.evaluate(() => settingsSheet('general'));
  const swipe = () => app.evaluate(() => new Promise(res => {
    const el = document.getElementById('setpage'), y = 300, t = cx => new Touch({ identifier: 1, target: el, clientX: cx, clientY: y });
    const fire = (type, cx) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t(cx)], changedTouches: [t(cx)] }));
    fire('touchstart', 8); for (let k = 1; k <= 8; k++) fire('touchmove', 8 + k * 30); fire('touchend', 248); setTimeout(res, 400);
  }));
  await swipe();
  expect(await app.evaluate(() => SP.g)).toBe(null);
  await swipe();
  expect(await app.evaluate(() => SP.open)).toBe(false);
});

test('V4 Home is four items in order: workout, food left, weigh-in, rank; weekly stats are on Body', async ({ app }) => {
  const order = await app.evaluate(() => { go('home'); return [...document.querySelectorAll('#view section.card')].map(s => (s.querySelector('.hl-k') || {}).textContent) });
  expect(order).toEqual(['Training', 'Food today', 'Weigh-in', 'Overall rank']);
  expect(await app.locator('#view .btn.primary').count()).toBe(1);
  await expect(app.locator('#view')).not.toContainText('Recent records');
  // an active workout leads, with Continue as the one filled button
  await app.evaluate(() => { startWorkout(['bench']); go('home'); });
  await expect(app.locator('#view section.card').first()).toContainText('Workout in progress');
  await expect(app.locator('#view .btn.primary')).toHaveText('Continue workout');
  await app.evaluate(() => { S.active = null; save('active'); });
  // with targets set, food shows what is left; a weigh-in today shows the weight
  await app.evaluate(() => { S.weights.push({ d: ymd(Date.now()), kg: 80 }); S.settings.nut = { h: 180, age: 30, act: 1, goal: 'keep', rate: 0, pk: 1.8 }; go('home'); });
  await expect(app.locator('#view')).toContainText('Food left today');
  await expect(app.locator('#view')).toContainText('Weighed in today');
  await app.evaluate(() => go('body'));
  await expect(app.locator('#view')).toContainText('This week');
  await expect(app.locator('#view')).toContainText('Recent records');
  // Weigh in on Home goes to Body with the weight box ready
  await app.evaluate(() => { S.weights = []; go('home'); });
  await app.locator('#view [data-a="home-weigh"]').click();
  await expect.poll(() => app.evaluate(() => tab)).toBe('body');
  await expect.poll(() => app.evaluate(() => document.activeElement && document.activeElement.id)).toBe('bw-val');
});

test('V5 the gesture map is in the design rules and page swipes skip every sideways scroller', () => {
  const root = path.join(__dirname, '..', '..'), rules = fs.readFileSync(path.join(root, 'design-rules', 'design-rules.md'), 'utf8'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  expect(rules).toContain('## Gesture map (V5)');
  for (const g of ['Page swipe', 'Sheet drag', 'Row swipe', 'Reorder drag', 'Launcher swipe-up', 'Android edge Back', 'Settings back']) expect(rules).toContain(g);
  const skip = html.match(/sw=e\.target\.closest\('([^']+)'\)/)[1];
  for (const c of ['.phstrip', '.hscroll', '.stchips', '.seg', '.srow', '.exgrab']) expect(skip).toContain(c);
  // sheet and launcher drags give up on a sideways move
  expect((html.match(/>Math\.abs\(dy\)\)\{(sd|ld)=null;return\}/g) || []).length).toBe(2);
});

test('F2 every empty screen says what goes there and offers one button to start', async ({ app }) => {
  const screens = await app.evaluate(() => Object.keys(ITEMS).filter(k => ITEMS[k].kind === 'screen'));
  for (const id of screens) {
    if (id === 'studies') continue; // loads from the internet; its own loading and offline states apply
    const r = await app.evaluate(id => { go(id); const v = document.querySelector('#view'); return { buttons: v.querySelectorAll('.btn.primary').length, starts: v.querySelectorAll('[data-a="start"],[data-a="home-weigh"],[data-a="fd-add"],[data-a="coach-start"],[data-a="settings-account"],[data-a="add-weight"]').length } }, id);
    expect(r.starts, id + ' has a way to start').toBeGreaterThan(0);
    expect(r.buttons, id + ' has at most one filled button').toBeLessThanOrEqual(1);
  }
});

test('F3 Report a problem sends only the note, screen, version and device; it waits on the phone when signed out', async ({ app }) => {
  await app.evaluate(() => { go('train'); settingsSheet(); });
  await app.locator('#setpage [data-a="report"]').first().click();
  await expect(app.locator('#sheet')).toHaveAttribute('data-kind', 'report');
  await expect(app.locator('#sheet')).toContainText('Train');
  await app.locator('#sheet [data-a="rp-send"]').click(); // empty note is refused
  await expect(app.locator('#sheet')).toHaveAttribute('data-kind', 'report');
  await app.locator('#rp-note').fill('Rest timer froze');
  await app.locator('#sheet [data-a="rp-send"]').click();
  const q = await app.evaluate(() => JSON.parse(localStorage.getItem('apex.reports')));
  expect(q).toHaveLength(1);
  expect(Object.keys(q[0]).sort()).toEqual(['at', 'device', 'note', 'screen', 'v']);
  expect(q[0]).toMatchObject({ screen: 'train', note: 'Rest timer froze', v: await app.evaluate(() => VERSION) });
  // signed in: the waiting report goes to reports/<id> and leaves the phone
  const sent = await app.evaluate(async () => { const got = []; fb = { db: {}, F: { collection: (db, n) => n, addDoc: async (c, d) => { got.push([c, d]) } } }; fbUser = { uid: 'u1' }; cloudReady = true;
    await rpFlush(); fb = null; fbUser = null; cloudReady = false; return got });
  expect(sent.map(s => s[0])).toEqual(['reports']);
  expect(await app.evaluate(() => localStorage.getItem('apex.reports'))).toBe(null);
  const rules = fs.readFileSync(path.join(__dirname, '..', '..', 'README.md'), 'utf8');
  expect(rules).toContain("match /reports/{id}");
  expect(rules).toContain("allow read, delete: if owner();");
});

test('V1 five places: the default dock is Home, Train, Food, Body, Ranks and each group has its switch', async ({ app }) => {
  expect(await app.evaluate(() => dock())).toEqual(['home', 'train', 'food', 'body', 'ranks']);
  await expect(app.locator('#nav .di').nth(2)).toContainText('Food');
  for (const [child, parent, tabs] of [['history', 'train', ['train', 'history', 'studies']], ['studies', 'train', ['train', 'history', 'studies']], ['progress', 'body', ['body', 'progress']], ['board', 'ranks', ['ranks', 'board']]]) {
    await app.evaluate(c => go(c), child);
    expect(await app.locator('#view .subnav button').evaluateAll(b => b.map(x => x.dataset.v))).toEqual(tabs);
    await expect(app.locator(`#view .subnav [data-v="${child}"]`)).toHaveAttribute('aria-selected', 'true');
    await expect(app.locator(`#nav .di[data-v="${parent}"]`)).toHaveAttribute('aria-current', 'page'); // the group stays lit
  }
  await app.locator('#view .subnav [data-v="ranks"]').click();
  await expect.poll(() => app.evaluate(() => tab)).toBe('ranks');
  // Coach and Ask are rows on Home
  await app.evaluate(() => go('home'));
  await expect(app.locator('#view .hl-more [data-v="coach"]')).toBeVisible();
  await expect(app.locator('#view .hl-more [data-v="ask"]')).toBeVisible();
  // no switch on Train during a workout
  await app.evaluate(() => { startWorkout(['bench']); go('train'); });
  await expect(app.locator('#view .subnav')).toHaveCount(0);
});

test('V1 a customised dock is kept, and a docked child screen lights itself', async ({ app }) => {
  await app.evaluate(() => { S.settings.dock = ['home', 'train', 'history', 'ranks', 'body']; renderNav(); go('history'); });
  expect(await app.evaluate(() => dock())).toEqual(['home', 'train', 'history', 'ranks', 'body']);
  await expect(app.locator('#nav .di[data-v="history"]')).toHaveAttribute('aria-current', 'page');
  await app.evaluate(() => go('progress')); // Body is docked, so Progress lights Body
  await expect(app.locator('#nav .di[data-v="body"]')).toHaveAttribute('aria-current', 'page');
});

test('Settings opens with a back button on the left that names the screen it returns to', async ({ app }) => {
  await app.evaluate(() => { go('body'); settingsSheet(); });
  const back = app.locator('#sp-root .sp-bar [data-a="sp-close"]');
  await expect(back).toHaveText('Body');
  await expect(back).toHaveAttribute('aria-label', 'Back to Body');
  const b = await back.boundingBox(), vw = app.viewportSize().width;
  expect(b.x + b.width / 2).toBeLessThan(vw / 2); // on the left, where the swipe back starts
  await back.click();
  await expect(app.locator('#setpage')).toBeHidden();
  expect(await app.evaluate(() => tab)).toBe('body');
});

test('no block on any screen is squashed by the scrolling column (Home keeps Coach and Ask)', async ({ app }) => {
  await app.setViewportSize({ width: 375, height: 667 });
  const r = await app.evaluate(() => {
    S.workouts.push({ id: 'w1', name: 'Push', start: Date.now() - 864e5, end: Date.now() - 864e5 + 3e6, exercises: [{ exId: 'bench', sets: [{ w: 60, r: 8 }] }] });
    S.weights.push({ d: ymd(Date.now() - 864e5), kg: 80 });
    return Object.keys(ITEMS).filter(k => ITEMS[k].kind === 'screen').map(t => { go(t); const v = document.getElementById('view');
      return [t, [...v.children].filter(e => getComputedStyle(e).display !== 'none' && getComputedStyle(e).flexShrink !== '0').length,
        t === 'home' ? Math.round(document.querySelector('#view .hl-more').getBoundingClientRect().height) : null] });
  });
  for (const [t, shrinkable] of r) expect(shrinkable, t).toBe(0);
  expect(r.find(x => x[0] === 'home')[2]).toBeGreaterThan(90); // two rows of at least 44 px
});
