export type StreakState = {
  lastWonDay: number | null;
  streak: number;
  best: number;
  bestReachedAt: number;
};

export const EMPTY_STREAK: StreakState = {
  lastWonDay: null,
  streak: 0,
  best: 0,
  bestReachedAt: 0,
};

export function applyWin(
  state: StreakState,
  day: number,
  nowMs: number
): StreakState {
  if (state.lastWonDay === day) return state;
  const streak = state.lastWonDay === day - 1 ? state.streak + 1 : 1;
  const improved = streak > state.best;
  return {
    lastWonDay: day,
    streak,
    best: improved ? streak : state.best,
    bestReachedAt: improved ? nowMs : state.bestReachedAt,
  };
}

/** A missed day resets the streak. Losses are never stored (tries are unlimited). */
export function currentStreak(state: StreakState, today: number): number {
  if (state.lastWonDay === null) return 0;
  return state.lastWonDay >= today - 1 ? state.streak : 0;
}
