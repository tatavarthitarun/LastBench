# Last Bench

Daily flick game for Reddit: the games we played at the back of maths class, on a maths
textbook page from a different country each day. Entry for Reddit's Daily Games Hackathon
(submit 7 Dec 2026, hard deadline 9 Dec 2026 07:30 IST).

@AGENTS.md

## Commands
- Dev (live on Reddit, needs `npm run login` once): `npm run dev`
- Build: `npm run build`
- Test: `npm run test:unit` (unit) and `npm run test:types` (types)
- Lint: `npm run lint`
- Upload a version: `npm run deploy`
- Never run `npm run launch`: it submits the app for publishing, which the hackathon asks us not to do.

## Layout
- `src/client/` — web view. `splash.html` is the inline post (keep it light), `game.html` is the expanded game (Phaser 4 + Matter).
- `src/server/` — Hono server on Devvit. Redis and Reddit API via `@devvit/web/server`. Public routes start with `/api/`.
- `src/shared/` — types and pure logic used by both sides: the daily generator and rules live here so they can be unit-tested with plain Node.
- `devvit.json` — app config: entry points, menu items, triggers, scheduler.
- `docs/` — `design.md` (look), `adr/` (decisions), `testing.md` (test floor), `devvit-template-AGENTS.md` (Reddit's own platform notes for agents; read before touching client/server APIs).

## Conventions
- No outside requests from the client, no web fonts, no brand names or logos (Devvit rules).
- Streaks and scores go in Redis, never localStorage (wiped on every app update).
- Posting a comment is always its own button, never a side effect of play.
- Textbook pages are written by us in each country's style. Never copy a real textbook.
- Each classroom page is checked by Claude for language, money, units and textbook style (confidence noted per page), then shown to locals in that country's subreddit for feedback before submission.

## Traps
- Template docs mention Express and tRPC; this repo actually uses Hono with plain routes.
- Node 24 or newer is required (`.nvmrc`).

## Decisions
Architecture decisions live in `docs/adr/`. Read the relevant one before changing that area.
