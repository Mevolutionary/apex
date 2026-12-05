// Phase 6 (progress): P1 one chart style, P2 rank-up routes and ring, P4 one-tap weigh-in, S6 locked photo backups,
// text size that follows the iPhone, and VoiceOver names on every control.
const { test, expect } = require('./helpers');

const weighIns = () => { const d = n => ymd(Date.now() - n * 864e5); S.weights = [[20, 82], [14, 81.6], [10, 81.9], [7, 81.2], [3, 80.8], [1, 80.6]].map(([n, kg]) => ({ d: d(n), kg })); save('weights'); };

test('P1 the weight chart: thin line, band, unit on the axis, direct label, summary for VoiceOver', async ({ app }) => {
  await app.evaluate(`(${weighIns})(); go('body')`);
  const ch = app.locator('#view .chw[data-ch="weight"]');
  await expect(ch).toBeVisible();
  await expect(ch.locator('.chy.top')).toContainText('kg'); // the unit once, on the axis
  await expect(ch.locator('.chl')).toContainText('Trend'); // the line is labelled on the chart, no legend
  expect(await ch.locator('svg path').count()).toBe(2); // band and line
  expect(await ch.locator('svg path').last().getAttribute('stroke-width')).toBe('2');
  await expect(ch).toHaveAttribute('aria-label', /^Trend weight: [\d.]+ kg on .+, from [\d.]+ kg on .+\. 6 points\.$/);
  await expect(app.locator('#view .chcap')).toContainText('shading');
});

test('P1 drag across a chart to scrub: the readout follows the nearest point, and goes away on release', async ({ app }) => {
  await app.evaluate(`(${weighIns})(); go('body')`);
  const ch = app.locator('#view .chw[data-ch="weight"]');
  await ch.scrollIntoViewIfNeeded();
  const b = await app.locator('#view .chw[data-ch="weight"] .chp').boundingBox();
  await app.mouse.move(b.x + 2, b.y + b.height / 2);
  await app.mouse.down();
  await expect(ch).toHaveClass(/scrub/);
  await expect(ch.locator('.chr')).toContainText('82 kg'); // the first weigh-in
  await app.mouse.move(b.x + b.width - 2, b.y + b.height / 2, { steps: 6 });
  await expect(ch.locator('.chr')).toContainText('scale 80.6'); // the last one
  await app.mouse.up();
  await expect(ch).not.toHaveClass(/scrub/);
  // arrow keys scrub too
  await ch.focus();
  await app.keyboard.press('ArrowLeft');
  await expect(ch.locator('.chr')).toContainText('scale 80.8');
});

test('P1 the exercise sheet uses the same chart, with best and latest labelled', async ({ app }) => {
  await app.evaluate(() => {
    const day = 864e5; S.weights = [{ d: ymd(Date.now() - 30 * day), kg: 80 }];
    S.workouts = [[28, 60, 8], [21, 65, 8], [14, 70, 5], [7, 62.5, 8]].map(([n, w, r], i) => ({ id: 'w' + i, name: 'Push', start: Date.now() - n * day, end: Date.now() - n * day + 3e6, exercises: [{ exId: 'bench', sets: [{ w, r }] }] }));
    exSheet('bench');
  });
  const ch = app.locator('#sheet .chw[data-ch="e1rm"]');
  await expect(ch).toBeVisible();
  await expect(ch.locator('.chl')).toHaveCount(2);
  await expect(ch.locator('.chl').first()).toContainText('Best');
  await expect(ch.locator('.chd.ring')).toHaveCount(1);
});

test('P2 each lift leads with what it takes to rank up, and lifting it really ranks you up', async ({ app }) => {
  const r = await app.evaluate(() => {
    S.weights = [{ d: ymd(Date.now() - 864e5), kg: 80 }];
    S.workouts = [{ id: 'w1', name: 'Push', start: Date.now() - 864e5, end: Date.now() - 864e5 + 3e6, exercises: [{ exId: 'bench', sets: [{ w: 70, r: 6 }] }, { exId: 'pullup', sets: [{ w: 0, r: 8 }] }] }];
    const out = {};
    for (const id of ['bench', 'pullup']) {
      const u = rankUp(id), before = rankFor(id).tier, ex = exById(id), bw = ex.bw ? bwNow() : 0;
      const tierWith = set => { const w = { id: 'x', name: 'x', start: Date.now(), end: Date.now(), exercises: [{ exId: id, sets: [set] }] }; S.workouts.push(w); const t = rankFor(id).tier; S.workouts.pop(); return t; };
      out[id] = { u, before, viaWeight: u.wAdd != null ? tierWith({ w: u.wAdd, r: u.wR }) : null, viaReps: u.rR ? tierWith({ w: u.rW, r: u.rR }) : null,
        lessWeight: u.wAdd != null ? tierWith({ w: u.wAdd - (unit() === 'lb' ? 5 / LB : 2.5), r: u.wR }) : null };
    }
    go('ranks');
    return out;
  });
  for (const id of ['bench', 'pullup']) {
    const x = r[id];
    if (x.viaWeight != null) { expect(x.viaWeight, id + ' weight route').toBe(x.before + 1); expect(x.lessWeight, id + ' one plate less').toBe(x.before) }
    if (x.viaReps != null) expect(x.viaReps, id + ' reps route').toBe(x.before + 1);
  }
  expect(r.bench.u.wR).toBe(6); // the reps of the best set
  expect(r.bench.u.wAdd % 2.5).toBe(0); // a weight you can load
  const card = app.locator('#view section[data-v="bench"]');
  await expect(card.locator('.rk-k')).toContainText('To reach');
  await expect(card.locator('.rk-v')).toHaveText(`${r.bench.u.wAdd} kg × 6`);
  if (r.bench.u.rR) await expect(card.locator('.rk-s')).toHaveText(`or ${r.bench.u.rR} reps at 70 kg`);
  await expect(card.locator('.rkring[role="img"]')).toHaveAttribute('aria-label', /% of the way to /);
  await expect(app.locator('#view section[data-v="pullup"] .rk-v')).toContainText(/^\+[\d.]+ kg × 8$|reps at bodyweight/);
});

