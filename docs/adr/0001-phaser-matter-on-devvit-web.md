# ADR 0001: Phaser 4 with Matter physics, on Reddit's Phaser template

Date: 2026-11-12. Status: accepted.

## Context
The game is top-down flick physics with long pieces (pens) that must spin, plus a desk edge
to fall from. It runs in a Reddit post on phone and desktop. The hackathon requires Devvit Web.

## Options
1. **Reddit's Phaser template, Matter physics** (chosen). Matter ships inside Phaser 4.2.1
   (checked in `node_modules/phaser/src/physics/matter-js`). Rotating rigid bodies, friction and
   restitution are built in. The template already wires splash + expanded game, Hono and Redis.
2. React template with hand-written circle physics. Smaller bundle, and the mock in the study
   page already works this way. But pens cannot be long or spin, which is the heart of pen fight.

## Decision
Option 1. Run physics at a fixed step so the same flick gives the same result on every device.

## Consequences
- Bigger bundle than option 2: keep Phaser out of `splash.html`.
- The daily generator and win rules stay in `src/shared/` as plain TypeScript, with no Phaser
  import, so they can be unit-tested and reused by a solver script.
- Shortcut accepted for v1: the server sanity-checks results but does not replay physics.
