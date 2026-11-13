/**
 * Desk pieces: a clear ballpoint pen (blue for you, red for rivals), an eraser in a paper
 * sleeve, a red metal-blade sharpener. Each is drawn once, centred on its own small canvas,
 * with its soft shadow on separate canvases so the shadow can stay down-right of the piece
 * while the piece itself rotates.
 */
import type { PieceKind } from '../../shared/pieces.ts';
import {
  castShadow,
  devPat,
  RNG,
  TX,
  worldCanvas,
  type Ctx,
} from './core.ts';

/** Pen art is 75 units long; the physics body is 68, so draw it a touch smaller. */
export const PEN_ART_SCALE = 0.92;

type PenInk = {
  cap: string[];
  plug: string[];
  plugDot: string;
  clip: string[];
  ink: string[];
  dark: string; // rgb triple for dark lines, e.g. '8,16,48'
  light: string; // rgb triple for light lines on the cap
  edge: string; // rgb triple for the barrel edge refraction
};

const BLUE_PEN: PenInk = {
  cap: ['#86A0EA', '#4F6ED2', '#2848AF', '#1A3586', '#0C1C52'],
  plug: ['#3E5BB8', '#13256A', '#081440'],
  plugDot: '#040a24',
  clip: ['#A9BCF2', '#3F5FC4', '#1B3384'],
  ink: ['#5675D4', '#2647AA', '#0E2060'],
  dark: '8,16,48',
  light: '180,198,250',
  edge: '22,36,70',
};

const RED_PEN: PenInk = {
  cap: ['#F4A398', '#DE5B4C', '#BC3428', '#8E2119', '#5A110C'],
  plug: ['#C8463A', '#7A1A12', '#4A0D08'],
  plugDot: '#2a0604',
  clip: ['#F6BDB4', '#CC4A3D', '#8A1F18'],
  ink: ['#E0645A', '#B8322A', '#6E140E'],
  dark: '48,10,6',
  light: '250,196,186',
  edge: '70,26,22',
};

function grad(ctx: Ctx, y0: number, y1: number, stops: string[]): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / Math.max(1, stops.length - 1), c));
  return g;
}

const penCap = (c: Ctx) => c.roundRect(-37, -4, 23, 8, [2.8, 0.4, 0.4, 2.8]);
function penBarrel(c: Ctx) {
  c.moveTo(-14.5, -3.5);
  c.lineTo(24, -3.5);
  c.lineTo(30, -1.9);
  c.lineTo(30, -1.6);
  c.lineTo(36.2, -0.5);
  c.lineTo(36.9, 0);
  c.lineTo(36.2, 0.5);
  c.lineTo(30, 1.6);
  c.lineTo(30, 1.9);
  c.lineTo(24, 3.5);
  c.lineTo(-14.5, 3.5);
  c.closePath();
}

