import { requestExpandedMode } from '@devvit/web/client';
import { dayNumber } from '../shared/day.ts';
import type { TodayResponse } from '../shared/api.ts';
import { CLASSROOMS, pickClassroom } from './classrooms.ts';

const startButton = document.getElementById(
  'start-button'
) as HTMLButtonElement;
const todayEl = document.getElementById('today') as HTMLElement;
const dayEl = document.getElementById('day') as HTMLElement;
const streakEl = document.getElementById('streak') as HTMLElement;

startButton.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});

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
  const root = document.documentElement.style;
  root.setProperty('--cover', room.cover);
  root.setProperty('--spine', room.spine);
  root.setProperty('--desk', room.desk);
  todayEl.textContent = `Today: ${room.country} classroom ${room.flag}`;
  dayEl.textContent = `Day ${day}`;
  const streak = today?.me.streak ?? 0;
  streakEl.hidden = streak <= 0;
  if (streak > 0) streakEl.textContent = `Your streak ${streak}`;
}

// Show the local answer at once, then upgrade it when the server replies.
show(null);
void fetchToday().then((t) => {
  if (t && CLASSROOMS[t.classroom]) show(t);
});
