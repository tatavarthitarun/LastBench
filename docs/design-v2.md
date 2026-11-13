# Design v2 — "the back of maths class"

Decided 2026-11-12 after playtest feedback: v1 looked too basic and the shadow read as a ghost.
Skills consulted: frontend-design, game-designer (audit areas and effects only, not its
loud "viral" style), emil-design-eng / animate (motion restraint).

## One idea
You are looking down at your own desk during maths. Everything is a real object a child had:
an exercise book, pens, an eraser, a ruler, a sticker. Warm, tactile, a little messy. Funny,
never scary. The one memorable thing: the cartoon teacher peeking in from the side.

## Colour tokens
| Token | Hex | Role |
|---|---|---|
| desk | #7A4A2A | wood base (per-country shift ±8% lightness) |
| desk-grain | #5E3820 | grain lines, 6–10 long wavy strokes, alpha .35 |
| desk-hi | #9A6239 | grain highlight strokes, alpha .25 |
| paper | #F7F2E4 | page |
| paper-edge | #E6DCC4 | page-stack edges, gutter |
| rule | #C9D6E8 | ruled lines (in, uk, ng, au, br) |
| margin | #E3A1A1 | red margin line (us, uk, au) |
| grid | #BFD8C8 | squared paper (jp) |
| print | #8C9099 | textbook print, faint |
| graphite | #4A4A4A | pencil marks, tally, aim line |
| ballpoint | #1F3F99 | your pen |
| rival | #C0392B | rival pens |
| highlighter | #F5D547 | the one main action per screen |
| teacher-red | #D0312D | marks, stamps, "caught" |
| star | #E8B634 | streak star sticker |

## Type (shipped in public/fonts as WOFF2 subsets, OFL; full fonts in tools/fonts, `npm run fonts` re-cuts them)
- Caveat (handwriting): 20 / 26 / 40, weight 500–700. Doodles, tally, labels, marks, buttons.
- Crimson Pro (print): 14 / 18 / 28, weight 400/600. Textbook text only.
- Japanese: system font ("Hiragino Sans", "Noto Sans JP").

## Desk (360×640 world)
- Wood desk with grain. Masking-tape strip at top holding the place/year line in Caveat.
- Open exercise book, rotated -1.5°, soft drop shadow (offset 3,6, blur, alpha .25),
  gutter shadow on the left edge, 3 thin page-stack lines on right and bottom edges.
- Props cropped by the screen edges (never on the play area): ruler along the top,
  eraser + pencil shavings bottom-left, and one country item:
  in compass tin, us yellow pencil, jp eraser with paper sleeve, uk protractor,
  br pencil case zip, ng set square, au apple.

## Pens
Barrel with a light-to-dark gradient across its width, a thin transparent window showing the
ink refill, cap with clip, cone tip, and a soft shadow down-right. Yours blue, rivals red.

## Motion (Emil rules: ease-out cubic-bezier(.23,1,.32,1), UI 150–300 ms, no motion on
## repeated actions beyond feedback, reduced-motion = fades only)
- Opening, once: book slides up and settles (300 ms), pens drop in with small settle (200 ms
  stagger 60 ms). Nothing else moves on its own.
- Aim: dotted pencil line backwards from the pen + a pencil power arc around the pen that
  fills as you pull; the arc turns highlighter yellow at full power.
- Hit: 50 ms hit-freeze, 4 graphite flecks, a tiny handwritten "tak!" that rises 10 px and
  fades (250 ms). No screen shake except 2 px when a pen leaves the page.
- Pen off page: rotates and shrinks off the edge (300 ms), small pencil "plop" doodle on desk.
- Result: test-paper slip slides up from the bottom (280 ms), held by a paperclip.

## First round help
- Bottom of the screen, in handwriting with a dark shadow: today's goal naming the actual
  pieces ("Knock both erasers off the page", 22 px, shrinks to fit) and under it how to flick
  ("Pull back on your blue pen and let go", 18 px). Both fade (250 ms) after the first flick.
- A soft ink-blue glow and pencil ring pulse round your pen until the first flick.
- Until a player's first ever flick: a cartoon hand in the teachers' style (ink outline 2.5,
  flat neutral skin, white cuff) shows the flick: moves to the pen, presses, pulls back with
  the real aim drawing, lets go while a faint ghost pen slides off; 3.5 s loop. Display only.
  Any touch hides it at once; it returns after 4 s idle. Reduced motion: a still hand holding
  the pull, an arrow for the drag, and the aim it makes.

## Teacher (replaces the shadow)
A flat cartoon, ink outline 2.5 px, warm flat fills, big round glasses. Peeks in from the right
screen edge over the desk. Friendly and comic.
- warning (1 s): only the top of the head and eyes rise from the right edge; "Footsteps…" in
  Caveat at the bottom.
- over: head and shoulders lean in, glasses glint once, eyes look at your pen, speech bubble
  with the classroom's line ("Eyes on the board!"). Covers at most the right 35% of the page,
  never the pens' readability.
- Per classroom look, kept neutral and kind: in Sir (moustache, side parting), us teacher
  (short hair, cardigan), jp sensei (tie, neat hair), uk Miss (bun), br professora (curly hair),
  ng Teacher (short hair, glasses), au Miss (ponytail). No caricature of ethnicity.
- Caught: the head shakes once, red "See me" stamp on the result slip.

## Result slip
Test-paper slip: name line in handwriting, red ticks next to each knocked-out pen, a round red
grade stamp ("Well done" / "See me" / "Caught!"), streak as a gold star sticker with the number.
Actions: "Post my result" = handwritten text on a highlighter swipe (the one yellow);
"Board" and "Play again" = underlined pencil text.

## Board
"Class register": lined paper, roll numbers, names in handwriting, streak as small stars ×N.

## Feed cover (HTML splash)
Exercise book wrapped in brown paper, a white name-label sticker with blue border:
"Name: ____  Class: ____  Subject: Maths", filled in Caveat with "Day 365" and the
classroom; flag as a small sticker; streak as a gold star sticker; one line saying what it is
("Flick your pen. Knock the others off the page. Don't get caught."); a big "Tap to play" on a
highlighter swipe with a slow ease-out pulse (none under reduced motion). The whole cover is
tappable. Once painted and idle it quietly prefetches the game's script, CSS and fonts.

## Pass criteria
Nothing clipped at 360 wide; pens readable over everything; one yellow per screen; text ≥ 18 px
(print ≥ 14 px); teacher reads as funny in a 1-second glance; reduced motion respected.