/** The pen at the origin pointing right (+x), unscaled (about 75 x 8 units). */
export function drawPen(ctx: Ctx, rival: boolean): void {
  const P = rival ? RED_PEN : BLUE_PEN;
  // ---- clear hex barrel
  ctx.save();
  ctx.beginPath();
  penBarrel(ctx);
  ctx.clip();
  ctx.fillStyle = 'rgba(205,220,240,.42)';
  ctx.fillRect(-15, -4, 53, 8);
  // ink refill seen through the plastic: empty clear tube, then ink with a meniscus
  ctx.fillStyle = 'rgba(255,255,255,.34)';
  ctx.fillRect(-14, -1.15, 12.6, 2.3);
  ctx.strokeStyle = 'rgba(70,85,110,.5)';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(-14, -1.15);
  ctx.lineTo(30, -1.15);
  ctx.moveTo(-14, 1.15);
  ctx.lineTo(30, 1.15);
  ctx.stroke();
  ctx.fillStyle = grad(ctx, -1.15, 1.15, P.ink);
  ctx.beginPath();
  ctx.moveTo(-1.4, -1.15);
  ctx.quadraticCurveTo(-2.6, 0, -1.4, 1.15);
  ctx.lineTo(30.5, 1.15);
  ctx.lineTo(30.5, -1.15);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.45)';
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.moveTo(-1, -0.55);
  ctx.lineTo(29, -0.55);
  ctx.stroke();
  // facets: three tonal bands + edge refraction + one razor specular
  ctx.fillStyle = 'rgba(255,255,255,.34)';
  ctx.fillRect(-15, -3.6, 46, 1.95);
  ctx.fillStyle = 'rgba(255,255,255,.06)';
  ctx.fillRect(-15, -1.65, 46, 3.3);
  ctx.fillStyle = 'rgba(22,32,58,.17)';
  ctx.fillRect(-15, 1.65, 46, 1.95);
  ctx.strokeStyle = `rgba(${P.edge},.75)`;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(-15, -3.2);
  ctx.lineTo(24, -3.2);
  ctx.lineTo(30, -1.6);
  ctx.moveTo(-15, 3.2);
  ctx.lineTo(24, 3.2);
  ctx.lineTo(30, 1.6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.28)';
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(-15, 2.65);
  ctx.lineTo(24, 2.65);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.5)';
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.moveTo(-15, -1.65);
  ctx.lineTo(24.5, -1.65);
  ctx.moveTo(-15, 1.65);
  ctx.lineTo(24.5, 1.65);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.95)';
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.moveTo(-13, -2.45);
  ctx.lineTo(8, -2.45);
  ctx.moveTo(10.5, -2.45);
  ctx.lineTo(23, -2.45);
  ctx.stroke();
  ctx.restore();
  // ---- metal cone tip
  ctx.beginPath();
  ctx.moveTo(30, -1.6);
  ctx.lineTo(36.2, -0.5);
  ctx.lineTo(36.9, 0);
  ctx.lineTo(36.2, 0.5);
  ctx.lineTo(30, 1.6);
  ctx.closePath();
  ctx.fillStyle = grad(ctx, -1.6, 1.6, ['#FBFBF8', '#C9CCD0', '#8C9198', '#4F545B']);
  ctx.fill();
  ctx.fillStyle = 'rgba(40,44,50,.6)';
  ctx.fillRect(30, -1.6, 0.55, 3.2);
  ctx.strokeStyle = 'rgba(255,255,255,.95)';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(30.8, -0.95);
  ctx.lineTo(35.8, -0.32);
  ctx.stroke();
  ctx.fillStyle = '#232323';
  ctx.beginPath();
  ctx.arc(36.75, 0, 0.42, 0, 7);
  ctx.fill();
  // ---- posted cap, opaque plastic
  ctx.fillStyle = grad(ctx, -4, 4, P.cap);
  ctx.beginPath();
  penCap(ctx);
  ctx.fill();
  ctx.strokeStyle = `rgba(${P.dark},.55)`;
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  penCap(ctx);
  ctx.stroke();
  for (const gx of [-17.2, -16.1]) {
    ctx.strokeStyle = `rgba(${P.dark},.55)`;
    ctx.lineWidth = 0.32;
    ctx.beginPath();
    ctx.moveTo(gx, -3.9);
    ctx.lineTo(gx, 3.9);
    ctx.stroke();
    ctx.strokeStyle = `rgba(${P.light},.35)`;
    ctx.beginPath();
    ctx.moveTo(gx + 0.35, -3.9);
    ctx.lineTo(gx + 0.35, 3.9);
    ctx.stroke();
  }
  ctx.strokeStyle = `rgba(${P.light},.65)`;
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.moveTo(-14.3, -3.8);
  ctx.lineTo(-14.3, 3.8);
  ctx.stroke();
  // end plug (cap crown)
  ctx.fillStyle = grad(ctx, -3.3, 3.3, P.plug);
  ctx.beginPath();
  ctx.roundRect(-38.2, -3.1, 2.6, 6.2, 1.2);
  ctx.fill();
  ctx.fillStyle = P.plugDot;
  ctx.beginPath();
  ctx.arc(-37.2, 0, 0.55, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.6)';
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.moveTo(-35, -2.75);
  ctx.lineTo(-23, -2.75);
  ctx.moveTo(-21.5, -2.75);
  ctx.lineTo(-16.5, -2.75);
  ctx.stroke();
  // clip: lies along the top of the cap, casts a tiny shadow onto it
  const clipP = (c: Ctx) => {
    c.roundRect(-34.5, -0.9, 16.5, 1.8, 0.8);
    c.moveTo(-17, 0);
    c.arc(-18, 0, 1.3, 0, 7);
  };
  ctx.fillStyle = `rgba(${P.dark},.5)`;
  ctx.save();
  ctx.translate(0.45, 0.85);
  ctx.beginPath();
  clipP(ctx);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = grad(ctx, -1.3, 1.3, P.clip);
  ctx.beginPath();
  clipP(ctx);
  ctx.fill();
  ctx.strokeStyle = `rgba(${P.dark},.6)`;
  ctx.lineWidth = 0.25;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.75)';
  ctx.lineWidth = 0.28;
  ctx.beginPath();
  ctx.moveTo(-33.5, -0.45);
  ctx.lineTo(-19, -0.45);
  ctx.stroke();
}

