# Design

## The idea in one look
An open maths textbook on a school desk. Printed sums, faint. Your pencil doodles and tally
marks on top. Game pieces lying on the page. The teacher is a shadow.

## Colours
| Role | Hex | Used for |
|---|---|---|
| Print grey | #A3A8B0 | Textbook print under the game. Always faint. |
| Page | #F6F3EA | Textbook paper. Tint may shift slightly per country. |
| Pencil | #555555 | Player's doodles, tally marks for flicks left |
| Ballpoint blue | #1B3A8C | Your piece, aim line |
| Teacher's red | #CF2E2E | Result card marks only |
| Highlighter yellow | #F2D46B | The one main action per screen |
Desk colour and piece colours change with the classroom.

## Type
- Textbook print: a serif shipped with the app (licence to confirm). System serif until then.
- Handwriting: one handwriting face shipped with the app (licence to confirm). Minimum size 18.
- No web fonts: the client cannot call outside sites.

## Principles
1. Everything on screen is something a child had on a desk, or print or handwriting on paper. No app-looking buttons during play.
2. Print stays faint so pieces always read clearly on top of it.
3. Yellow means "do this", once per screen. Red appears only when the teacher marks your work.

## Screens
- Splash (inline in feed): closed textbook cover with today's place and year, one yellow "Open the book" action.
- Game (expanded): layout D from `first-screens.html` in the LifeOS research folder.
- Result card: your test paper, marked in red pen, one yellow action to comment.

## Pass criteria for screenshots
Nothing clipped at phone width. Pieces readable over print. One clear action. Text 18+.
