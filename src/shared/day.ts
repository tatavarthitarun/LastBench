const MS_PER_DAY = 86400000;
/** Day 1 of the game, in whole days since the Unix epoch (UTC). */
const DAY_ONE_OFFSET = 20404;

export type ClassroomId = 'in' | 'us' | 'jp' | 'uk' | 'br' | 'ng' | 'au';

/** Indexed by UTC weekday: 0 is Sunday. */
const BY_WEEKDAY: ClassroomId[] = ['au', 'in', 'us', 'jp', 'uk', 'br', 'ng'];

export const FLAGS: Record<ClassroomId, string> = {
  in: '🇮🇳',
  us: '🇺🇸',
  jp: '🇯🇵',
  uk: '🇬🇧',
  br: '🇧🇷',
  ng: '🇳🇬',
  au: '🇦🇺',
};

export function dayNumber(nowMs: number): number {
  return Math.max(1, Math.floor(nowMs / MS_PER_DAY) - DAY_ONE_OFFSET);
}

export function classroomFor(day: number): ClassroomId {
  const daysSinceEpoch = day + DAY_ONE_OFFSET;
  // 1 Jan 1970 was a Thursday (4)
  const weekday = (((daysSinceEpoch + 4) % 7) + 7) % 7;
  return BY_WEEKDAY[weekday] ?? 'in';
}
