# Apex — notes for Claude

Apex is Asher's gym and nutrition tracker: a single-page web app installed to the iPhone Home Screen (Safari/WebKit).
Friends use it live from GitHub Pages, so their data and their trust come first.

## Hard rules (never break)
- **Never push to `main` or release without Asher's go.** GitHub Pages serves `main` straight to friends' phones. Work on a branch per phase (`phase-N-name`).
- **Never break or delete anyone's data.** Any change to stored data (IndexedDB `apex-data` docs, `localStorage` keys starting `apex.`, Firestore `users/<uid>/...`) must read old data as before, and any migration must be reversible or back the old copy up first (see how `storeLoad` keeps the old localStorage copy for one start).
- **Free only.** Firebase free (Spark) plan, no new paid services. Each person uses their own Gemini key. AI features only when signed in.
- **Progress photos stay encrypted** (per-account AES key wrapped with the password, the "vault" in `index.html`).
- **Notifications, if ever added, are optional.**
- Tests and local runs must never contact the live Firebase project. `tests/specs/helpers.js` blocks every non-localhost request; keep it that way.

## Layout
- `index.html` — CSS, core screens (home, train, history, ranks, body), storage, sync, sheets, gestures, settings, boot. Version lives here as `VERSION='x'`.
- Add-on scripts, loaded **in this order** by the `[...].forEach(n=>document.write(...))` line near the end of `index.html`:
  `charts, ranks, train, home, nutrition, afcd, foodsearch, meals, coach, summary, studies, board, progress, extras, more, welcome, polish, workout, health, settings, personal, report, secure, groups, android, perf`.
  `charts.js` (one chart style) and `ranks.js` (the Ranks screen) come first because the core and later files call them.
  `personal.js` (phase 8 Personalisation: theme, accent, opening screen, week start, set removal, filled-in numbers) comes right after `settings.js`; its choices live in `S.settings.pers` (missing = today's behaviour), mirrored to `localStorage['apex.pers']` for a flash-free start. The light theme swaps CSS variables; faint fills use `rgb(var(--hi) / calc(a*var(--hik)))`, so write new ones that way.
  Add-ons extend the core by **reassigning core functions** (e.g. `const old=render; render=function(){...}`) and adding to `ITEMS`. Order matters: a later file wraps an earlier one. `perf.js` is last because it wraps functions by name to time them. If you replace a wrapped function, check every file that wraps it (`grep -n "name=" *.js`).
- `config.js` — public Firebase web config (safe to publish; access is controlled by the Firestore rules in `README.md`).
- `sw.js` — service worker: offline shell, cache name `apex-shell-vNN`. Only registered on https.
- `data/afcd-r3.json` — Australian Food Composition Database (licence credit in `data/AFCD-LICENCE.md`; any new AFCD file needs the same credit).
- `tools/cairn/apex_cairn.py` — Mac-only helper (not part of the web app) that reads Asher's own `active`, `weights`, `settings` and recent `wk_` docs from Firestore and writes Cairn's `~/Library/Application Support/Cairn/links/apex.json` every minute. Read-only; see `tools/cairn/README.md`. Its session names and order copy `SPLITS`, `coachOrder` and `nextDay` in `coach.js`: change both together.
- `vendor/` barcode reader, `tools/bump.py` release helper, `design-rules/` Apex design rules, `.claude/skills/asher-app-design` shared house style.
- `tests/` — Playwright tests on WebKit (own `package.json`; `node_modules` is git-ignored).
- **S5:** when a screen is rewritten, move it into its own file (added to the load list in the right place). No big-bang split.

## Data model (what must keep working)
- In memory: `S = {settings, custom, routines, weights, workouts, active, food, foods}`.
- On device: IndexedDB `apex-data` store `docs`, one JSON string per document: `settings`, `weights`, `active`, `foods`, `wk_YYYY-MM`, `fd_YYYY-MM`. Photos and the vault key in IndexedDB `apex` (`photos`, `keys`). UI prefs in `localStorage['apex.ui']`.
- In the cloud: the same documents at `users/<uid>/data/<id>`, each with a server time `u`; unsynced doc ids are kept in `localStorage['apex.v1.unsynced']` and merged (never overwritten) on the next pull.
- Leaderboard `board/<uid>` and `invites/<email>`; rules in `README.md`.

## Releasing (only on Asher's go)
1. Run the tests (below) and the Simulator checks.
2. `python3 tools/bump.py X` — sets the version in `index.html`, `version.json` and the `sw.js` cache name together. Never edit those by hand.
3. Add patch notes to the `NOTES` list in `board.js` (newest first, plain words, what friends will notice).
4. Update the welcome guide in `welcome.js` (`wlPages()`, marked KEEP IN STEP) when a screen or setup step changes.
5. Commit on the phase branch. Merge to `main` only when Asher says so.

## Design
- Follow `design-rules/design-rules.md` (Apex specifics, wins where more specific) and the `asher-app-design` skill (shared baseline). They are a guide: if a rule makes something worse, break it and tell Asher in one line which rule and why. Asher's direct requests always win.
- Check existing code before building; if something similar exists and the rule's way looks better, explain the trade-off and ask before swapping.
- Speed target: taps respond within 100 ms, first screen within 1 s, 60 fps scrolling. The owner's debug menu (Settings › About, owner only) shows the numbers from `perf.js`.

## Testing
```bash
cd tests && npm install && npx playwright install webkit   # first time
cd tests && npm test
```
Firestore rules (S6), against the local emulator only (project `demo-apex`), needs Java:
```bash
cd tests/rules && npm install && npm test
```
They read the rules from `README.md`, so change the rules there and run these before Asher pastes them into the console.

Cairn helper (`tools/cairn`, fake Firestore, never goes online):
```bash
python3 -m unittest discover tools/cairn
```

The Playwright suite covers boot, every screen and Settings tab, main sheets, logging a workout, adding food, sync basics (fake Firebase) and the service worker (offline launch). Add a test with every new feature or flow.

## iPhone Simulator (every UI change)
- Serve the repo: `python3 -m http.server 8000` from the repo root, open `http://localhost:8000/` in Simulator Safari.
- Test on **iPhone SE (3rd gen)**, **iPhone 16** and **iPhone 16 Pro Max** (simulators named `Apex SE3`, `Apex iPhone 16`, `Apex 16 Pro Max`), and from the Home Screen too (standalone mode behaves differently: safe areas, `--vgap`).
- Before and after screenshots: `xcrun simctl io <device> screenshot file.png`. Look at them before moving on.
- Trial items: build both, show the screenshots side by side, wait for Asher's choice.
- Things only a real phone can check: haptics, camera/barcode, Wake Lock, Home Screen install.

## Phase plan (approved items, one branch and one release each)
What each item means: `design-rules/overhaul-plan.md`.
1 Foundations: CLAUDE.md, tests, Simulator baseline. 2 Look and motion: L1 L2 L4 L5 L6, L3 trial. 3 Workout: W1 W2 W3 W5 W6, W4 trial. 4 Food: N1 N2 N4 N5, then N3. 5 Structure: V2 V4 V5 F2 F3, V1 trial. 6 Progress: P1 P2 P4 S6, speed check. 7 Last: F1 tour.
End of each phase: run tests, bump the version on the branch, patch notes, welcome guide if needed, then report what changed, screenshots, rules bent, and what to check on a real phone.
