import type { ClassroomId } from './day.ts';

export type Me = {
  streak: number;
  best: number;
  wonToday: boolean;
};

export type TodayResponse = {
  day: number;
  classroom: ClassroomId;
  username: string;
  me: Me;
};

export type ResultRequest = { day: number; won: boolean };
export type ResultResponse = { ok: true; me: Me };

export type BoardRow = { rank: number; name: string; streak: number };
export type BoardResponse = {
  top: BoardRow[];
  me: BoardRow | null;
};

export type ShareResponse = { ok: true; text: string };
export type ErrorResponse = { status: 'error'; message: string };
