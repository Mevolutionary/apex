---
name: "asher-app-design"
description: "Shared design rules for Asher's apps (Apex, Great Sage, Forbidden Library): Liquid Glass look, motion, colour, feedback and accessibility. Use when building or changing their UI."
---

# Asher's app design (shared house style)

One set of design defaults for three apps:

| App | Platform | Accent | Notes |
|---|---|---|---|
| **Apex** (gym + nutrition) | iPhone home-screen web app (Safari/WebKit) | its own | Used live by Asher and friends; release only when he says |
| **Great Sage** (voice assistant) | macOS, pywebview (WKWebView) windows | form colour: cyan / gold / lavender | Settings window rules in `design-rules/settings-window.md` |
| **Forbidden Library** (Re:Zero reader) | macOS pywebview app + iPhone web app | amber | Icons and buttons are his sister's artwork (see below) |

## How to use these rules
- **They're a guide, not law.** They exist to make things easier and more consistent. If a rule makes something worse in a specific case, break it, and tell Asher in one line which rule you bent and why. If you find yourself bending the same rule twice, suggest changing the rule.
- **The project's own `design-rules/` files win** where they're more specific (e.g. Sage's settings-window rules, Apex's iPhone rules). This skill is the shared baseline.
- **Check the existing code first.** Don't rebuild what already works. If something similar exists, compare: if the rule's way is clearly better (faster, smoother, more reliable, easier), explain the trade-off to Asher and ask before swapping.
- **New rule ideas go to Asher for approval** before being added to any rules file.

## Liquid Glass: where it goes
- **Glass is for the control layer**: nav/tab bars, toolbars, sheets, popovers, menus, toasts, a hero card. **Content stays solid**: lists, rows, forms, long text.
- **Sparingly**: at most ~3 glass surfaces on screen; never glass on glass (a control sitting on a glass bar gets a filled capsule, not its own blur).
- **Look like current Apple (macOS 27 / iOS 27)**: Mac sidebars edge to edge with a darker background and coloured icons in the active window; toolbars as a distinct bar; windows drawn by macOS (never fake window corners/shadows in CSS).
- **On the Mac, real see-through glass is native.** CSS `backdrop-filter` can't see behind a pywebview window; a translucent sidebar needs an `NSVisualEffectView` (sidebar material, follows window active state).
- **Legibility beats looks**: text on glass ≥ 4.5:1 against the *worst* background that can pass under it. If it fails, make the glass more opaque.

## The glass recipe (shared numbers)
- Bars, toasts, capsules: `backdrop-filter: blur(22px) saturate(170%)` (+ `-webkit-` prefix).
- Sheets, popovers: `blur(34px) saturate(180%)` over a nearly solid base (82–90%).
- Five layers make it read as glass, not frosted plastic: blur + saturation; a gradient tint brighter at the top left (`linear-gradient(160deg, white/.13, white/.075 45%, white/.04)` in dark); a 1px alpha edge (`white/.2`); a top highlight brighter than the bottom (`inset 0 1px 0 white/.38`, `inset 0 -1px 0 white/.06`); a faint darker outer rim (`0 0 0 .5px black/.35`).
- Shadow only on floating glass (`0 14px 34px black/.32` for sheets, smaller for capsules).
- Light mode: white tint ~.55–.72, edge `black/.08`, rim `black/.12`.
- Never animate blur radius: fade or scale the element instead.
- No grain/noise textures *on glass* (backgrounds may use textures, see Backgrounds below). No SVG displacement refraction (Chromium-only; WebKit ignores it).
- **One hero element may use real refraction** via WebGL/canvas (works in WebKit), e.g. the Sage orb or a cover. Never for whole menus; pause it when hidden.
- Always a solid fallback: `@supports not (backdrop-filter: blur(1px))`, plus the `lite` class below.