test('P4 Weigh in on Home: the pad opens with the last weight, one tap saves it, typing replaces it, Undo restores', async ({ app }) => {
  await app.evaluate(() => { S.weights = [{ d: ymd(Date.now() - 864e5), kg: 80.4 }]; save('weights'); go('home'); });
  await app.locator('#view [data-a="home-weigh"]').click();
  await expect(app.locator('#sheet')).toHaveAttribute('data-kind', 'weigh');
  await expect(app.locator('#wp-v')).toHaveText('80.4');
  await expect(app.locator('#sheet .wp-note')).toContainText('Yesterday');
  await expect(app.locator('#wp-save')).toHaveText('Save 80.4 kg');
  // the first key replaces the filled-in number; a second decimal point and a second decimal place are ignored
  for (const k of ['7', '9', '.', '8', '.', '5']) await app.locator(`#sheet [data-a="wp-k"][data-v="${k}"]`).click();
  await expect(app.locator('#wp-v')).toHaveText('79.8');
  await app.locator('#sheet [data-a="wp-k"][data-v="del"]').click();
  await expect(app.locator('#wp-v')).toHaveText('79.');
  await app.locator('#sheet [data-a="wp-k"][data-v="6"]').click();
  await app.locator('#wp-save').click();
  expect(await app.evaluate(() => S.weights.find(w => w.d === ymd(Date.now())).kg)).toBe(79.6);
  await expect(app.locator('#toast')).toContainText('Weigh-in saved: 79.6 kg');
  await app.locator('#toast .undo').click();
  expect(await app.evaluate(() => S.weights.map(w => w.kg))).toEqual([80.4]);
  // one tap: open and save the same weight
  await app.evaluate(() => go('home'));
  await app.locator('#view [data-a="home-weigh"]').click();
  await app.locator('#wp-save').click();
  expect(await app.evaluate(() => S.weights.length)).toBe(2);
  // nonsense is refused
  await app.evaluate(() => { S.weights = []; weighSheet(); });
  await app.locator('#sheet [data-a="wp-k"][data-v="5"]').click();
  await app.locator('#wp-save').click();
  await expect(app.locator('#toast')).toContainText('between 20 and 400 kg');
  expect(await app.evaluate(() => S.weights.length)).toBe(0);
});

test('S6 a backup with photos is locked with a password and restores with it', async ({ app }) => {
  const r = await app.evaluate(async () => {
    const plain = JSON.stringify({ app: 'apex', version: 1, settings: S.settings, workouts: [], weights: [{ d: '2026-11-01', kg: 77 }], photos: [{ d: '2026-11-01', img: 'data:image/jpeg;base64,AAAA' }] });
    const locked = await bkSeal(plain, 'correct horse');
    const o = JSON.parse(locked);
    let wrong = 'opened'; try { await bkOpen(o, 'wrong horse') } catch (e) { wrong = 'refused' }
    return { hasPlain: locked.includes('77') || locked.includes('data:image'), enc: o.enc, iter: o.iter, back: await bkOpen(o, 'correct horse') === plain, wrong, locked };
  });
  expect(r.hasPlain).toBe(false); // nothing readable in the file
  expect(r.enc).toBe(1);
  expect(r.iter).toBeGreaterThanOrEqual(310000);
  expect(r.back).toBe(true);
  expect(r.wrong).toBe('refused');
  // restoring a locked file asks for the password, then shows the usual Replace everything? check
  await app.evaluate(t => restore(t), r.locked);
  await expect(app.locator('#sheet')).toHaveAttribute('data-kind', 'bkopen');
  await app.locator('#bk-p').fill('wrong horse');
  await app.locator('#sheet [data-a="bk-open"]').click();
  await expect(app.locator('#toast')).toContainText('Wrong password', { timeout: 15000 }); // 310,000 hashing rounds are slow under load
  await app.locator('#bk-p').fill('correct horse');
  await app.locator('#sheet [data-a="bk-open"]').click();
  await expect(app.locator('#sheet h2')).toHaveText('Replace everything?', { timeout: 15000 });
  // a backup without photos stays plain, and old plain files restore as before
  await app.evaluate(() => closeSheet());
  await app.evaluate(() => restore(JSON.stringify({ app: 'apex', version: 1, workouts: [], weights: [] })));
  await expect(app.locator('#sheet h2')).toHaveText('Replace everything?');
});