const eraserBody = (c: Ctx) => c.roundRect(-17, -10, 34, 20, [3.4, 3.4, 3.4, 7]);

/** Eraser (34 x 20) at the origin, sleeve on the right half. */
export function drawEraser(ctx: Ctx): void {
  // rubber thickness visible on the shaded side
  ctx.fillStyle = '#B9B1A1';
  ctx.save();
  ctx.translate(0.9, 1.2);
  ctx.beginPath();
  eraserBody(ctx);
  ctx.fill();
  ctx.restore();
  let g = ctx.createLinearGradient(-17, -10, 14, 12);
  g.addColorStop(0, '#FDFCF8');
  g.addColorStop(0.6, '#F0ECE2');
  g.addColorStop(1, '#E1DBCD');
  ctx.fillStyle = g;
  ctx.beginPath();
  eraserBody(ctx);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  eraserBody(ctx);
  ctx.clip();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = devPat(ctx, TX().speck);
  ctx.fillRect(-20, -12, 40, 24);
  ctx.globalCompositeOperation = 'source-over';
  // worn, graphite-grubby rubbing corner
  g = ctx.createRadialGradient(-15, 8, 0, -15, 8, 11);
  g.addColorStop(0, 'rgba(92,90,88,.42)');
  g.addColorStop(1, 'rgba(92,90,88,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-20, -12, 24, 24);
  ctx.strokeStyle = 'rgba(80,78,76,.25)';
  ctx.lineWidth = 0.4;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-17, 2 + i * 2);
    ctx.lineTo(-10 + i, 9);
    ctx.stroke();
  }
  g = ctx.createLinearGradient(-12, -10, -12, -4);
  g.addColorStop(0, 'rgba(255,255,255,.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-17, -10, 12, 6);
  g = ctx.createLinearGradient(-9.5, 0, -5.6, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(30,24,16,.28)');
  ctx.fillStyle = g;
  ctx.fillRect(-9.5, -10, 4, 20);
  ctx.restore();
  // printed paper sleeve, slightly larger than the rubber
  const sl2 = (c: Ctx) => c.roundRect(-6, -10.6, 23.6, 21.2, 0.8);
  g = ctx.createLinearGradient(-6, -10.6, 10, 12);
  g.addColorStop(0, '#4573D0');
  g.addColorStop(0.5, '#2B57B4');
  g.addColorStop(1, '#1E428F');
  ctx.fillStyle = g;
  ctx.beginPath();
  sl2(ctx);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  sl2(ctx);
  ctx.clip();
  ctx.fillStyle = '#F4F2EC';
  ctx.fillRect(3.4, -11, 3.8, 22);
  ctx.fillStyle = '#E9473A';
  ctx.fillRect(3.4, -11, 3.8, 2.2);
  ctx.fillRect(3.4, 8.8, 3.8, 2.2);
  ctx.strokeStyle = 'rgba(255,255,255,.75)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(-4.3, -10.6);
  ctx.lineTo(-4.3, 10.6);
  ctx.moveTo(15.6, -10.6);
  ctx.lineTo(15.6, 10.6);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  ctx.beginPath();
  ctx.arc(11, 0, 2.2, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#2B57B4';
  ctx.beginPath();
  ctx.arc(11, 0, 1.1, 0, 7);
  ctx.fill();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = devPat(ctx, TX().paper);
  ctx.fillRect(-8, -12, 28, 24);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  g = ctx.createLinearGradient(0, -10.6, 0, 10.6);
  g.addColorStop(0, 'rgba(255,255,255,.22)');
  g.addColorStop(0.2, 'rgba(255,255,255,0)');
  g.addColorStop(0.85, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.25)');
  ctx.fillStyle = g;
  ctx.fillRect(-7, -11, 26, 22);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.7)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(-5.75, -10.4);
  ctx.lineTo(-5.75, 10.4);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(10,24,64,.5)';
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  sl2(ctx);
  ctx.stroke();
}

function sharpBody(c: Ctx) {
  c.moveTo(-11, -6.6);
  c.quadraticCurveTo(-11, -8, -9.4, -8);
  c.lineTo(9.6, -8);
  c.quadraticCurveTo(11, -8, 11, -6.6);
  c.lineTo(11, 6.6);
  c.quadraticCurveTo(11, 8, 9.6, 8);
  c.lineTo(-9.4, 8);
  c.quadraticCurveTo(-11, 8, -11, 6.6);
  c.closePath();
}

/** Sharpener (22 x 16) at the origin. */
export function drawSharpener(ctx: Ctx): void {
  ctx.fillStyle = '#6E150C';
  ctx.save();
  ctx.translate(0.8, 1.05);
  ctx.beginPath();
  sharpBody(ctx);
  ctx.fill();
  ctx.restore();
  let g = ctx.createLinearGradient(-8, -6, 8, 6);
  g.addColorStop(0, '#F06A4A');
  g.addColorStop(0.5, '#D3402A');
  g.addColorStop(1, '#A42A1A');
  ctx.fillStyle = g;
  ctx.beginPath();
  sharpBody(ctx);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  sharpBody(ctx);
  ctx.clip();
  // cone channel opening (dark), visible under the blade slit
  g = ctx.createLinearGradient(-11, 0, 8, 0);
  g.addColorStop(0, '#1E0905');
  g.addColorStop(1, '#4A160C');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-11, 1.4);
  ctx.lineTo(8, 2.4);
  ctx.lineTo(8, 4.2);
  ctx.lineTo(-11, 6.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.beginPath();
  ctx.moveTo(-11, 1.4);
  ctx.lineTo(8, 2.4);
  ctx.lineTo(8, 2.8);
  ctx.lineTo(-11, 2.2);
  ctx.closePath();
  ctx.fill();
  // grip ribs at the far end
  for (let i = 0; i < 4; i++) {
    const rx = 8.6 + i * 0.7;
    ctx.strokeStyle = 'rgba(70,10,4,.55)';
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    ctx.moveTo(rx, -7.5);
    ctx.lineTo(rx, 7.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,180,160,.35)';
    ctx.beginPath();
    ctx.moveTo(rx + 0.3, -7.5);
    ctx.lineTo(rx + 0.3, 7.5);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,210,195,.55)';
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.moveTo(-10.6, 6);
  ctx.lineTo(-10.6, -6.8);
  ctx.quadraticCurveTo(-10.6, -7.6, -9.4, -7.6);
  ctx.lineTo(9.4, -7.6);
  ctx.stroke();
  // steel blade with brushed finish
  ctx.save();
  ctx.translate(0.35, 0.55);
  ctx.fillStyle = 'rgba(40,8,2,.45)';
  ctx.fillRect(-8, -6.2, 14.5, 8.6);
  ctx.restore();
  g = ctx.createLinearGradient(-8, -6.2, 6, 2.4);
  g.addColorStop(0, '#F3F5F7');
  g.addColorStop(0.45, '#B6BCC3');
  g.addColorStop(0.7, '#D5DADE');
  g.addColorStop(1, '#80878F');
  ctx.fillStyle = g;
  ctx.fillRect(-8, -6.2, 14.5, 8.6);
  const r = RNG(91);
  for (let i = 0; i < 14; i++) {
    const yy = -6 + r() * 8.2;
    ctx.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(70,76,84,.22)';
    ctx.lineWidth = 0.2;
    ctx.beginPath();
    ctx.moveTo(-8, yy);
    ctx.lineTo(6.5, yy + (r() - 0.5) * 0.3);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,.95)';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(-8, 2.2);
  ctx.lineTo(6.5, 2.2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(40,44,50,.55)';
  ctx.lineWidth = 0.3;
  ctx.strokeRect(-8, -6.2, 14.5, 8.6);
  // screw
  g = ctx.createRadialGradient(1.6, -3, 0, 2.2, -2.4, 2);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.5, '#AEB4BB');
  g.addColorStop(1, '#5D636B');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(2.2, -2.4, 1.9, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,34,40,.7)';
  ctx.lineWidth = 0.3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(30,34,40,.85)';
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(1, -3.4);
  ctx.lineTo(3.4, -1.4);
  ctx.moveTo(3.2, -3.6);
  ctx.lineTo(1.2, -1.2);
  ctx.stroke();
}

/** Draw any piece at the origin, pointing along +x. */
export function drawPiece(ctx: Ctx, kind: PieceKind, rival: boolean): void {
  if (kind === 'pen') {
    ctx.save();
    ctx.scale(PEN_ART_SCALE, PEN_ART_SCALE);
    drawPen(ctx, rival);
    ctx.restore();
  } else if (kind === 'eraser') drawEraser(ctx);
  else drawSharpener(ctx);
}

function silhouette(ctx: Ctx, kind: PieceKind): void {
  if (kind === 'pen') {
    ctx.scale(PEN_ART_SCALE, PEN_ART_SCALE);
    penCap(ctx);
    penBarrel(ctx);
  } else if (kind === 'eraser') eraserBody(ctx);
  else sharpBody(ctx);
}

/** Canvas box (world units) that holds a piece plus room for its blur. */
export function pieceBox(kind: PieceKind): { w: number; h: number } {
  if (kind === 'pen') return { w: 96, h: 32 };
  if (kind === 'eraser') return { w: 60, h: 46 };
  return { w: 48, h: 42 };
}

/** The piece itself, centred. */
export function pieceCanvas(kind: PieceKind, rival: boolean): HTMLCanvasElement {
  const b = pieceBox(kind);
  const [c, x] = worldCanvas(b.w, b.h, -b.w / 2, -b.h / 2);
  drawPiece(x, kind, rival);
  return c;
}

/** Contact (tight) or cast (soft) shadow, centred; the scene offsets it down-right. */
export function shadowCanvas(kind: PieceKind, soft: boolean): HTMLCanvasElement {
  const b = pieceBox(kind);
  const [c, x] = worldCanvas(b.w, b.h, -b.w / 2, -b.h / 2);
  const heavy = kind === 'pen' ? 1 : 1.25;
  castShadow(
    x,
    (cx) => {
      cx.save();
      silhouette(cx, kind);
      cx.restore();
    },
    [
      soft
        ? { dx: 0, dy: 0, blur: 4.5 * heavy, a: 0.34 }
        : { dx: 0, dy: 0, blur: 1.2, a: 0.58 },
    ]
  );
  return c;
}
