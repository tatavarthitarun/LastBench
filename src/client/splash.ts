import { requestExpandedMode } from '@devvit/web/client';
import { dayNumber } from '../shared/day.ts';
import type { TodayResponse } from '../shared/api.ts';
import { CLASSROOMS, pickClassroom } from './classrooms.ts';

const el = (id: string) => document.getElementById(id) as HTMLElement;

// The whole cover opens the game (the button inside it too: its click bubbles up here).
let opening = false;
document.body.addEventListener('click', (e) => {
  if (opening) return;
  opening = true;
  window.setTimeout(() => (opening = false), 800);
  requestExpandedMode(e, 'game');
});

/**
 * What game.html loads first, as built by Vite (entry names are not hashed in this app, see
 * dist/client). Fetching them here, quietly, means tapping "play" finds them in the cache.
 */
export const GAME_FILES = [
  '/game.js',
  '/game.css',
  '/fonts/Caveat.woff2',
  '/fonts/CrimsonPro.woff2',
] as const;

let warmed = false;
/** Fetch the game's files at low priority. Prefetch links where supported, else fetch(). */
function warmGame(): void {
  if (warmed) return;
  warmed = true;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return;
  const probe = document.createElement('link');
  const prefetch = probe.relList?.supports?.('prefetch') ?? false;
  for (const href of GAME_FILES) {
    if (prefetch) {
      const l = document.createElement('link');
      l.rel = 'prefetch';
      l.href = href;
      // the game loads its module and fonts in CORS mode; match it so the entry is reused
      l.crossOrigin = 'anonymous';
      document.head.appendChild(l);
    } else {
      void fetch(href, { priority: 'low', credentials: 'same-origin' }).catch(() => {});
    }
  }
}

/** After the cover has painted and the page is idle, and a moment more (fast scrolling past). */
function warmWhenIdle(): void {
  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
  };
  const go = () =>
    window.setTimeout(() => {
      if (typeof w.requestIdleCallback === 'function')
        w.requestIdleCallback(warmGame, { timeout: 2000 });
      else warmGame();
    }, 1200);
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
  // a finger on the cover is a strong hint: start at once
  document.body.addEventListener('pointerdown', warmGame, { once: true });
}
warmWhenIdle();

async function fetchToday(): Promise<TodayResponse | null> {
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), 2500);
  try {
    const res = await fetch('/api/today', { signal: ctl.signal });
    if (!res.ok) return null;
    return (await res.json()) as TodayResponse;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function show(today: TodayResponse | null): void {
  const day = today?.day ?? dayNumber(Date.now());
  const room = pickClassroom(
    window.location.search,
    today?.classroom ?? null,
    day
  );
  const name = today?.username;
  el('name').textContent = name && name !== 'anonymous' ? name : '';
  el('today').textContent = `${room.country} · Day ${day}`;
  el('flag').textContent = room.flag;
  const streak = today?.me.streak ?? 0;
  const star = el('streak');
  star.hidden = streak <= 0;
  if (streak > 0) {
    el('streak-n').textContent = String(streak);
    star.setAttribute('aria-label', `${streak}-day streak`);
    star.title = `${streak}-day streak`;
  }
}

// Show the local answer at once, then upgrade it when the server replies.
show(null);
void fetchToday().then((t) => {
  if (t && CLASSROOMS[t.classroom]) show(t);
});
