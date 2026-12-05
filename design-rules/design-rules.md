# Apex — Design Rules

Rules shared by Apex, Great Sage and Forbidden Library live in the asher-app-design skill; this file wins where it's more specific.

Follow these rules in every UI change to Apex. These rules are a guide. If one makes something worse in a specific case, break it and tell me in one line which rule you bent and why. If the same rule gets bent twice, suggest changing it. My direct requests always win.

**Before building anything here, check the existing code first.** Some of these rules may already be in place. Only add what's missing, and don't rebuild or duplicate what already works.

**If something similar is already built, compare before changing it.** Work out whether the rule's approach would be more effective than what's there (faster, smoother, more reliable or easier to use). Don't swap it out on your own: explain the difference and the trade-offs to Asher (the developer), and ask whether to switch to the rule's approach or ignore the rule for that part of the app.

## Visual design
- **Nested rounded corners:** inner radius = outer radius − padding.
- **Borders:** use alpha colours like `rgb(0 0 0 / 0.12)` instead of solid hex so they blend into any background.
- **Palettes:** build colours in OKLCH, not HSL, so equal lightness actually looks equal.
- **Gradients:** interpolate in OKLCH, e.g. `linear-gradient(90deg in oklch, blue, orange)`, so they don't go grey in the middle.
- **Icons:** match icon stroke width to the weight of the text next to it.
- **Carousels:** fade the edges with `mask: linear-gradient(90deg, transparent, black 15% 85%, transparent)`.
- **Icon swaps:** blur the outgoing icon as it fades out (`filter: blur(4px)`).
- **Dark mode:** show depth with lighter surfaces; shadows barely show up.
- **Full-height sections:** use `100svh` for full-screen sections (stable). Use `100dvh` only for things that must resize with the browser toolbar, since `dvh` can jump while scrolling. Never plain `100vh`.
- **Product shots on white:** `mix-blend-mode: multiply` hides the white — **light backgrounds only**; switch it off in dark mode or the image goes muddy.

## Animation
- **Entrances:** start from `scale: 0.97` with `opacity: 0`, never from scale 0.
- **Buttons:** `button:active { scale: 0.97 }` with `transition: scale 150ms ease-out`.
- **Wrong input:** shake the field (translateX 0, −10, 10, −6, 6, −3, 0px over 360ms) as well as turning it red.
- **Steppers:** slide the next step in from the direction of travel instead of crossfading.
- **Accordions:** `:root { interpolate-size: allow-keywords }` so `height: auto` animates. Chrome/Edge only — Safari (iPhone) falls back to an instant open, which is acceptable.
- **Moving things:** animate `transform`/`opacity`, never `top`/`left`.
- **Theme switches:** disable transitions while the theme changes: `.theme-switching * { transition: none !important }`.
- **Tooltips:** delay only the first one; once one is open, show the rest instantly.
- **Flicks and drags:** on release, hand off to a spring that keeps the release velocity (Motion: `animate(y, 0, { type: "spring", duration: 0.5, bounce: 0, velocity })`) instead of a fixed-duration transition.
- **Carousels/sheets past their ends:** add resistance that grows the further you pull, then spring back.
- **Reduced motion:** respect `prefers-reduced-motion: reduce` — swap shakes, springs and slides for simple fades or no motion.

- **Easing:** never `ease-in` for UI. Default to a strong ease-out `cubic-bezier(0.23, 1, 0.32, 1)`; sheets and drawers use the iOS curve `cubic-bezier(0.32, 0.72, 0, 1)`.
- **Duration:** keep UI animations under 300ms (micro-interactions 100–150ms, dropdowns/tooltips 150–250ms, modals/sheets 200–300ms).
  - *Sole exception (approved by Asher, 22 Nov 2026):* a left/right page swipe slides 56px over 380ms (old page out in 300ms) so it reads as movement. Taps and dock changes stay under 300ms.
- **Origin-aware popovers:** popovers and menus scale out from the element that opened them (`transform-origin` at the trigger). Modals stay centred.

## Feedback
- Every action gets immediate feedback: loading state while saving, a success state when done (logging a set, saving a weigh-in, syncing).

