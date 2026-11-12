import { mulberry32 } from './rng.ts';

/** One walk of the teacher past the desk. Times are ms after the first flick settles. */
export type Pass = { startMs: number; warnMs: number; crossMs: number };
export type Phase = 'away' | 'warning' | 'over';

export const WARN_MS = 1000;
export const GAP_MIN_MS = 4000;
export const GAP_MAX_MS = 8000;
export const CROSS_MIN_MS = 2200;
export const CROSS_MAX_MS = 3200;
export const COVER_MS = 120000;

/**
 * The teacher's rounds for a day. Same day, same rounds. `startMs` is when the warning
 * begins; the shadow is over the page from `startMs + warnMs` for `crossMs`.
 */
export function teacherSchedule(day: number): Pass[] {
  const rng = mulberry32(day * 7919 + 104729);
  const passes: Pass[] = [];
  let t = 0;
  for (;;) {
    t += GAP_MIN_MS + Math.floor(rng() * (GAP_MAX_MS - GAP_MIN_MS + 1));
    if (t > COVER_MS) break;
    const crossMs =
      CROSS_MIN_MS + Math.floor(rng() * (CROSS_MAX_MS - CROSS_MIN_MS + 1));
    passes.push({ startMs: t, warnMs: WARN_MS, crossMs });
    t += WARN_MS + crossMs;
  }
  return passes;
}

export function phaseAt(schedule: Pass[], tMs: number): Phase {
  for (const p of schedule) {
    if (tMs >= p.startMs && tMs < p.startMs + p.warnMs) return 'warning';
    const overStart = p.startMs + p.warnMs;
    if (tMs >= overStart && tMs < overStart + p.crossMs) return 'over';
  }
  return 'away';
}
