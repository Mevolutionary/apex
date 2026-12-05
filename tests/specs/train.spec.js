// Phase 3 (workout) rules: W6 Train opening, W1 exercise card and ⋯ sheet, W3 next-set suggestions,
// W2 swipe to delete and the set type menu, W5 finish.
const fs = require('fs'), path = require('path');
const { test, expect } = require('./helpers');

// one past session: bench (compound, 6-10) 60 × 10, 10, 9 and curl (isolation, 10-15) 12 × 15, 15
const seed = () => {
  S.workouts.push({ id: 'w1', name: 'Push', start: Date.now() - 3 * 864e5, end: Date.now() - 3 * 864e5 + 3e6,
    exercises: [{ exId: 'bench', sets: [{ w: 60, r: 10 }, { w: 60, r: 10 }, { w: 60, r: 9 }] }, { exId: 'curl', sets: [{ w: 12, r: 15 }, { w: 12, r: 15 }] }] });
};

test('W6 Train opens with Repeat last (the one filled button), routines, then Empty', async ({ app }) => {
  const none = await app.evaluate(() => { go('train'); return [...document.querySelectorAll('#view .btn.primary')].map(b => b.dataset.a) });
  expect(none).toEqual(['start']);
  const order = await app.evaluate(seed => {
    eval(seed)(); go('train');
    return { primary: [...document.querySelectorAll('#view .btn.primary')].map(b => b.dataset.a),
      order: [...document.querySelectorAll('#view > *')].map(e => e.dataset.a || (e.querySelector('h2') || {}).textContent).filter(Boolean).slice(0, 3) };
  }, `(${seed})`);
  expect(order.primary).toEqual(['repeat']);
  expect(order.order).toEqual(['repeat', 'Routines', 'start']);
});

test('W1 the card is name, ⋯, sets and Add set; the rest is in the ⋯ sheet', async ({ app }) => {
  await app.evaluate(() => { go('train'); startWorkout(['bench', 'row']); });
  expect(await app.locator('#view .exmeta, #view input.exnote, #view [data-a="rm-ex"], #view [data-a="rm-set"]').count()).toBe(0);
  await expect(app.locator('#view .exnotes')).toHaveCount(0);
  await app.locator('[data-a="ex-more"][data-x="0"]').click();
  await expect(app.locator('#sheet')).toHaveAttribute('data-kind', 'exmore');
  for (const a of ['exm-rest', 'ex-swap', 'ex-warm', 'ex-ss', 'exm-rm']) await expect(app.locator(`#sheet [data-a="${a}"]`).first()).toBeVisible();
  await app.locator('#sheet [data-a="exm-rest"][data-v="90"]').click();
  expect(await app.evaluate(() => S.settings.exRest.bench)).toBe(90);
  await app.locator('#sheet [data-a="ex-ss"]').click();
  expect(await app.evaluate(() => S.active.exercises[0].ss)).toBe(1);
  await expect(app.locator('#sheet [data-a="ex-ss"]')).toHaveAttribute('aria-pressed', 'true');
  await app.locator('#sheet input.exnote').fill('Seat 4');
  await app.locator('#sheet input.exnote').blur();
  await expect(app.locator('#view .exnotes')).toHaveText('Seat 4');
  await app.locator('#sheet [data-a="exm-rm"]').click();
  expect(await app.evaluate(() => S.active.exercises.map(e => e.exId))).toEqual(['row']);
});

test('W3 suggestions are placeholders only, and ticking an empty set takes them', async ({ app }) => {
  const r = await app.evaluate(seed => {
    eval(seed)(); go('train'); startWorkout(['bench', 'curl']);
    const v = id => { const i = document.getElementById(id); return i.value + '|' + i.placeholder };
    return { sets: S.active.exercises.map(e => e.sets.map(s => [s.w, s.r])), bench: ['w-0-0', 'r-0-0', 'r-0-2'].map(v), curl: ['w-1-0', 'r-1-0'].map(v) };
  }, `(${seed})`);
  expect(r.sets).toEqual([[[null, null], [null, null], [null, null]], [[null, null], [null, null]]]); // nothing pre-filled
  expect(r.bench).toEqual(['|60', '|10', '|10']); // below the top of 6-10 on one set: same weight, one more rep
  expect(r.curl).toEqual(['|13', '|10']); // every set at the top of 10-15: up a step, back to 10 reps
  await app.locator('[data-a="check"][data-x="1"][data-s="0"]').click();
  expect(await app.evaluate(() => S.active.exercises[1].sets[0])).toMatchObject({ w: 13, r: 10, done: true });
  await app.locator('[data-a="add-set"][data-x="1"]').click();
  expect(await app.evaluate(() => S.active.exercises[1].sets[2])).toMatchObject({ w: null, r: null });
  expect(await app.evaluate(() => document.getElementById('r-1-2').placeholder)).toBe('10');
});

