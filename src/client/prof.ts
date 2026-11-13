/**
 * Boot timing, for tuning load speed. Always records (it is a few numbers); `?prof=1`
 * also prints the table to the console. Times are ms since navigation start.
 */
type Row = { name: string; at: number; ms: number | null };
const rows: Row[] = [];

declare global {
  interface Window {
    __lbProf?: Row[];
  }
}

/** Run `fn` and record how long it took. */
export function timed<T>(name: string, fn: () => T): T {
  const t = performance.now();
  const r = fn();
  rows.push({
    name,
    at: Math.round(t),
    ms: +(performance.now() - t).toFixed(1),
  });
  return r;
}

/** Record a duration measured elsewhere (for async steps). */
export function record(name: string, since: number): void {
  rows.push({
    name,
    at: Math.round(since),
    ms: +(performance.now() - since).toFixed(1),
  });
}

/** Note a moment (no duration). */
export function mark(name: string): void {
  rows.push({ name, at: Math.round(performance.now()), ms: null });
}

export function profReport(): void {
  window.__lbProf = rows;
  if (new URLSearchParams(window.location.search).has('prof'))
    console.table(rows);
}
