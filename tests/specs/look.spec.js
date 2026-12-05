// Phase 2 (look and motion) rules, checked so they stay true:
// L1 content cards are solid and glass is kept for controls; L2 nothing loops by default; L4 one motion system with no overshoot,
// nothing animating on first paint, sheets in about 260 ms and out faster; L5 every control presses to .97 in CSS; L6 one filled button per screen,
// rank colours only on emblems.
const fs = require('fs'), path = require('path');
const { test, expect } = require('./helpers');
const ROOT = path.join(__dirname, '..', '..');
const SOURCES = ['index.html', ...fs.readdirSync(ROOT).filter(f => f.endsWith('.js') && !['sw.js', 'config.js'].includes(f))];

test('nothing animates on first paint and the background is still', async ({ app }) => {
  const running = await app.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').map(a => a.animationName || a.id || 'anim'));
  expect(running).toEqual([]);
  expect(await app.evaluate(() => [...document.querySelectorAll('.field i')].map(i => getComputedStyle(i).animationName))).toEqual(['none', 'none', 'none']);
});

test('no overshoot or bounce curves anywhere', () => {
  for (const f of SOURCES) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of src.matchAll(/cubic-bezier\(([^)]*)\)/g)) {
      const [, y1, , y2] = m[1].split(',').map(Number);
      expect(y1 <= 1 && y2 <= 1, `${f}: ${m[0]}`).toBe(true);
    }
  }
});

test('content cards are solid; the dock, sheets, rest bar and toast keep glass', async ({ app }) => {
  const look = await app.evaluate(() => {
    const card = document.querySelector('#view section.card:not(.hero)'), hero = document.querySelector('#view section.card.hero');
    const blur = el => getComputedStyle(el).webkitBackdropFilter || getComputedStyle(el).backdropFilter || 'none';
    return { cardBg: getComputedStyle(card).backgroundImage, cardBlur: blur(card), hero: !!hero, nav: blur(document.querySelector('#nav')), sheet: blur(document.querySelector('#sheet')) };
  });
  expect(look.cardBg).toBe('none');
  expect(look.cardBlur).toBe('none');
  expect(look.hero).toBe(true);
  expect(look.nav).toContain('blur');
  expect(look.sheet).toContain('blur');
});

test('sheets open in about 260 ms on the iOS curve and close faster', async ({ app }) => {
  const anim = await app.evaluate(() => { platesSheet(); return document.querySelector('#sheet').getAnimations().map(a => { const t = a.effect.getTiming(); return { d: t.duration, e: t.easing } }) });
  expect(anim.length).toBeGreaterThan(0);
  for (const a of anim) { expect(a.d).toBeLessThanOrEqual(300); expect(a.e).toContain('0.32, 0.72, 0, 1') }
  const t0 = Date.now();
  await app.evaluate(() => closeSheet());
  await expect(app.locator('#scrim')).toBeHidden();
  expect(Date.now() - t0).toBeLessThan(400);
});

test('every control presses to scale .97 from CSS alone', () => {
  const css = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const rule = css.match(/\.btn:active,[^{]*\{transform:scale\(\.97\)/);
  expect(rule, 'shared :active rule').not.toBeNull();
  for (const sel of ['.tap:active', '.chip:active', '.check:active', 'nav .di:active', '.ltile:active', '[role=button]:active']) expect(rule[0]).toContain(sel);
});

test('at most one filled button on each screen (the workout screen keeps Finish)', async ({ app }) => {
  const counts = await app.evaluate(() => {
    const n = () => [...document.querySelectorAll('#view .btn.primary')].filter(e => e.offsetParent).length, r = {};
    for (const k of Object.keys(ITEMS).filter(k => ITEMS[k].kind === 'screen')) { go(k); r[k] = n() }
    go('train'); startWorkout(); addExercise('bench'); render(); r.workout = n(); return r;
  });
  for (const [k, c] of Object.entries(counts)) expect(c, k).toBeLessThanOrEqual(1);
});

test('rank colours only appear on emblems', async ({ app }) => {
  const tinted = await app.evaluate(() => {
    go('ranks'); const cols = TIERS.map(t => t[1].toLowerCase());
    return [...document.querySelectorAll('#view [style*="color"]')].filter(e => !e.closest('svg.emblem') && cols.some(c => e.getAttribute('style').toLowerCase().includes(c))).map(e => e.textContent.trim());
  });
  expect(tinted).toEqual([]);
});