## Colour
- Build tokens in OKLCH; gradients `in oklch`. Borders in alpha colours, not solid hex.
- Semantic token names everywhere: `--bg --surface --surface-2 --surface-3 --ink --ink-2 --ink-3 --edge --sep --accent --good --warn --bad`.
- Text levels (dark): `--ink` ~96%, `--ink-2` ~66%, `--ink-3` ~42% white. `--ink-3` is for placeholders/disabled/decoration only.
- Dark mode shows depth with lighter surfaces as they rise; shadows barely show.
- Accent is for state (selection, the one prominent button, switches on, focus, progress), not decoration. One accent-filled button per view.
- Bright accents (cyan, gold, lavender, amber) fail contrast as text on light backgrounds: use the same hue at OKLCH lightness ~0.5 for text/icons in light mode.
- Status colour never alone: add a word or symbol (✓ ! ×).
- Theme or form switches are instant (disable transitions during the switch).

## Type
- `system-ui` (SF Pro). No web fonts. Apex may use `ui-rounded` for headings; Mac apps use plain SF.
- Mac sizes follow macOS text styles: body 13, callout 12, subheadline 11, caption 10 (minimum), headline 13 bold, title 3 15, large title 26. iPhone: inputs ≥16px so iOS doesn't zoom.
- Tabular numbers for anything that changes (timers, weights, counts, usage).
- Sentence case. No ALL-CAPS letter-spaced labels. `text-wrap: balance` on titles, `pretty` on paragraphs.

## Motion
- Animate `transform`/`opacity` only.
- Entrances from `scale(0.97)` + opacity 0, never from scale 0. Press = `scale(0.97)`.
- Under 300ms. Micro 100–150ms, popovers 150–250ms, sheets 200–300ms. Exits faster than entrances.
- Curves: strong ease-out `cubic-bezier(0.23, 1, 0.32, 1)` for entrances; `cubic-bezier(0.77, 0, 0.175, 1)` for moves across the screen; iOS curve `cubic-bezier(0.32, 0.72, 0, 1)` for sheets and gliding thumbs. Never `ease-in` for UI. Springs via CSS `linear()` or a release-velocity spring for drags.
- Popovers grow from what opened them; modals stay centred.
- Icon swaps blur the outgoing icon. Wrong input shakes (≈360ms) as well as turning red.
- Interruptible transitions for state changes; nothing animates on first paint or on live data updates.
- Only one thing loops at a time, and only when visible.
- **Everything reacts the instant it's pressed** (Asher's rule): visual feedback on press, before any network or disk work finishes.

