# Apex → Cairn link

A small Mac helper that puts today's Apex session on Cairn's Today card. It is not part of the web app and changes nothing for friends.

- Once a minute it reads your own `active`, `weights`, `settings` and `wk_YYYY-MM` (the last seven days' months) documents from Firestore, signed in as you (read-only), and writes `~/Library/Application Support/Cairn/links/apex.json`.
- **Today's session** is a workout you started or finished today: in progress shows `done: false`, finished shows `done: true`. No workout today means `session: null`, so the row disappears. `prs` counts PRs from workouts finished today. Apex works PRs out when a workout ends, so an in-progress workout adds none until it's finished.
- **The plan** is what Home shows as "Today's plan": the next session's name, how many workouts you've done this week and how many days a week you chose. Cairn shows it until you start a workout. The session names and their order are copied from `coach.js` (`SPLITS`, `coachOrder`, `nextDay`), so change both together. If you never chose a week start in Settings, this counts from Monday.
- Weight: the latest weigh-in. Change: against the last weigh-in at least 7 days before it, left out if that one is more than 14 days older.
- Your password is used once at sign-in and never stored. A Firebase refresh token is kept in your login Keychain (service `apex-cairn`).
- If the sign-in stops working or Firestore refuses access, it writes `"state": {"running": false}`. If the Mac is offline or asleep, the file goes stale and Cairn hides the row.

## Set up (run it yourself: it asks for an API key and your Apex password)

The website's Firebase key ("Browser key (auto created by Firebase)") only accepts requests from the Apex website, so the helper uses its own key: **Apex Cairn helper** in Google Cloud console › APIs & Services › Credentials (project `apex-gym-tracker`). It has no website restriction and may use only Identity Toolkit API and Token Service API. Leave the website's key as it is: friends' app uses it.

```bash
python3 tools/cairn/apex_cairn.py setkey
```
```bash
python3 tools/cairn/apex_cairn.py install
```

`setkey` keeps the key in your Keychain (service `apex-cairn`, account `key`), not in any file.

This copies the script to `~/Library/Application Support/ApexCairn/` and starts a launchd job (`local.apex.cairn`, log in `~/Library/Logs/apex-cairn.log`). Other commands: `status`, `signin` (after changing your password), `once`, `uninstall`.

## Tests

```bash
python3 -m unittest discover tools/cairn
```

They use a fake Firestore and block all network access, so they never touch the live project.

## Later (idea, not built)

Show the planned session's **exercises** too. Those are worked out inside Apex (`coachPlan()` in `coach.js`), so the clean way is for Apex to save them to the owner's account for this helper to read, rather than copying that logic here.
