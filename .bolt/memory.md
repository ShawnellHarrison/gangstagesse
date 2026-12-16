# Project memory

## Product intent & audience

- "Gangta Geese": mobile-first, touch-screen arcade target shooter (React + Canvas), inspired by Duck Hunt; no zoom/scroll on tap. Casual mobile audience; pointer input also supported.
- Rounds of 10 geese; clear threshold scales 6/10 → 8/10 by later rounds. Every 5th round is a stage boss wave.
- Enemy types: Sidewalk Hustler (jukes, 500), Tracksuit Speedster (dashes/barrel rolls, invulnerable mid-roll, 900), Armored Mallard (two-tap armor, 1,200), Shades Enforcer (deflect head-on; hit from behind, 1,500); stage bosses pay flat 10,000.
- Bounty rounds (every 3rd round): giant armored Bruiser (3-hit armor) crosses the sky with gold bounty ring; kill all 3 hits before he escapes for +3,000 bounty, shown as its own summary line; escaping triggers heckler taunt.
- Flock Rush surprise rounds: 25% chance from second half of each stage onward; faster geese, near-zero gaps between groups; "FLOCK RUSH! THEY SMELL BREAD — MOVE FAST" banner; same 10-goose clear.
- High stakes: Turf Respect meter (whiff −8%, escaped goose −15%, round clear +40%; 0% ends the run), −250 whiff penalty, streak multiplier 2x→10x (gold tracer at max).
- Power-ups: winged golden bread drops (Scatter Honk, Slow-Mo Freeze, Shell Fever).
- Progression: localStorage rank unlocks; music preference persisted.

## Brand personality & voice

- Street/hood attitude on geese. Heckler's signature taunt "YOU ARE BITCH MADE!" fires ~half his taunts; other trash-talk variants kept in rotation.
- Copy: "Turf cleared", "The block turned on you" (Respect fail), "BOSS DOWN", "STAGE CLEARED". All-caps headings/ranks; gold highlights rank-ups and max-heat states.

## Visual design & UX direction

- React + Canvas architecture: scene painter, goose renderer, engine sim, React UI screens/HUD, save/ranks and Web Audio modules.
- Cartoon style: thick dark outlines (#1A1633); geese in tracksuits, snapbacks, bucket hats, shades, gold chains; middle-finger wing taunt on dodge; taunts as bold yellow comic speech bubbles. Bruiser drawn as big armored goose with gold bounty glow.
- Stage themes (THEMES map in scene.js), each with its own palette: The Pond (dusk), Downtown Rooftops (night-city), Sunset Yard (pink-gold dusk), Golden Docks (pale dawn).
- Bottom HUD: 3 bread shells, 10-goose tracker, reload/Respect bar, stage label; hidden on title screen.
- UI screens (title, guide, pause, round summary, game over) via shared `.on`-class toggle pattern; auto-focus first button; pause on Escape/P/tab hide; responsive sizing.
- Accessibility: `aria-hidden` decorative SVGs; `scope="row"` on table rows.
- Animated crosshair (ported from user's TS): rotating dashed tactical ring, four directional ticks, center pip, glow aura at ≥3.5x or fever, white hit ring, sin-wave shake on whiff/parry, recoil kick, multiplier badge below reticle. Tick outlines #090d16 for contrast.
- Crosshair rank styles: Porch Duckling default gold, Alley Honker neon (teal/amber), Park Enforcer gold-chain, Pond Kingpin golden shell (larger ring during fever, bigger kill rings), Certified Gangta Goose diamond grill; ≥10x streak overrides with hot-pink/yellow heat palette.
- Mobile aim aid: on touch shots the reticle draws ~18px above the touch point so thumbs don't block the target.

## Decisions, constraints & rationale

- Vanilla single-HTML → React + Canvas per explicit request; Canvas renders, React handles UI/screens.
- No backend; localStorage persistence only — no sensitive data stored.
- Risk/reward: hits refund a shell; misses reload, reset combo, −250, drain Respect.
- Signature taunt weighted (~50%) rather than exclusive per user request; open offer to lock it as sole line.
- Graceful quit banks uncounted points; `goTitle`-style reset clears entities cleanly (Bruiser included).
- Stage system: 4 stages × 5 rounds = 20-round campaign via `pickType(round)` in types.js (per-stage enemy mixes, faster flock up to ~24%), stage bosses (incl. Mama Crumbs at round 15), stage-aware theme rebuild in `nextRound` (fixed timing bug from rebuild in `endRound`). Campaign arc: stages → bounty rounds every 3 → rush rounds sprinkled → stage boss every 5th. Hand-authored waves deferred; linear survival unlock.
- Bruiser implemented with its own timer/state in engine; watch for duplicate-spawn/duplicate-update bugs when patching boss-round logic (hit both during this pass).
- Crosshair provided by user as TypeScript; ported to JS module wired into engine. Old static reticle still used for golden tracer/muzzle-burst effects. Crosshair sizes intentionally fixed pixels (not screen-scaled).
- Rank perk text reworded: no longer promises "Sunset Turf stage" unlock; Pond Kingpin perk now correctly describes golden shell reticle + bigger kill rings.
- Codebase map: `types.js` `pickType(round)`; `scene.js` `THEMES` map, one shared layout (`skyBot`, `wallTop`, `reedTop`, `spawnY`); rank change triggers `rankIdx >= 3` sunset rebuild; crosshair module exports `createCrosshair`, `triggerCrosshairShot`, `updateCrosshair`, `drawCrosshair`, `getReticlePalette`.

## Open questions & assumptions

- Tunable dials: Respect drain rates, multiplier curve, `RANKS` thresholds, enemy roster, Bruiser crossing speed (one-line tweak — user asked to report if catchable on phone), rush-round respawn pacing.
- Whether signature taunt becomes heckler's exclusive line — awaiting user decision.
- Fixed-pixel crosshair sizing unverified on small phones — may feel oversized; pending visual check.
- Clear-threshold scaling curve and overall pacing/difficulty untested on real touch devices, especially stage 2.
- Mini-boss/bounty frequency (every 3) and rush chance (25%) are first-pass values; may need tuning after playtest.