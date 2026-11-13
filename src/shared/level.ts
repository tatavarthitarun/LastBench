import { mulberry32 } from './rng.ts';
import {
  RIVAL_BODY,
  RIVAL_COUNT,
  rivalMix,
  STRIKER,
  type PieceKind,
} from './pieces.ts';

export const WORLD_W = 360;
export const WORLD_H = 640;

export type PieceSpec = {
  id: string;
  owner: 'me' | 'rival';
  kind: PieceKind;
  x: number;
  y: number;
  angle: number;
  w: number;
  h: number;
};

export type Level = {
  day: number;
  classroom: { id: 'in'; place: string; subject: string; game: string };
  page: { x: number; y: number; w: number; h: number };
  pieces: PieceSpec[];
};

const PAGE = { x: 20, y: 70, w: 320, h: 520 };
const EDGE_MARGIN = 30;
const MIN_APART = 70;
const MAX_TRIES = 500;

type Pt = { x: number; y: number };

function farEnough(p: Pt, others: Pt[]): boolean {
  return others.every((o) => Math.hypot(o.x - p.x, o.y - p.y) >= MIN_APART);
}

export function makeLevel(day: number): Level {
  const rng = mulberry32(day * 9973 + 7);
  const mine: Pt = { x: PAGE.x + PAGE.w / 2, y: PAGE.y + PAGE.h - 80 };
  const myAngle = (rng() * 2 - 1) * 0.6;

  const minX = PAGE.x + EDGE_MARGIN;
  const maxX = PAGE.x + PAGE.w - EDGE_MARGIN;
  const minY = PAGE.y + EDGE_MARGIN;
  const maxY = PAGE.y + PAGE.h * 0.55;

  const rivals: Pt[] = [];
  const angles: number[] = [];
  let tries = 0;
  while (rivals.length < RIVAL_COUNT && tries < MAX_TRIES) {
    tries++;
    // bias rivals toward a side edge so a good hit can push them off
    const side = rng() < 0.5;
    const off = 25 + rng() * 60; // not hugging the edge, or your pen follows it off
    const p = {
      x: side ? minX + off : maxX - off,
      y: minY + 60 + rng() * (maxY - minY - 60),
    };
    if (!farEnough(p, [mine, ...rivals])) continue;
    rivals.push(p);
    angles.push(rng() * Math.PI);
  }
  if (rivals.length < RIVAL_COUNT) {
    rivals.length = 0;
    angles.length = 0;
    rivals.push(
      { x: PAGE.x + 90, y: PAGE.y + 110 },
      { x: PAGE.x + PAGE.w - 90, y: PAGE.y + 200 }
    );
    angles.push(0.4, 2.2);
  }
  const mix = rivalMix(day);

  const pieces: PieceSpec[] = [
    {
      id: 'me',
      owner: 'me',
      kind: 'pen',
      x: mine.x,
      y: mine.y,
      angle: myAngle,
      w: STRIKER.w,
      h: STRIKER.h,
    },
  ];
  rivals.forEach((p, i) => {
    const kind = mix[i] ?? 'pen';
    pieces.push({
      id: `rival${i + 1}`,
      owner: 'rival',
      kind,
      x: p.x,
      y: p.y,
      angle: angles[i] ?? 0,
      w: RIVAL_BODY[kind].w,
      h: RIVAL_BODY[kind].h,
    });
  });

  return {
    day,
    classroom: {
      id: 'in',
      place: 'Hyderabad, 1998',
      subject: 'Maths',
      game: 'Pen fight',
    },
    page: { ...PAGE },
    pieces,
  };
}