test('S6 making a photo backup asks for a password twice, at least 8 characters', async ({ app }) => {
  await app.evaluate(() => { S.weights = [{ d: ymd(Date.now()), kg: 80, p: 1 }]; backupWithPhotos(); });
  await expect(app.locator('#sheet')).toHaveAttribute('data-kind', 'bkpass');
  await app.locator('#bk-a').fill('short'); await app.locator('#bk-b').fill('short');
  await app.locator('#sheet [data-a="bk-make"]').click();
  await expect(app.locator('#toast')).toContainText('at least 8');
  await app.locator('#bk-a').fill('long enough 1'); await app.locator('#bk-b').fill('long enough 2');
  await app.locator('#sheet [data-a="bk-make"]').click();
  await expect(app.locator('#toast')).toContainText('do not match');
});

test('S6 text size: Auto is the default and follows the iPhone; the fixed sizes still work', async ({ app }) => {
  const r = await app.evaluate(() => { const was = uiGet().text; uiSet('text', '125'); const big = getComputedStyle(document.documentElement).getPropertyValue('--tsa').trim(); uiSet('text', 'auto'); const auto = getComputedStyle(document.documentElement).getPropertyValue('--tsa').trim(); return { was, big, auto, a: tsAuto() } });
  expect(r.was).toBe('auto');
  expect(r.big).toBe('125%');
  expect(r.auto).toBe(r.a + '%');
  expect(r.a).toBeGreaterThanOrEqual(100); expect(r.a).toBeLessThanOrEqual(140);
  await app.evaluate(() => settingsSheet('general'));
  await expect(app.locator('#sp-det [data-a="ui"][data-k="text"][data-v="auto"]')).toHaveClass(/on/);
  await expect(app.locator('#sp-det')).toContainText("follows your iPhone's Text Size");
});

test('S6 every control on every screen, Settings group, main sheet and the launcher has a name VoiceOver can read', async ({ app }) => {
  const bad = await app.evaluate(() => {
    const name = el => {
      if (el.getAttribute('aria-label')) return el.getAttribute('aria-label').trim();
      const lb = el.getAttribute('aria-labelledby'); if (lb) return lb.split(' ').map(i => (document.getElementById(i) || {}).textContent || '').join(' ').trim();
      if (el.labels && el.labels.length) return [...el.labels].map(l => l.textContent).join(' ').trim();
      if (el.closest('label')) return el.closest('label').textContent.trim();
      const c = el.cloneNode(true); c.querySelectorAll('[aria-hidden="true"]').forEach(x => x.remove());
      return (c.textContent || '').trim() || el.getAttribute('title') || (/^(INPUT|TEXTAREA)$/.test(el.tagName) ? el.getAttribute('placeholder') : '') || '';
    };
    const audit = (root, where) => [...root.querySelectorAll('button,a[href],input:not([type=hidden]):not([hidden]),select,textarea,[role=button],[role=tab],[role=switch],[role=slider]')]
      .filter(el => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && !el.closest('[aria-hidden="true"]') && el.type !== 'file' })
      .filter(el => !name(el)).map(el => where + ': ' + el.outerHTML.slice(0, 120));
    let out = [];
    S.workouts.push({ id: 'w1', name: 'Push', start: Date.now() - 864e5, end: Date.now() - 864e5 + 3e6, exercises: [{ exId: 'bench', sets: [{ w: 60, r: 8 }] }] });
    S.weights.push({ d: ymd(Date.now() - 864e5), kg: 80 }, { d: ymd(Date.now() - 3 * 864e5), kg: 81 });
    for (const t of Object.keys(ITEMS).filter(k => ITEMS[k].kind === 'screen')) { go(t); out = out.concat(audit(document.getElementById('view'), t)) }
    out = out.concat(audit(document.getElementById('nav'), 'dock'));
    go('train'); startWorkout(['bench']); out = out.concat(audit(document.getElementById('view'), 'workout'));
    settingsSheet(); out = out.concat(audit(document.getElementById('setpage'), 'settings'));
    for (const g of Object.keys(SP_LABEL)) { spGo(g); out = out.concat(audit(document.getElementById('sp-det'), 'settings ' + g)) }
    spClose(true);
    for (const [n, f] of [['exercise', () => exSheet('bench')], ['weigh-in', () => weighSheet()], ['add food', () => { go('food'); addSheet() }], ['report', () => reportSheet()], ['measurements', () => measSheet()], ['routine', () => routineSheet()], ['exercise picker', () => pickSheet()]]) { f(); out = out.concat(audit(document.getElementById('sheet'), n)); closeSheet() }
    launcherOpen(); out = out.concat(audit(document.getElementById('launch'), 'launcher')); launcherClose();
    return [...new Set(out)];
  });
  expect(bad).toEqual([]);
});
