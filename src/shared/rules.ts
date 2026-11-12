export type Outcome = 'playing' | 'won' | 'lost';

export type Rect = { x: number; y: number; w: number; h: number };

export type RuleState = {
  myOnBook: boolean;
  rivalsOnBook: number;
  flicksLeft: number;
  /** The teacher saw you flick while her shadow was on the page. */
  caught: boolean;
};

export function judge(state: RuleState): Outcome {
  if (state.caught) return 'lost';
  if (!state.myOnBook) return 'lost';
  if (state.rivalsOnBook === 0) return 'won';
  if (state.flicksLeft === 0) return 'lost';
  return 'playing';
}

/** A piece is on the book while its centre point is inside the page rectangle. */
export function isOnBook(x: number, y: number, page: Rect): boolean {
  return (
    x >= page.x && x <= page.x + page.w && y >= page.y && y <= page.y + page.h
  );
}
