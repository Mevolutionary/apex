# Apex overhaul: approved items

Asher's approved list (Dec 2026). Phases and their order are in CLAUDE.md. Trial items: build both, show screenshots side by side, wait for his choice.

- L1 Glass only on controls (dock, sheets, rest bar, toasts, the Home rank card). Content cards go solid, with lighter surfaces as they rise.
- L2 Static background; a thermal gradient only behind effort and heatmap views. Nothing loops by default.
- L3 Trial: system font (SF Pro Rounded headings via ui-rounded, SF body) against the current Nunito. Screenshot Home, a workout and Ranks in both. Chosen: system font (Nunito removed).
- L4 One motion system: entrances from scale 0.97 plus fade, sheets on cubic-bezier(0.32,0.72,0,1) in about 260 ms, exits faster than entrances, no overshoot or bounce, nothing animating on first paint or live updates, all interruptible. Keep one playful moment: the dock highlight's hop. Page swipes keep their 380 ms slide.
- L5 Every control reacts within one frame of a press (scale 0.97, haptic where it matters), before any save or network work.
- L6 Accent only for state: one filled button per screen (the workout screen may have Finish and the current tick), rank colours only on emblems, status colours always with a word or symbol.
- W1 Exercise card: name, a ⋯ button, sets, Add set. Rest, Swap, Warm-up, Superset and Note move into the ⋯ sheet; a note shows on the card only when written.
- W2 Swipe a set left to delete (with Undo); tap the set number for a type menu (warm-up, drop, failure). Rows own sideways swipes; keep Android edge-Back rules.
- W3 The Coach's next-set suggestion shows as the weight box placeholder, with last time beside it. It never fills the box on its own.
- W4 Trial: a small floating rest pill (time, Skip) that expands to −15 / +15 on tap, against the current full-width bar.
- W5 Finish opens one summary sheet (time, sets, volume, PRs, Share story). Confirm only if sets are unticked, and offer to drop them.
- W6 Train opens with Repeat last, routines, and Empty first.
- N1 Food search ranks by one score: your foods and recent logs, then common Australian foods (AFCD), then branded products weighted by Open Food Facts scan popularity and nutrition completeness. Baby food, infant formula, breast milk, pet food and supplements go to the bottom unless the search names them; add a "Show baby and specialty foods" toggle after the results. Collapse near-duplicates.
- N2 Forgiving search: punctuation and spacing ignored, small typos matched, common names mapped (chicken breast to raw and cooked, cooked first). Exact matches always rank above fuzzy ones.
- N3 Everyday serving units (slice, cup, medium banana) from the AFCD measures file and Open Food Facts serving sizes; grams one tap away. The AFCD file needs its licence credit like the nutrient file (see data/AFCD-LICENCE.md); ask me to download it if your network can't.
- N4 Add food opens on up to eight likely foods for this time of day, favourites and "same as yesterday's breakfast", with search always on top.
- N5 Barcode: camera opens at once, haptic on a read, "Scan the label instead" offered on a miss.
- P1 One chart style: thin line, soft range band, direct labels, units on the axis, drag to scrub with a haptic tick per point.
- P2 Ranks leads each lift with what it takes to rank up (weight route first, reps second) and a progress ring.
- P4 One-tap weigh-in from Home: number pad sheet with yesterday's weight filled in.
- V1 Trial: group into Home, Train, Food, Body (weight, measurements, photos, progress) and Ranks (with leaderboard); Coach and Ask on Home, Studies under Train. Keep dock customisation.
- V2 Settings becomes a full page: an iPhone-style grouped list (General, Workouts, Food, Devices, Account, Privacy, About) with search; swipe back from the left edge closes it.
- V4 Home is a short ordered list: active workout or today's plan, food left today, weigh-in, rank progress. Weekly stats move to Body.
- V5 Write a gesture map (page swipe, sheet drag, row swipe, reorder drag, launcher swipe-up, Android edge Back), fix any overlaps, and add the map to the design rules.
- S1 Simulator testing for every change, as above.
- S2 CLAUDE.md, as above.
- S3 Tests in the repo, as above.
- S4 Speed target, as above.
- S5 Move each screen you rewrite into its own file; don't do a big-bang split.
- S6 Lock the Firebase web key to mevolutionary.github.io (give me the console steps if it needs my login), test the Firestore rules, VoiceOver labels and text-size support, and encrypt backup files that include photos.
- F1 Last, after the layout is final: a skippable first-login tour that waits for each action (log a set, add food, weigh in, check rank), repeatable from Settings.
- F2 Every empty screen says what goes there and offers one button to start.
- F3 A "Report a problem" button that saves screen, app version and the user's note (no screenshots or personal data) to Firebase, readable in the owner's debug menu.
