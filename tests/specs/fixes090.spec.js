// 0.90 fixes: B1 plate calculator typing, B2 the screen drifting sideways, B3 Undo Typing on shake.
const { test, expect } = require('./helpers');

test('B1 plate calculator: clear Target and type 80 gives 80; the box is never redrawn', async ({ app, errors }) => {
  await app.evaluate(() => { go('train'); platesSheet(); window.__box = document.querySelector('#pl-v'); });
  const v = app.locator('#pl-v'), out = app.locator('#pl-out');
  await expect(v).toHaveValue('60');
  await v.click();
  await app.waitForTimeout(100);
  await app.keyboard.press('Backspace'); // the whole number is selected on focus, so one press clears it
  await expect(v).toHaveValue('');
  await expect(out).toHaveText('Enter a weight.');
  await app.keyboard.type('80', { delay: 60 });
  await expect(v).toHaveValue('80');
  await expect(out).toContainText('Each side: 25 + 5 kg');
  // straight over the top of a selected number
  await app.locator('#pl-b').click();
  await app.waitForTimeout(100);
  await app.keyboard.type('15');
  await expect(app.locator('#pl-b')).toHaveValue('15');
  await app.locator('#pl-b').fill('');
  await expect(out).toHaveText('Enter what the bar weighs.');
  await app.locator('#pl-b').fill('0');
  await expect(out).toContainText('Each side: 25 + 15 kg');
  await app.locator('#pl-b').fill('100');
  await expect(out).toHaveText('Target is lighter than the bar.');
  await app.locator('#pl-b').fill('20');
  await v.fill('6080');
  await expect(out).toContainText('more than a bar holds');
  await v.fill('62.5');
  await expect(out).toContainText('Each side: 20 + 1.25 kg');
  expect(await app.evaluate(() => window.__box === document.querySelector('#pl-v'))).toBe(true);
  expect(errors).toEqual([]);
});

/* ---------- B2 ---------- */
// everything drawn past the sides of the screen that is not inside something that clips or scrolls sideways itself
const tooWide = page => page.evaluate(() => {
  const bad = [], W = document.documentElement.clientWidth;
  for (const e of document.querySelectorAll('#app *, #scrim.on *, #setpage.on *')) {
    if (e.classList.contains('hx') || e.closest('.vh, .ghost, svg')) continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue;
    if (r.right <= W + 1 && r.left >= -1) continue;
    let p = e.parentElement, ok = false;
    for (; p && p.id !== 'app' && p.id !== 'view'; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') { ok = true; break; } }
    if (!ok) bad.push(`${e.tagName}.${e.className.baseVal ?? e.className} ${Math.round(r.left)}–${Math.round(r.right)} of ${W}`);
  }
  for (const id of ['view', 'app', 'sheet']) { const e = document.getElementById(id); if (e && e.clientWidth && e.scrollWidth > e.clientWidth + 1 && id !== 'sheet') bad.push(`#${id} scrolls sideways: ${e.scrollWidth} in ${e.clientWidth}`); }
  return bad;
});
// a workout with everything that could be too wide: drop sets, long names, big numbers, RIR and the opened rest pill
const bigWorkout = (page, rir) => page.evaluate(rir => {
  go('train'); startWorkout(['bench', 'row', 'ohp']);
  S.settings.rir = rir; S.settings.pers = { sets: 'both' };
  const s = S.active.exercises[0].sets;
  s[0].t = 'd'; s[0].w = 102.5; s[0].r = 12; s[0].dr = [{ w: 82.5, r: 10 }, { w: 62.5, r: 12 }, { w: null, r: null }];
  s[1].t = 'd'; s[2].t = 'w';
  S.active.exercises[0].ss = 1;
  (S.active.cardio = S.active.cardio || []).push({ type: 'Stair climber', mins: 125, km: 12.5 });
  startRest('bench'); render(); document.querySelector('#rest').classList.add('open');
}, rir);

for (const w of [320, 375, 430]) {
  test(`B2 nothing is wider than the screen at ${w}`, async ({ app }) => {
    await app.setViewportSize({ width: w, height: 740 });
    for (const s of await app.evaluate(() => SCREENS)) {
      await app.evaluate(t => go(t), s);
      await app.waitForTimeout(250); // let the page slide finish
      expect(await tooWide(app), `${s} at ${w}`).toEqual([]);
    }
    for (const rir of [false, true]) {
      await bigWorkout(app, rir);
      await app.waitForTimeout(250);
      expect(await tooWide(app), `workout at ${w}, RIR ${rir}`).toEqual([]);
      // and inside each card, where the card itself would cut things off
      const cut = await app.evaluate(() => { const out = []; document.querySelectorAll('#view .card.ex').forEach(c => { const b = c.getBoundingClientRect(); c.querySelectorAll('.srow > *, .sets > *, .chip, .addrow > *').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && (r.right > b.right - 8 || r.left < b.left + 8)) out.push(e.className + ' ' + Math.round(r.left) + '–' + Math.round(r.right)); }); }); return out; });
      expect(cut, `cut off inside a card at ${w}, RIR ${rir}`).toEqual([]);
    }
    await app.evaluate(() => { stopRest(); S.active = null; go('train'); platesSheet(250); });
    await app.waitForTimeout(350);
    expect(await tooWide(app), `plates at ${w}`).toEqual([]);
  });
}