## Signature moments (allowed, sparingly)
- **One novelty control per app** is fine (e.g. a themed toggle like an arc-reactor or snow-globe switch for the Sage's form change, or a "library open" toggle). Everything else uses plain native-feeling controls.
- Name the style you're going for when building animation, from this vocabulary: particles, liquid morph, holographic, neon glow, wireframe 3D, glassmorphism, kinetic type, isometric, clay 3D, ASCII art, gradient mesh, comic book, split-flap, retro VHS, halftone, Bauhaus, pixel art, blueprint, art deco, neo-brutalism. Pick one per element; don't mix.

## Backgrounds (to make a screen less flat)
- Vocabulary: felt texture, fluted glass, thermal gradients, water ripples, speckled graphite, single-hue landscapes, blueprint grids, halftone, grainy gradients, grass texture, dithered images, paper texture, contour lines, cloud sky, pixel mosaics, lens distortion, stippled gradients, square-dot grids, blurred photos, iridescent shapes, impressionist paintings, ASCII and pixels.
- One background style per screen, kept behind content and quiet enough that text still passes contrast. Static by default; if it moves, it's that app's one looping thing and stops when hidden or under `calm`.
- Good fits: Forbidden Library → paper texture or contour lines (library and map feel); Great Sage → blueprint grid or square-dot grid behind diagnostics/health; Apex → thermal gradients for heatmaps and effort, never behind logging screens.

## Who to learn from (study the pattern, never copy assets)
- Animation: Apple. Onboarding: Duolingo (Apex welcome flow and first-login tour). UI density and settings: Linear (Sage settings). Typography: Pentagram (Forbidden Library). Minimalism: Muji. Search and filters: Airbnb (Apex food search, Forbidden Library chapter search). Art direction: Aesop. Dashboards: Notion. Landing pages: Stripe. Micro-interactions: Framer.
- Component ideas worth porting (they're React; rewrite in plain JS, don't add React): dqnamo Kitchen (tactile button, scramble text, receipt printer, knobs, cassette player, hold-to-delete), Magic UI, Smooth UI, Unlumen UI, Retro UI. Browse for ideas; don't install the libraries.
- Effects like Liquid Logo (logo → liquid chrome) may be used on the Sage's orb, **never** on the Forbidden Library artwork.

## Feedback and states
- Optimistic UI: show the result at once, sync in the background, roll back with an inline error and Retry if it fails. Never fail silently.
- Undo toast (~5–6s) instead of "Are you sure?" for deletions. Confirm only what's risky or irreversible.
- Skeletons, not spinners; nothing for the first ~300ms; no layout shift when data arrives.
- Empty states teach: what goes here and one button to start.
- Long jobs show progress in place with Cancel; the rest of the UI stays usable.
- Mac settings apply silently (no "Saved" toast) unless something isn't instant.

## Accessibility (same class names everywhere)
- `html.lite` → all glass solid (Reduce Transparency). WebKit has no `prefers-reduced-transparency`: on the Mac read `NSWorkspace.accessibilityDisplayShouldReduceTransparency()` in Python; on iPhone offer an in-app switch.
- `html.hc` → higher contrast (`--ink-2` ~90%, `--ink-3` ~78%, solid borders), plus `@media (prefers-contrast: more)`.
- `html.calm` → reduced motion (crossfades ≤150ms), plus `@media (prefers-reduced-motion: reduce)`.
- `html.shapes` → symbols on every status colour (Differentiate Without Colour).
- Touch targets ≥44×44 on iPhone; ≥28×28 on Mac (never under 20×20).
- Visible focus: `:focus-visible { outline: auto; }`. Labels and hints wired for VoiceOver; switches announce as switches.
- Mac: arrow cursor on controls, pointing hand only on links.

## Platform notes
- **iPhone web app**: `viewport-fit=cover` + `env(safe-area-inset-*)` padding; `100svh` (not `vh`); `touch-action: manipulation`; `overscroll-behavior: contain` on sheets; one-handed thumb-zone actions; timers from timestamps; Wake Lock during active use.
- **Mac pywebview**: keep a real titled window (transparent title bar + full-size content + unified toolbar via PyObjC); window title = current page; remember window frame; pause polling and loops when hidden; WebKit lacks `interpolate-size` and `corner-shape`.

## Forbidden Library: artwork rule (never break)
- The app icon, logo and the rewind/forward buttons are **Asher's sister's artwork**. She's particular about AI. Only trim empty space, place on a plain background where iOS requires one, or resize plainly. **Never** redraw, restyle, recolour, upscale with AI, add effects to, or generate imitations of her art.

## Working method (how to get polished results)
1. **Start from references.** If Asher shares screenshots, video frames or saved reels, study them first and name what to borrow (the "Who to learn from" list is the default when he hasn't given any).
2. **Name the style and the motion** before writing code (see the vocabulary above).
3. **Build one component at a time** and polish it before moving on.
4. **Look at your own output**: take screenshots (Playwright/WebKit or the browser tools) in light and dark, then fix what looks off. Use `design:design-critique` for a second opinion and `design:accessibility-review` before shipping; for iPhone screens, `mobile-app-design:ios-review`.
5. **Report briefly**: what changed, which rules you bent and why, and screenshots if the look changed.