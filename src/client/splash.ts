import { requestExpandedMode } from '@devvit/web/client';
import { dayNumber } from '../shared/day.ts';
import type { TodayResponse } from '../shared/api.ts';
import { CLASSROOMS, pickClassroom } from './classrooms.ts';

const el = (id: string) => document.getElementById(id) as HTMLElement;
const startButton = el('start-button') as HTMLButtonElement;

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
