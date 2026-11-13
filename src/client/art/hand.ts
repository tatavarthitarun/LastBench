/**
 * The tutorial's pointing hand, drawn like the teachers: thick ink outline (2.5), flat
 * fills, simple shapes. Upright, index fingertip at (0, 0) in world units; the image's
 * origin is set on that tip so it can be placed and turned about the point it touches.
 */
import { C, worldCanvas } from './core.ts';

const SKIN = '#E0A57A';
const SKIN_SH = '#C88C62';
const NAIL = '#F2CDAE';
const CUFF = '#F7F4EA';
const SLEEVE = '#E6E0D0';
const SHADOW = 'rgba(30, 14, 4, 0.28)';

/** Canvas box around the hand, in world units, and where the fingertip sits in it. */
export const HAND_BOX = { w: 64, h: 108, tipX: 22, tipY: 8 } as const;

type Part = { d: string; fill: string; line?: number };

const PARTS: Part[] = [
  { d: 'M-6 66L30 63L36 104L-4 104Z', fill: SLEEVE },
  { d: 'M-8 57L31 55L32 68L-7 70Z', fill: CUFF },
  { d: 'M-10 30C-12 44 -10 56 -5 60L27 59C32 52 32 40 29 30C25 22 -6 22 -10 30Z', fill: SKIN },
  { d: 'M21 30a4.5 4.5 0 0 1 9 0v8a4.5 4.5 0 0 1 -9 0Z', fill: SKIN_SH },
  { d: 'M14 26a4.5 4.5 0 0 1 9 0v10a4.5 4.5 0 0 1 -9 0Z', fill: SKIN_SH },
  { d: 'M6 24a4.5 4.5 0 0 1 9 0v10a4.5 4.5 0 0 1 -9 0Z', fill: SKIN_SH },
  { d: 'M-9 46C-18 42 -21 31 -15 26C-11 23 -6 27 -5 34Z', fill: SKIN },
  { d: 'M-6 34V6a6 6 0 0 1 12 0V34Z', fill: SKIN },
  { d: 'M-3.5 4.5Q0 2.5 3.5 4.5L3 10Q0 11.5 -3 10Z', fill: NAIL, line: 1.2 },
];
const CREASES = 'M-3 21Q0 22.5 3 21M-3 26Q0 27.5 3 26';

/** The hand at the render resolution, with its own soft shadow down-right. */
export function handCanvas(): HTMLCanvasElement {
  const { w, h, tipX, tipY } = HAND_BOX;
  const [c, x] = worldCanvas(w, h, -tipX, -tipY);
  x.lineJoin = 'round';
  x.lineCap = 'round';
  const paths = PARTS.map((p) => ({ ...p, path: new Path2D(p.d) }));
  // shadow: the whole silhouette, offset like the pieces' (light from the top-left)
  x.save();
  x.translate(3, 5);
  x.fillStyle = SHADOW;
  for (const p of paths) if (!p.line) x.fill(p.path);
  x.restore();
  x.strokeStyle = C.ink;
  for (const p of paths) {
    x.fillStyle = p.fill;
    x.fill(p.path);
    x.lineWidth = p.line ?? 2.5;
    x.stroke(p.path);
  }
  x.lineWidth = 1.4;
  x.stroke(new Path2D(CREASES));
  return c;
}
