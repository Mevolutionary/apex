const { test, expect, act } = require('./helpers');

test('log a workout from empty to finished', async ({ app, errors }) => {
  await app.evaluate(() => go('train'));
  await act(app, 'start');
  await expect.poll(() => app.evaluate(() => !!S.active)).toBe(true);

  // add an exercise by searching the picker
  await act(app, 'pick');
  await app.locator('#pick-q').fill('bench press');
  const row = app.locator('#pick-list [data-a="add-ex"]').first();
  await expect(row).toBeVisible();
  await row.click();
  await expect(app.locator('#view section.ex')).toHaveCount(1);
  const exId = await app.evaluate(() => S.active.exercises[0].exId);

  // fill in and tick every set the card starts with
  const sets = await app.evaluate(() => S.active.exercises[0].sets.length);
  expect(sets).toBeGreaterThan(0);
  for (let j = 0; j < sets; j++) {
    await app.locator(`#w-0-${j}`).fill(String(60 + j * 2.5));
    await app.locator(`#r-0-${j}`).fill('8');
    await app.locator(`#r-0-${j}`).blur();
    await app.locator(`[data-a="check"][data-x="0"][data-s="${j}"]`).click();
    await expect(app.locator(`[data-a="check"][data-x="0"][data-s="${j}"]`)).toHaveAttribute('aria-pressed', 'true');
  }
  expect(await app.evaluate(() => S.active.exercises[0].sets.every(s => s.done && s.r === 8))).toBe(true);
  expect(await app.evaluate(() => !!rest)).toBe(true); // ticking a set starts the rest timer

  // add a set, then finish
  await act(app, 'add-set', null, '[data-x="0"]');
  expect(await app.evaluate(() => S.active.exercises[0].sets.length)).toBe(sets + 1);
  await act(app, 'finish');
  // the unticked set asks first (W5), and finishing without it opens the summary
  await expect(app.locator('#sheet [data-a="finish-drop"]')).toBeVisible();
  await app.locator('#sheet [data-a="finish-drop"]').click();
  await expect.poll(() => app.evaluate(() => S.active)).toBeNull();
  await expect(app.locator('#sheet')).toHaveAttribute('data-kind', 'summary');

  const w = await app.evaluate(() => S.workouts[S.workouts.length - 1]);
  expect(w.exercises[0].exId).toBe(exId);
  expect(w.exercises[0].sets.map(s => s.w)).toEqual([...Array(sets)].map((_, j) => 60 + j * 2.5));

  // it survives a reload and shows in History
  await app.evaluate(() => storeFlush());
  await app.reload();
  await app.waitForFunction(() => typeof perfRows === 'function' && S.workouts.length === 1);
  await app.evaluate(() => { closeSheet(); go('history'); });
  await expect(app.locator('#view section.hist')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('an active workout survives a reload', async ({ app }) => {
  await app.evaluate(() => { go('train'); startWorkout(); addExercise('squat'); save('active'); render(); });
  await app.evaluate(() => storeFlush());
  await app.reload();
  await app.waitForFunction(() => typeof perfRows === 'function');
  expect(await app.evaluate(() => S.active && S.active.exercises[0].exId)).toBe('squat');
});

test('discarding a workout leaves no history', async ({ app }) => {
  await app.evaluate(() => { go('train'); startWorkout(); render(); });
  await act(app, 'cancel');
  const confirm = app.locator('#sheet [data-a="confirm"]');
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await expect.poll(() => app.evaluate(() => S.active)).toBeNull();
  expect(await app.evaluate(() => S.workouts.length)).toBe(0);
});
