# Project memory

## Product intent & audience

- "Gangta Geese": mobile-first, touch-screen arcade target shooter (React + Canvas), inspired by Duck Hunt; no zoom/scroll on tap. Casual mobile audience; pointer input also supported.
- Rounds of 10 geese; clear threshold scales 6/10 → 8/10 by later rounds. Every 5th round is a stage boss wave.
- Enemy types: Sidewalk Hustler (jukes, 500), Tracksuit Speedster (dashes/barrel rolls, invulnerable mid-roll, 900), Armored Mallard (two-tap armor, 1,200), Shades Enforcer (deflect head-on; hit from behind, 1,500); stage bosses pay flat 10,000.
- Bounty rounds (every 3rd round): giant armored Bruiser (3-hit armor) crosses the sky with gold bounty ring; all 3 hits before escape = +3,000 own summary line; escaping triggers heckler taunt.
- Flock Rush surprise rounds: 25% chance from second half of each stage onward; faster geese, near-zero group gaps; "FLOCK RUSH!" banner; same 10-goose clear.
- High stakes: Turf Respect meter (whiff −8%, escaped goose −15%, round clear +40%; 0% ends run), −250 whiff penalty, streak multiplier 2x→10x (gold tracer at max).
- Power-ups: winged golden bread drops (Scatter Honk, Slow-Mo Freeze, Shell Fever).
- Progression: localStorage rank unlocks; music preference persisted. No backend; no sensitive data stored.
- Shipped as a PWA: manifest + app icon (smug goose in shades/gold chain), service worker offline caching after first load, fullscreen portrait standalone, safe-area/notch handling; works best on live HTTPS, not preview.
- User mentioned cloud/account/leaderboard/admin wiring; confirmed intact during pacing fixes — treat as existing app features to preserve.

## Brand personality & voice

- Street/hood attitude on geese. Heckler's signature taunt "YOU ARE BITCH MADE!" fires ~half his taunts; other trash-talk variants in rotation.
- Copy: "Turf cleared", "The block turned on you", "BOSS DOWN", "STAGE CLEARED". All-caps headings/ranks; gold highlights rank-ups and max-heat states.

## Visual design & UX direction

- React + Canvas: scene painter, goose renderer, engine sim, React UI screens/HUD, save/ranks and Web Audio modules.
- Cartoon style: thick dark outlines (#1A1633); geese in tracksuits, snapbacks, bucket hats, shades, gold chains; middle-finger wing taunt on dodge; taunts as bold yellow comic speech bubbles. Bruiser: big armored goose with gold bounty glow.
- Stage themes (THEMES map in scene.js): The Pond (dusk), Downtown Rooftops (night-city), Sunset Yard (pink-gold dusk), Golden Docks (pale dawn).
- Bottom HUD: 3 bread shells, 10-goose tracker, reload/Respect bar, stage label; hidden on title screen.
- UI screens via shared `.on`-class toggle; auto-focus first button; pause on Escape/P/tab hide; responsive sizing; `aria-hidden` decorative SVGs; `scope="row"` tables.
- Animated crosshair (ported from user's TS): rotating dashed tactical ring, ticks, center pip, glow at ≥3.5x or fever, hit ring, whiff shake, recoil, multiplier badge. Fixed-pixel sizes (not screen-scaled). Rank styles: Porch Duckling → Alley Honker → Park Enforcer → Pond Kingpin → Certified Gangta Goose; ≥10x streak hot-pink/yellow heat palette.
- Touch aim aid: reticle draws ~18px above touch point.

## Decisions, constraints & rationale

- Vanilla single-HTML → React + Canvas per explicit request; Canvas renders, React handles UI.
- Pacing tuned after user complaint ("loop too quick"): round-clear/level handoff banner now holds 2.5s, victory feedback 1.2s, wider spawn group gaps; rush rounds still intense but readable; empty spawn groups safely ignored to prevent stalls.
- Risk/reward: hits refund a shell; misses reload, reset combo, −250, drain Respect.
- Signature taunt weighted ~50%; open offer to lock it as sole line.
- Graceful quit banks uncounted points; `goTitle`-style reset clears all entities (Bruiser included).
- Stage system: 4 stages × 5 rounds = 20-round campaign via `pickType(round)` in types.js; stage-aware theme rebuild in `nextRound` (timing bug fixed vs. doing it in `endRound`).
- Bruiser has own timer/state in engine; watch for duplicate-spawn/update bugs when patching boss logic.
- Crosshair ported into JS module wired to engine (`createCrosshair`, `triggerCrosshairShot`, `updateCrosshair`, `drawCrosshair`, `getReticlePalette`); old static reticle still used for tracer/muzzle effects.
- Workspace not connected to Git/GitHub — cannot merge/push from here; keep changes local until repo is wired. User expects merged, working builds; verify diagnostics after edits.
- Codebase map: `types.js` `pickType(round)`; `scene.js` `THEMES` + shared layout (`skyBot`, `wallTop`, `reedTop`, `spawnY`); `rankIdx >= 3` triggers sunset rebuild.

## Open questions & assumptions

- Tunables: Respect drain rates, multiplier curve, `RANKS` thresholds, enemy roster, Bruiser crossing speed, rush-round respawn pacing, new handoff timings (2.5s/1.2s) — confirm the new pacing feels right.
- Whether signature taunt becomes heckler's exclusive line — awaiting user decision.
- Fixed-pixel crosshair sizing unverified on small phones; clear-threshold scaling/pacing untested on real touch devices (esp. stage 2).
- Bounty frequency (every 3) and rush chance (25%) are first-pass values.
- PWA offline caching/install untested on real devices; service worker stale-cache behavior after future builds unaddressed.
- No Git connection yet — how the user wants GitHub merging handled (external setup needed) is unresolved.