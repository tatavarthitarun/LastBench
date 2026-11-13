import type {
  BoardResponse,
  ErrorResponse,
  ResultResponse,
  ShareResponse,
  TodayResponse,
} from '../shared/api.ts';

const TIMEOUT_MS = 5000;

export type Reply<T> = { ok: true; data: T } | { ok: false; message: string };

async function call<T>(
  path: string,
  method: 'GET' | 'POST',
  body?: unknown
): Promise<Reply<T>> {
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const init: RequestInit = { method, signal: ctl.signal };
    if (body !== undefined) {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(body);
    }
    const res = await fetch(path, init);
    const json: T & Partial<ErrorResponse> = await res.json();
    if (!res.ok) {
      return { ok: false, message: json.message ?? 'Something went wrong' };
    }
    return { ok: true, data: json };
  } catch {
    return { ok: false, message: 'Could not reach the server' };
  } finally {
    window.clearTimeout(timer);
  }
}

export const fetchToday = () => call<TodayResponse>('/api/today', 'GET');

let todayP: Promise<Reply<TodayResponse>> | null = null;
/** The first /api/today call, started as early as possible and shared. */
export function todayOnce(): Promise<Reply<TodayResponse>> {
  todayP ??= fetchToday();
  return todayP;
}
export const postResult = (day: number, won: boolean) =>
  call<ResultResponse>('/api/result', 'POST', { day, won });
export const fetchBoard = () => call<BoardResponse>('/api/board', 'GET');
export const postShare = () => call<ShareResponse>('/api/share', 'POST');