test('W2 tap a set number for its type; delete has Undo; no Remove last', async ({ app }) => {
  await app.evaluate(() => { go('train'); startWorkout(['bench']); });
  await app.locator('[data-a="set-type"][data-x="0"][data-s="0"]').click();
  await expect(app.locator('#sheet')).toHaveAttribute('data-kind', 'settype');
  await app.locator('#sheet [data-a="set-t"][data-v="w"]').click();
  expect(await app.evaluate(() => S.active.exercises[0].sets[0].t)).toBe('w');
  await app.locator('[data-a="set-type"][data-x="0"][data-s="1"]').click();
  await app.locator('#sheet [data-a="set-del"]').click();
  expect(await app.evaluate(() => S.active.exercises[0].sets.length)).toBe(2);
  await app.locator('#toast .undo').click();
  expect(await app.evaluate(() => S.active.exercises[0].sets.length)).toBe(3);
});

test('W2 swiping a set left past 40% deletes it; a short swipe springs back', async ({ app }) => {
  await app.evaluate(() => { go('train'); startWorkout(['bench']); });
  const swipe = (j, dx) => app.evaluate(([j, dx]) => new Promise(res => {
    const row = document.querySelector(`#view .srow[data-s="${j}"]`), b = row.getBoundingClientRect(), x = b.right - 30, y = b.top + b.height / 2;
    const t = (cx) => new Touch({ identifier: 1, target: row, clientX: cx, clientY: y });
    const fire = (type, cx) => row.querySelector('.prev').dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t(cx)], changedTouches: [t(cx)] }));
    fire('touchstart', x); for (let k = 1; k <= 6; k++) fire('touchmove', x + dx * k / 6); fire('touchend', x + dx);
    setTimeout(res, 350);
  }), [j, dx]);
  const touch = await app.evaluate(() => { try { new Touch({ identifier: 1, target: document.body, clientX: 0, clientY: 0 }); return true } catch (e) { return false } });
  test.skip(!touch, 'this WebKit build cannot make touch events');
  await swipe(1, -60);
  expect(await app.evaluate(() => S.active.exercises[0].sets.length)).toBe(3);
  expect(await app.evaluate(() => document.querySelector('#view .srow[data-s="1"]').style.transform)).toBe('');
  await swipe(1, -260);
  expect(await app.evaluate(() => S.active.exercises[0].sets.length)).toBe(2);
  await expect(app.locator('#toast')).toContainText('Set deleted');
});

test('W2 set rows own sideways swipes (no tab change) and keep Android edge Back', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8'), js = fs.readFileSync(path.join(__dirname, '..', '..', 'train.js'), 'utf8');
  expect(html).toMatch(/closest\('[^']*\.srow[^']*'\)/);
  expect(js).toContain('andEdge(t.clientX)');
});

test('W5 finish asks only when sets are unticked, then shows one short summary', async ({ app }) => {
  await app.evaluate(() => { go('train'); startWorkout(['bench']); const s = S.active.exercises[0].sets; s.length = 1; s[0].w = 60; s[0].r = 8; s[0].done = true; render(); });
  await app.locator('[data-a="finish"]').click();
  await expect(app.locator('#sheet')).toHaveAttribute('data-kind', 'summary');
  const text = await app.locator('#sheet').innerText();
  expect(text).toContain('Workout complete');
  expect(text).toContain('Share to your story');
  expect(text).not.toContain('Muscles worked');
  await app.evaluate(() => closeSheet());

  await app.evaluate(() => { go('train'); startWorkout(['bench']); S.active.exercises[0].sets = [{ w: 60, r: 8, done: true }, { w: null, r: 6, done: false }, { w: null, r: null, done: false }]; render(); });
  await app.locator('[data-a="finish"]').click();
  await expect(app.locator('#sheet')).toHaveAttribute('data-kind', 'finishask');
  await expect(app.locator('#sheet h2')).toHaveText('2 sets not ticked');
  await app.locator('#sheet [data-a="close"]').click();
  expect(await app.evaluate(() => !!S.active)).toBe(true);
  await app.locator('[data-a="finish"]').click();
  await app.locator('#sheet [data-a="finish-drop"]').click();
  await expect(app.locator('#sheet')).toHaveAttribute('data-kind', 'summary');
  expect(await app.evaluate(() => S.workouts.at(-1).exercises[0].sets)).toEqual([{ w: 60, r: 8 }]);
});

test('W4 the rest timer is a small pill: time and Skip, tap the time for −15 / +15', async ({ app }) => {
  await app.evaluate(() => { go('train'); startWorkout(['bench']); startRest('bench'); });
  const pill = app.locator('#rest');
  await expect(pill).toBeVisible();
  const box = await pill.boundingBox(), vw = await app.evaluate(() => innerWidth);
  expect(box.width).toBeLessThan(vw * 0.6); // small, not full width
  expect(box.x + box.width).toBeGreaterThan(vw - 40); // at the right
  await expect(app.locator('#rest [data-a="rest-adj"]').first()).toBeHidden();
  await app.locator('#restt').click();
  await expect(app.locator('#restt')).toHaveAttribute('aria-expanded', 'true');
  await expect(app.locator('#rest [data-a="rest-adj"][data-v="15"]')).toBeVisible();
  const before = await app.evaluate(() => rest.end);
  await app.locator('#rest [data-a="rest-adj"][data-v="15"]').click();
  expect(await app.evaluate(() => rest.end) - before).toBe(15000);
  await app.locator('#rest [data-a="rest-skip"]').click();
  await expect(pill).toBeHidden();
  await app.evaluate(() => startRest('bench')); // the next rest starts small again
  await expect(app.locator('#rest [data-a="rest-adj"]').first()).toBeHidden();
});
