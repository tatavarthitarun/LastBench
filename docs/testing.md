# Testing

Seams confirmed 2026-11-12 (all five).

## Seams

| Seam | What it catches | What it misses |
|---|---|---|
| `src/shared/level.ts` `makeLevel(day)` | Same day gives a different desk; pieces placed off the page or overlapping; generator hangs | Whether the desk is fun or winnable |
| `src/shared/rules.ts` `judge()` and `isOnBook()` | Wrong win or loss, for example winning when your own pen also fell | Physics bugs that put pieces in the wrong place |
| Solver script (`tools/solver`, later) | Days that cannot be won with 3 flicks | Days that are winnable but no fun |
| Server routes `/api/*` (later, with a fake Redis) | Double scoring, streak not counting up or not resetting, wrong day | Real Reddit and Redis behaviour |
| By hand on phone and desktop | How the flick feels, layout, readability, speed | Anything not tried |

## Floor
- `npm run test:unit`, `npm run test:types` and `npm run lint` pass.
- No new lint or type suppressions.
- Every day in the next 30 is winnable by the solver (once it exists).
- Test cases PF-01 to PF-12, LB-01 to LB-10 from the study page are checked by hand before submitting.

## Commands
- Unit: `npm run test:unit`
- Types: `npm run test:types`
- Lint: `npm run lint`

## URL test seams (client, dev only)
- `?day=N` plays day N offline (never saves). `?room=xx` picks the classroom.
- `?noteacher=1` switches the teacher off; `?teacherphase=over|warning` pins their phase.
- `?slip=won|lost|caught` shows that result slip at once, for screenshots. It never saves a
  result and its "Post my result" does nothing.
- `?slowmo=N` slows the display tweens (opening, hit "tak!", slip) N times, for looking at
  motion frames. The physics is not slowed. `?prof=1` prints the boot timing table, warns in the console
  when a texture fails to paint (rows starting `FAILED`), and notes which teacher poses
  existed at the moment of a caught flick.
- `?tutorial=1` always shows the first-flick hand, even after you have flicked before. Without
  it the hand shows until your first flick, then never again (`lastbench.tutorialDone` in
  localStorage; if storage is blocked, once per visit). Combine with `?slowmo=4` to look at
  the frames, and with reduced motion to see the still hand and arrow.

## Fonts
- `public/fonts/*.woff2` are cut down to the characters in `src/` (plus a fixed list of money,
  maths and quote symbols) by `npm run fonts` (needs `pyftsubset` from fonttools + brotli;
  set `PYFTSUBSET` to its path if it is not on `PATH`). Full fonts stay in `tools/fonts/`.
- `src/shared/glyphs.test.ts` fails when text in `src/` uses a character the full font has but
  the cut one lacks: run `npm run fonts` again. Japanese and emoji are left to system fonts.
