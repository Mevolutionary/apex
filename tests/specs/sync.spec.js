// Sync basics against a fake Firebase. The real project is never contacted (see helpers.js).
const { test, expect, prepare, boot } = require('./helpers');

// Swap in a fake signed-in Firebase that records every write. fail=true makes writes reject, like no signal.
async function fakeCloud(page, { fail = false } = {}) {
  await page.evaluate(fail => {
    window.__writes = []; window.__fail = fail;
    fb = { db: 'db', F: {
      doc: (db, ...p) => p.join('/'),
      serverTimestamp: () => 'ts',
      setDoc: async (path, d) => { if (window.__fail) throw new Error('offline'); window.__writes.push([path, JSON.parse(JSON.stringify(d))]); },
    } };
    fbUser = { uid: 'test-user' }; cloudReady = true; cloudState = 'synced';
  }, fail);
}

test('a weigh-in is written to the signed-in user\'s own document', async ({ app }) => {
  await fakeCloud(app);
  await app.evaluate(() => saveWeigh(80.2, ymd(Date.now()), false));
  await expect.poll(() => app.evaluate(() => __writes.length)).toBeGreaterThan(0);
  const [path, doc] = await app.evaluate(() => __writes.find(w => w[0].endsWith('/weights')));
  expect(path).toBe('users/test-user/data/weights');
  expect(doc.list.map(w => w.kg)).toContain(80.2);
  expect(doc.u).toBe('ts');
  await expect.poll(() => app.evaluate(() => unsynced())).not.toContain('weights');
});

test('a finished workout syncs its month document', async ({ app }) => {
  await fakeCloud(app);
  await app.evaluate(() => { startWorkout(); addExercise('bench'); const s = S.active.exercises[0].sets[0]; s.w = 60; s.r = 5; s.done = true; finish(); });
  const confirm = app.locator('#sheet [data-a="confirm"]');
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await expect.poll(() => app.evaluate(() => __writes.some(w => /\/data\/wk_\d{4}-\d{2}$/.test(w[0])))).toBe(true);
  // the active workout is cleared in the cloud too (written after a short delay)
  await expect.poll(() => app.evaluate(() => __writes.some(w => w[0].endsWith('/active') && w[1].w === null)), { timeout: 5000 }).toBe(true);
});

test('with no signal a change stays on the device and syncs later', async ({ app }) => {
  await fakeCloud(app, { fail: true });
  await app.evaluate(() => saveWeigh(79.9, ymd(Date.now()), false));
  await expect.poll(() => app.evaluate(() => cloudState)).toBe('error');
  expect(await app.evaluate(() => unsynced())).toContain('weights');
  expect(await app.evaluate(() => S.weights.some(w => w.kg === 79.9))).toBe(true);
  // signal returns: the pending document goes up and is no longer marked unsynced
  await app.evaluate(() => { __fail = false; unsynced().forEach(k => cloudPut(k)); });
  await expect.poll(() => app.evaluate(() => unsynced())).not.toContain('weights');
  expect(await app.evaluate(() => __writes.some(w => w[0].endsWith('/weights')))).toBe(true);
});

test('downloads merge with unsynced local changes instead of overwriting them', async ({ app }) => {
  await app.evaluate(() => { S.weights = [{ d: '2026-11-01', kg: 80 }]; markUnsynced('weights', true); cloudReady = false;
    applyDoc('weights', { list: [{ d: '2026-11-02', kg: 81 }] }); });
  expect(await app.evaluate(() => S.weights.map(w => w.d))).toEqual(['2026-11-01', '2026-11-02']);
  // a document with no local changes is replaced by the cloud copy
  await app.evaluate(() => { markUnsynced('weights', false); applyDoc('weights', { list: [{ d: '2026-11-03', kg: 82 }] }); });
  expect(await app.evaluate(() => S.weights.map(w => w.d))).toEqual(['2026-11-03']);
});

test('with the real config but no connection, the app still opens and works offline', async ({ page }) => {
  const errors = await prepare(page, { cloudConfig: true });
  await boot(page);
  await expect.poll(() => page.evaluate(() => cloudState)).toMatch(/error|connecting/);
  await page.evaluate(() => saveWeigh(78.5, ymd(Date.now()), false));
  expect(await page.evaluate(() => S.weights.some(w => w.kg === 78.5))).toBe(true);
  expect(errors.filter(e => !/firebase|import|module|fetch/i.test(e))).toEqual([]);
});
