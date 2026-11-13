import { mulberry32 } from './rng.ts';

/** Desk items that can sit on the book. */
export type PieceKind = 'pen' | 'eraser' | 'sharpener';
export const PIECE_KINDS: readonly PieceKind[] = ['pen', 'eraser', 'sharpener'];

/** Physics body for one kind of piece (Matter.js units). */
export type PieceBody = {
  w: number;
  h: number;
  chamfer: number;
  frictionAir: number;
  friction: number;
  frictionStatic: number;
  restitution: number;
  density: number;
};

/**
 * Your striker: the pen, with tuning locked after the 12 Nov playtests. Do not change
 * these numbers without a new playtest: they are the feel of the game.
 */
export const STRIKER: PieceBody = {
  w: 68,
  h: 10,
  chamfer: 5,
  frictionAir: 0.022,
  friction: 0.05,
  frictionStatic: 0.05,
  restitution: 0.75,
  density: 0.002,
};

/** Rival pieces. Each kind has its own feel. */
export const RIVAL_BODY: Record<PieceKind, PieceBody> = {
  // slides far: same as the striker, so a straight hit hands over the push
  pen: { ...STRIKER },
  // grippy rubber: soaks up the hit and stops short
  eraser: {
    w: 34,
    h: 20,
    chamfer: 4,
    frictionAir: 0.06,
    friction: 0.4,
    frictionStatic: 0.6,
    restitution: 0.3,
    density: 0.0024,
  },
  // small and heavy metal-and-plastic: needs a solid hit
  sharpener: {
    w: 22,
    h: 16,
    chamfer: 2,
    frictionAir: 0.035,
    friction: 0.12,
    frictionStatic: 0.15,
    restitution: 0.5,
    density: 0.0055,
  },
};

export const RIVAL_COUNT = 2;

/**
 * Today's rival pieces. Same day, same mix for everyone; seeded by the day like the level.
 * Always RIVAL_COUNT pieces (at least one).
 */
export function rivalMix(day: number): PieceKind[] {
  const rng = mulberry32(day * 104723 + 17);
  const out: PieceKind[] = [];
  for (let i = 0; i < RIVAL_COUNT; i++) {
    const k = PIECE_KINDS[Math.floor(rng() * PIECE_KINDS.length)];
    out.push(k ?? 'pen');
  }
  return out;
}

/** What the result slip calls a piece. */
export function pieceName(kind: PieceKind, rival: boolean): string {
  if (kind === 'pen') return rival ? 'Red pen' : 'Your pen';
  return kind === 'eraser' ? 'Eraser' : 'Sharpener';
}