test('B2 focusing every box leaves the screen where it was, and a sideways push snaps back', async ({ app }) => {
  await app.setViewportSize({ width: 375, height: 400 }); // short, like with the keyboard open
  await bigWorkout(app, true);
  const at = () => app.evaluate(() => ['view', 'app'].map(id => document.getElementById(id).scrollLeft).concat(scrollX, document.body.scrollLeft));
  const n = await app.locator('#view input:not(.hx)').count();
  expect(n).toBeGreaterThan(15);
  for (let k = 0; k < n; k++) { await app.locator('#view input:not(.hx)').nth(k).focus(); expect(await at()).toEqual([0, 0, 0, 0]); }
  // force what iOS does: make the screen wide enough to be pushed, then push it
  for (const id of ['view', 'app']) {
    const pushed = await app.evaluate(id => { const x = document.createElement('div'); x.id = 'wide'; x.style.cssText = 'width:1200px;height:10px;flex:none'; const m = document.getElementById(id); m.appendChild(x); m.scrollLeft = 160; return m.scrollLeft; }, id);
    expect(pushed).toBeGreaterThan(0);
    await expect.poll(at).toEqual([0, 0, 0, 0]);
    await app.evaluate(() => document.getElementById('wide').remove());
  }
  expect(await app.locator('meta[name=viewport]').getAttribute('content')).toContain('maximum-scale=1');
});

test('B2 every box is at least 16px, so iOS never zooms in on one', async ({ app }) => {
  await bigWorkout(app, true);
  const small = () => app.evaluate(() => [...document.querySelectorAll('input:not(.hx),select,textarea')].filter(i => i.offsetWidth && parseFloat(getComputedStyle(i).fontSize) < 16).map(i => i.id || i.dataset.i));
  expect(await small()).toEqual([]);
  await app.evaluate(() => platesSheet()); expect(await small()).toEqual([]);
});

/* ---------- B3 ---------- */
test('B3 typing in a set box clears the shake undo without touching the box or the keyboard', async ({ app, errors }) => {
  await app.evaluate(() => { go('train'); startWorkout(['bench']); window.__frames = 0; new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(x => { if (x.tagName === 'IFRAME') window.__frames++; }))).observe(document.body, { childList: true }); });
  const box = app.locator('#w-0-0');
  await box.click();
  await app.evaluate(() => { window.__b = document.activeElement; window.__h = history.length; });
  await app.keyboard.type('82.5', { delay: 40 });
  await expect.poll(() => app.evaluate(() => window.__frames)).toBeGreaterThan(0); // half a second after the last key
  await app.waitForTimeout(700);
  const before = await app.evaluate(() => window.__frames); // a slow machine can pause long enough mid-typing to clear twice
  expect(await app.evaluate(() => document.activeElement === window.__b && window.__b.isConnected && window.__b.value)).toBe('82.5');
  await app.keyboard.type('1');
  await app.locator('#r-0-0').click(); // leaving the box clears it straight away
  await expect.poll(() => app.evaluate(() => window.__frames)).toBeGreaterThan(before);
  await expect.poll(() => app.evaluate(() => document.querySelectorAll('iframe').length)).toBe(0); // thrown away
  expect(await app.evaluate(() => S.active.exercises[0].sets[0].w)).toBe(82.51);
  expect(await app.evaluate(() => history.length === window.__h)).toBe(true); // no extra step for Back
  expect(errors).toEqual([]);
});

test('B3 a sync from another device never replaces the box you are typing in', async ({ app }) => {
  await app.evaluate(() => { go('train'); startWorkout(['bench']); });
  await app.locator('#w-0-0').click();
  await app.evaluate(() => { window.__b = document.activeElement; drawSoon(); });
  await app.waitForTimeout(200);
  expect(await app.evaluate(() => document.activeElement === window.__b)).toBe(true);
  await app.evaluate(() => window.__b.blur());
  await expect.poll(() => app.evaluate(() => window.__b.isConnected)).toBe(false); // drawn once the box closed
});

test('B3 the Shake to Undo tip is in Personalisation and the welcome guide', async ({ app }) => {
  await app.evaluate(() => settingsSheet('pers'));
  await expect(app.locator('#sp-det')).toContainText('Turn off Shake to Undo in iPhone Settings → Accessibility → Touch');
  await app.evaluate(() => { welcomeShow(); wlI = wlList.findIndex(p => p.id === 'train'); wlRender(); });
  await expect(app.locator('#welcome')).toContainText('Seeing "Undo Typing" when you move?');
});
