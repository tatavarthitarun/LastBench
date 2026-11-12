import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import { classroomFor, dayNumber, FLAGS } from '../../shared/day.ts';
import {
  applyWin,
  currentStreak,
  EMPTY_STREAK,
  type StreakState,
} from '../../shared/streak.ts';
import type {
  BoardResponse,
  BoardRow,
  ErrorResponse,
  Me,
  ResultRequest,
  ResultResponse,
  ShareResponse,
  TodayResponse,
} from '../../shared/api.ts';

export const api = new Hono();

// One sorted set per day of winners. Only today's and yesterday's winners can
// have a live streak, so the board reads just those two: stale streaks never
// crowd out active players.
const boardKey = (day: number) => `board:${day}`;
const BOARD_TTL_S = 3 * 86400;
const BOARD_FETCH = 50;
const BOARD_SHOW = 10;
const TWO_DAYS_MS = 2 * 86400000;

type Stored = { state: StreakState; username: string };

const userKey = (userId: string) => `user:${userId}`;

function err(message: string): ErrorResponse {
  return { status: 'error', message };
}

async function loadUser(userId: string): Promise<Stored> {
  const h = await redis.hGetAll(userKey(userId));
  const last = h['lastWonDay'];
  return {
    username: h['username'] ?? 'anonymous',
    state: {
      lastWonDay: last === undefined || last === '' ? null : Number(last),
      streak: Number(h['streak'] ?? 0),
      best: Number(h['best'] ?? 0),
      bestReachedAt: Number(h['bestReachedAt'] ?? 0),
    },
  };
}

async function saveUser(userId: string, s: Stored): Promise<void> {
  await redis.hSet(userKey(userId), {
    username: s.username,
    lastWonDay: String(s.state.lastWonDay ?? ''),
    streak: String(s.state.streak),
    best: String(s.state.best),
    bestReachedAt: String(s.state.bestReachedAt),
  });
}

function meFrom(state: StreakState, today: number): Me {
  return {
    streak: currentStreak(state, today),
    best: state.best,
    wonToday: state.lastWonDay === today,
  };
}

api.get('/today', async (c) => {
  const day = dayNumber(Date.now());
  const userId = context.userId;
  const base = { day, classroom: classroomFor(day) };
  if (!userId) {
    return c.json<TodayResponse>({
      ...base,
      username: 'anonymous',
      me: meFrom(EMPTY_STREAK, day),
    });
  }
  const [stored, name] = await Promise.all([
    loadUser(userId),
    reddit.getCurrentUsername(),
  ]);
  return c.json<TodayResponse>({
    ...base,
    username: name ?? stored.username,
    me: meFrom(stored.state, day),
  });
});

api.post('/result', async (c) => {
  const body = await c.req.json<ResultRequest>();
  const today = dayNumber(Date.now());
  if (body.day !== today) return c.json(err('Wrong day'), 400);

  const userId = context.userId;
  if (!userId) {
    return c.json<ResultResponse>({
      ok: true,
      me: meFrom(EMPTY_STREAK, today),
    });
  }
  const stored = await loadUser(userId);
  if (!body.won) {
    return c.json<ResultResponse>({
      ok: true,
      me: meFrom(stored.state, today),
    });
  }

  // shortcut: the client's `won` is trusted (no replay validation), upgrade if cheating appears
  const name = (await reddit.getCurrentUsername()) ?? stored.username;
  const next: Stored = {
    username: name,
    state: applyWin(stored.state, today, Date.now()),
  };
  await saveUser(userId, next);
  await redis.zAdd(boardKey(today), {
    member: userId,
    score: next.state.streak,
  });
  await redis.expire(boardKey(today), BOARD_TTL_S);
  return c.json<ResultResponse>({ ok: true, me: meFrom(next.state, today) });
});

function rankRows(
  rows: { id: string; name: string; state: StreakState; streak: number }[]
) {
  return rows
    .filter((r) => r.streak > 0)
    .sort(
      (a, b) =>
        b.streak - a.streak ||
        b.state.best - a.state.best ||
        a.state.bestReachedAt - b.state.bestReachedAt
    );
}

api.get('/board', async (c) => {
  const today = dayNumber(Date.now());
  const fetchDay = (d: number) =>
    redis.zRange(boardKey(d), 0, BOARD_FETCH - 1, {
      by: 'rank',
      reverse: true,
    });
  const [todays, yesterdays] = await Promise.all([
    fetchDay(today),
    fetchDay(today - 1),
  ]);
  const ids = [...new Set([...todays, ...yesterdays].map((e) => e.member))];
  const entries = ids.map((member) => ({ member }));
  const loaded = await Promise.all(
    entries.map(async (e) => {
      const s = await loadUser(e.member);
      return {
        id: e.member,
        name: s.username,
        state: s.state,
        streak: currentStreak(s.state, today),
      };
    })
  );
  const sorted = rankRows(loaded);
  const toRow = (r: (typeof sorted)[number], i: number): BoardRow => ({
    rank: i + 1,
    name: r.name,
    streak: r.streak,
  });
  const top = sorted.slice(0, BOARD_SHOW).map(toRow);

  let me: BoardRow | null = null;
  const userId = context.userId;
  if (userId && !sorted.slice(0, BOARD_SHOW).some((r) => r.id === userId)) {
    const idx = sorted.findIndex((r) => r.id === userId);
    if (idx >= 0) {
      const r = sorted[idx];
      if (r) me = toRow(r, idx);
    } else {
      const s = await loadUser(userId);
      const streak = currentStreak(s.state, today);
      // shortcut: outside the fetched window the rank is a lower bound; fine until >50 daily winners
      if (streak > 0)
        me = { rank: sorted.length + 1, name: s.username, streak };
    }
  }
  return c.json<BoardResponse>({ top, me });
});

api.post('/share', async (c) => {
  const userId = context.userId;
  if (!userId) return c.json(err('Log in to post your result'), 401);
  const postId = context.postId;
  if (!postId) return c.json(err('No post to comment on'), 400);

  const today = dayNumber(Date.now());
  const claimed = await redis.set(`share:${today}:${userId}`, '1', {
    nx: true,
    expiration: new Date(Date.now() + TWO_DAYS_MS),
  });
  if (!claimed) return c.json(err('You already posted today'), 409);

  const stored = await loadUser(userId);
  const won = stored.state.lastWonDay === today;
  const text = `Last Bench #${today} ${FLAGS[classroomFor(today)]} ${won ? 'won' : 'played'}`;
  try {
    await reddit.submitComment({ id: postId, text, runAs: 'USER' });
  } catch (e) {
    console.error(`Share failed: ${e}`);
    await redis.del(`share:${today}:${userId}`);
    return c.json(err('Could not post the comment'), 500);
  }
  return c.json<ShareResponse>({ ok: true, text });
});