## iPhone home-screen app
- **Safe areas:** `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, then pad edges with `max(1rem, env(safe-area-inset-*))` so nothing hides behind the Dynamic Island or home bar.
- **Touch targets:** at least 44×44px, including small controls like the rest timer and plate calculator.

## Liquid glass
- Use `backdrop-filter` glass sparingly — nav bars, sheets, a hero card — never on long scrolling lists of cards (kills frame rate on phones).
- Check text contrast (4.5:1) against the worst-case background behind the glass, not the ideal one.
- Provide a solid fallback: wrap glass in `@supports (backdrop-filter: blur(1px))` and use an opaque background otherwise.

## Extra rules
- Tabular numbers (`font-variant-numeric: tabular-nums`) for weights, reps, timers and stats so digits don't jiggle.
- Number inputs use `inputmode="decimal"`, and all inputs are at least 16px so iOS doesn't zoom in.
- Optimistic, offline-first logging: a set appears logged instantly and syncs in the background; works with bad gym signal.
- Timers are calculated from start timestamps, not by counting ticks, so the rest timer stays right after the screen locks.
- Keep the screen awake during an active workout (Screen Wake Lock API, released when the workout ends); test on iPhone.
- One-handed gym use: main actions in the bottom thumb zone, big +/− steppers for weight and reps.
  - *Exception (Asher, 24 Nov 2026):* no +/− stepper bar above the keyboard in Apex; it covered the set rows. Tapping a weight or reps box highlights the whole value instead, so typing replaces it.
- Undo instead of "Are you sure?" for deleting sets, meals and workouts (toast with Undo for ~5s).
- Skeleton placeholders instead of spinners for loading lists and charts; no layout jumps when data arrives.
- Empty states that teach: the first time a screen has no data, show what goes there and one button to start.
- Charts: always show units, label lines directly, and use colours that work for colour-blind friends.
- Mobile polish: `touch-action: manipulation`, `-webkit-tap-highlight-color: transparent`, `overscroll-behavior: contain` on sheets.
- Headings use `text-wrap: balance`; paragraphs use `text-wrap: pretty`.

## Gesture map (V5)
Every drag in Apex, who owns it, and how clashes are settled. A new gesture gets a row here before it ships; nothing claims a direction another row already owns in the same place.

| Gesture | Where | Direction | Owner and rule |
|---|---|---|---|
| Page swipe | anywhere on a screen (`#view`) | left / right, 70px+, at least 1.8× more sideways than up or down | Moves between docked screens. Never starts on an input, select, horizontal scroller (`.phstrip`, `.hscroll`, `.stchips`, `.seg`), set row (`.srow`) or reorder handle (`.exgrab`), or within 28px of an edge on Android. |
| Vertical scroll | screens, sheets, Settings, launcher | up / down | Native scrolling. Wins whenever the finger moves more up or down than sideways. |
| Horizontal scrollers | chip rows, photo strip, wide segmented controls | left / right | Native scrolling. Page swipe skips them; a sheet or launcher drag gives up as soon as the finger moves more sideways than vertically. |
| Sheet drag | `#sheet` | pull up for full screen, down to shrink or close | Only when the sheet is scrolled to the top (down) or not yet full (up). Inputs never start it. Lets go if the finger moves more sideways than up or down. |
| Row swipe | set rows in a workout (`.srow`) | left, 10px+ and 1.2× more sideways | Deletes the set past 40%, with Undo. Rows own sideways swipes, so the page swipe never starts on them. Off within Android's edge zone. | Turned off when Settings › Personalisation › Removing sets is Button (the − beside Add set does it instead).
| Reorder drag | the handle above each exercise card (`.exgrab`) | up / down | Moves the card. `touch-action:none` on the handle; page swipe skips it. |
| Dock scrub | along the dock (`#nav`) | left / right | The highlight follows the finger; the screen under it shows straight away; a tool opens on release. |
| Launcher swipe-up | up from the dock | up | Opens all features (past 22%), full screen on a longer pull. Pull down inside the launcher to close; lets go if the finger moves more sideways. |
| Dock edit drag | the dock row inside the launcher (`#dockrow`) | left / right | Reorders dock items. Stops its touches reaching the launcher drag. |
| Settings back | Settings page (`#setpage`), first 28px from the left | right | Goes from a group back to the list, then closes Settings, past 40% or on a flick. Not on Android, where the edge belongs to the system. |
| Chart scrub | Any line chart (`.chw`) | sideways | Drag moves a rule and readout to the nearest point, with a haptic tick per point. Vertical drags still scroll (`touch-action: pan-y`); page swipes and sheet drags skip charts. Arrow keys do the same. |
| Welcome guide | the welcome pages | left / right | Next and previous page; nothing else is under it. |
| Android edge Back | 28px at the left and right edges, Android only | in from the edge | Belongs to Android. Back closes the top thing first: lock, welcome guide, sheet, launcher, Settings group, Settings, then goes back through screens, then leaves from Home. |

Known limit: in Safari (not the Home Screen app) a swipe from the very left edge can be Safari's own Back. The Home Screen app has no such gesture, which is one more reason the welcome guide asks people to install Apex.

## Proposed additions
_(Waiting for Asher's approval — do not apply until moved above.)_
