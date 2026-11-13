/**
 * The desk scene: photo-like wood, a ruler, masking tape with the place, a sharpened pencil
 * with shavings, a geometry tin, and the open exercise book whose page carries the day's
 * exercise copied out in pencil handwriting with hand-drawn figures.
 */
import type { Classroom, DoodleType, FigureType } from '../classrooms.ts';
import {
  C,
  castShadow,
  cl,
  ellPts,
  fitFont,
  H,
  HAND,
  hatch,
  layer,
  lightMultiply,
  lightScreen,
  makeCanvas,
  Noise,
  paperSurface,
  pcl,
  pencilLine,
  poly,
  rad,
  rBox,
  rectP,
  rEll,
  res,
  RNG,
  ruledLine,
  sd,
  seedStream,
  SERIF,
  stroke,
  texText,
  TX,
  W,
  worldCanvas,
  type Ctx,
  type Pt,
  type StrokeOpts,
} from './core.ts';
import { timed } from '../prof.ts';

export type PageRect = { x: number; y: number; w: number; h: number };

/** Book tilt. Kept small so the drawn page edge matches the rules' page rectangle. */
const BOOK_TILT = rad(-0.6);
const ROW0 = 40;
const ROW = 22;

/* ---------------- wood ---------------- */

let WOOD: HTMLCanvasElement | null = null;

/** Wood is soft: 2 px per unit is plenty even on 3x screens and keeps boot fast. */
export const woodRes = (): number => Math.min(res(), 2);
/** The wood if painted (for the per-viewer cache). */
export const builtWood = (): HTMLCanvasElement | null => WOOD;
/** Use a cached wood canvas instead of painting it. */
export function seedWood(c: HTMLCanvasElement): void {
  if (!WOOD && c.width === Math.round(W * woodRes())) WOOD = c;
}

/** Wood grain, varnish sheen, scratches and dents. Built once (it is the slow part). */
export function woodCanvas(): HTMLCanvasElement {
  if (WOOD) return WOOD;
  const R = woodRes();
  const w = Math.round(W * R);
  const h = Math.round(H * R);
  const c = makeCanvas(w, h);
  const x = c.getContext('2d');
  if (!x) throw new Error('2d canvas unavailable');
  const id = x.createImageData(w, h);
  const d = id.data;
  const n1 = Noise(11);
  const n2 = Noise(23);
  const n3 = Noise(37);
  const n4 = Noise(51);
  const n5 = Noise(61);
  const ramp: [number, [number, number, number]][] = [
    [0, [46, 24, 12]],
    [0.25, [78, 44, 22]],
    [0.45, [108, 64, 35]],
    [0.6, [124, 76, 43]],
    [0.75, [146, 94, 56]],
    [0.9, [166, 112, 68]],
    [1, [186, 132, 84]],
  ];
  const rc = (t: number): [number, number, number] => {
    t = cl(t);
    for (let i = 1; i < ramp.length; i++) {
      const [b, cb] = ramp[i]!;
      if (t <= b) {
        const [a, ca] = ramp[i - 1]!;
        const u = (t - a) / (b - a);
        return [
          ca[0] + (cb[0] - ca[0]) * u,
          ca[1] + (cb[1] - ca[1]) * u,
          ca[2] + (cb[2] - ca[2]) * u,
        ];
      }
    }
    return ramp[ramp.length - 1]![1];
  };
  // the colour ramp as a lookup table (1/1024 steps are well below one colour level)
  const LUT_N = 1024;
  const lut = new Uint8ClampedArray((LUT_N + 1) * 3);
  for (let q = 0; q <= LUT_N; q++) {
    const col = rc(q / LUT_N);
    lut[q * 3] = col[0];
    lut[q * 3 + 1] = col[1];
    lut[q * 3 + 2] = col[2];
  }
  const knots = [
    { x: 316, y: 58, r: 6.5 },
    { x: 8, y: 286, r: 5.5 },
    { x: 58, y: 612, r: 5 },
    { x: 352, y: 452, r: 4.5 },
  ];
  // The broad fields (grain bend, figure, streaks, colour drift) change slowly across the
  // board, so each row samples them every STEP units and blends; only the pores are per pixel.
  const STEP = 8;
  const nS = Math.ceil(W / STEP) + 2;
  const fA = new Float32Array(nS);
  const fV = new Float32Array(nS);
  const fS = new Float32Array(nS);
  const fB = new Float32Array(nS);
  const near = knots.map((k) => k.r * 7.4); // beyond this a knot's pull is < 0.003
  for (let j = 0; j < h; j++) {
    const y = j / R;
    for (let s = 0; s < nS; s++) {
      const xx = s * STEP;
      fA[s] = n1.fbm(xx * 0.0028, y * 0.006, 3);
      fV[s] = n2.fbm(xx * 0.005, y * 0.04, 3);
      fS[s] = n3.fbm(xx * 0.003, y * 0.42, 3);
      fB[s] = n5.fbm(xx * 0.008, y * 0.012, 2);
    }
    for (let i = 0; i < w; i++) {
      const xx = i / R;
      const u = xx / STEP;
      const s0 = u | 0;
      const t0 = u - s0;
      const a0 = fA[s0]!;
      const gy = y + 22 * (a0 + (fA[s0 + 1]! - a0) * t0 - 0.5) + 2.2 * Math.sin(xx * 0.012 + y * 0.004);
      let v =
        Math.sqrt((gy - 64) * (gy - 64) + ((xx - 440) * 0.1) ** 2) / 7.5 +
        1.1 * (fV[s0]! + (fV[s0 + 1]! - fV[s0]!) * t0);
      let kc = 0;
      for (let q = 0; q < knots.length; q++) {
        const k = knots[q]!;
        const dx = (xx - k.x) / 2.4;
        const dy = gy - k.y;
        if (Math.abs(dx) > near[q]! || Math.abs(dy) > near[q]!) continue;
        const dd = Math.sqrt(dx * dx + dy * dy);
        const inf = Math.exp(-(dd * dd) / (k.r * k.r * 9));
        if (inf > 0.003) {
          v = v * (1 - inf) + (dd / 2.6 + 0.4 * n2(xx * 0.25, y * 0.25)) * inf;
          if (dd < k.r * 1.1) kc = Math.max(kc, 1 - dd / (k.r * 1.1));
        }
      }
      const f = v - Math.floor(v);
      const late =
        f < 0.7 ? 0 : f < 0.94 ? Math.pow((f - 0.7) / 0.24, 1.6) : (1 - f) / 0.06;
      const streak = fS[s0]! + (fS[s0 + 1]! - fS[s0]!) * t0;
      const pn = n4(xx * 0.5, y * 2.8);
      const pore = pn > 0.74 ? (pn - 0.74) * 3.8 : 0;
      const big = fB[s0]! + (fB[s0 + 1]! - fB[s0]!) * t0;
      let t =
        0.6 + 0.62 * (streak - 0.5) - 0.3 * late - 0.4 * pore + 0.3 * (big - 0.5);
      t -= 0.6 * kc * kc + 0.12 * kc;
      const li = ((t < 0 ? 0 : t > 1 ? 1 : t) * LUT_N + 0.5) | 0;
      const k = (j * w + i) * 4;
      d[k] = lut[li * 3]!;
      d[k + 1] = lut[li * 3 + 1]!;
      d[k + 2] = lut[li * 3 + 2]!;
      d[k + 3] = 255;
    }
  }
  x.putImageData(id, 0, 0);
  x.setTransform(R, 0, 0, R, 0, 0);
  // varnish sheen: broad soft window reflection, broken by the grain
  const g = x.createLinearGradient(0, 0, W, H * 0.55);
  g.addColorStop(0, 'rgba(255,236,205,.20)');
  g.addColorStop(0.35, 'rgba(255,236,205,.07)');
  g.addColorStop(0.6, 'rgba(255,236,205,0)');
  x.globalCompositeOperation = 'screen';
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  const rg = x.createRadialGradient(70, 40, 4, 70, 40, 150);
  rg.addColorStop(0, 'rgba(255,240,215,.16)');
  rg.addColorStop(1, 'rgba(255,240,215,0)');
  x.save();
  x.translate(70, 40);
  x.scale(2.4, 0.7);
  x.translate(-70, -40);
  x.fillStyle = rg;
  x.fillRect(-200, -100, 600, 300);
  x.restore();
  x.globalCompositeOperation = 'source-over';
  // scratches: light groove + dark lip
  const scr: [number, number, number, number, number][] = [
    [14, 44, 160, 56, 0.5],
    [240, 618, 352, 596, -0.6],
    [338, 170, 356, 300, 0.3],
    [6, 520, 26, 640, 0.2],
  ];
  for (const [a, b, c2, e, bw] of scr) {
    x.lineCap = 'round';
    x.setLineDash([18, 3, 40, 6, 9, 4, 60, 8]);
    x.beginPath();
    x.moveTo(a, b);
    x.quadraticCurveTo((a + c2) / 2 + bw * 8, (b + e) / 2 - bw * 6, c2, e);
    x.strokeStyle = 'rgba(246,214,170,.17)';
    x.lineWidth = 0.6;
    x.stroke();
    x.beginPath();
    x.moveTo(a + 0.5, b + 0.6);
    x.quadraticCurveTo(
      (a + c2) / 2 + bw * 8 + 0.5,
      (b + e) / 2 - bw * 6 + 0.6,
      c2 + 0.5,
      e + 0.6
    );
    x.strokeStyle = 'rgba(30,14,4,.2)';
    x.lineWidth = 0.4;
    x.stroke();
    x.setLineDash([]);
  }
  // dents lit from the top-left
  const dent = (cx: number, cy: number, rx: number, ry: number) => {
    x.save();
    x.translate(cx, cy);
    x.scale(1, ry / rx);
    let q = x.createRadialGradient(-rx * 0.3, -rx * 0.3, 0, 0, 0, rx);
    q.addColorStop(0, 'rgba(30,14,4,.0)');
    q.addColorStop(0.55, 'rgba(30,14,4,.22)');
    q.addColorStop(1, 'rgba(30,14,4,0)');
    x.fillStyle = q;
    x.beginPath();
    x.arc(0, 0, rx, 0, 7);
    x.fill();
    q = x.createRadialGradient(rx * 0.35, rx * 0.35, 0, rx * 0.35, rx * 0.35, rx * 0.7);
    q.addColorStop(0, 'rgba(255,225,185,.28)');
    q.addColorStop(1, 'rgba(255,225,185,0)');
    x.fillStyle = q;
    x.beginPath();
    x.arc(0, 0, rx, 0, 7);
    x.fill();
    x.restore();
  };
  dent(282, 74, 5.5, 3.4);
  dent(18, 438, 3.5, 2.4);
  x.fillStyle = 'rgba(20,30,70,.28)';
  x.beginPath();
  x.ellipse(344, 382, 1.6, 1.1, 0.4, 0, 7);
  x.fill();
  WOOD = c;
  return c;
}

/* ---------------- props ---------------- */

function ruler(ctx: Ctx): void {
  ctx.save();
  ctx.translate(180, 10);
  ctx.rotate(rad(-0.5));
  ctx.translate(-180, -10);
  castShadow(ctx, (c) => c.rect(-12, -14, 384, 42), [
    { dx: 0.8, dy: 1.2, blur: 1.5, a: 0.22 },
    { dx: 3, dy: 6, blur: 7, a: 0.16 },
  ]);
  ctx.fillStyle = 'rgba(225,240,250,.20)';
  ctx.fillRect(-12, -14, 384, 42);
  ctx.fillStyle = 'rgba(255,255,255,.10)';
  ctx.fillRect(-12, -14, 384, 6);
  let g = ctx.createLinearGradient(0, 22, 0, 28);
  g.addColorStop(0, 'rgba(255,255,255,.0)');
  g.addColorStop(0.5, 'rgba(255,255,255,.38)');
  g.addColorStop(1, 'rgba(255,255,255,.08)');
  ctx.fillStyle = g;
  ctx.fillRect(-12, 22, 384, 6);
  ctx.strokeStyle = 'rgba(20,40,60,.5)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(-12, 28);
  ctx.lineTo(372, 28);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.65)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(-12, 22.3);
  ctx.lineTo(372, 22.3);
  ctx.stroke();
  // printed scale
  ctx.strokeStyle = 'rgba(28,40,54,.85)';
  ctx.lineWidth = 0.55;
  ctx.fillStyle = 'rgba(28,40,54,.88)';
  ctx.font = `400 14px ${SERIF}`;
  for (let i = 0; i <= 62; i++) {
    const x = 6 + i * 6;
    const lg = i % 5 === 0;
    ctx.beginPath();
    ctx.moveTo(x, 22);
    ctx.lineTo(x, lg ? 11 : 16.5);
    ctx.stroke();
    if (lg && i > 0 && x < 340) ctx.fillText(String(i / 5), x + 1.6, 8);
  }
  ctx.fillText('cm', 2, 8);
  g = ctx.createLinearGradient(40, -14, 120, 28);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,255,255,.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(40, -14, 90, 42);
  ctx.restore();
}

/** Crepe masking tape across the top of the page, with the place written on it. */
function tape(ctx: Ctx, text: string, cy: number): void {
  const r = RNG(77);
  const top = cy - 16;
  const bot = cy + 16;
  ctx.save();
  ctx.translate(180, cy);
  ctx.rotate(rad(-1.8));
  ctx.translate(-180, -cy);
  const L: Pt[] = [];
  const R: Pt[] = [];
  let k = 0;
  for (let y = top; y <= bot; y += 2.2, k++) {
    L.push([78 + (r() * 2.6 - 1.3) + (k % 2 ? 2 : 0), y]);
    R.push([282 + (r() * 2.6 - 1.3) - (k % 2 ? 2 : 0), y]);
  }
  const shape = [...L.slice().reverse(), ...R];
  const path = (c: Ctx) => {
    c.moveTo(shape[0]![0], shape[0]![1]);
    shape.forEach((p) => c.lineTo(p[0], p[1]));
    c.closePath();
  };
  castShadow(ctx, path, [
    { dx: 0.4, dy: 0.7, blur: 1, a: 0.25 },
    { dx: 1.5, dy: 2.5, blur: 3, a: 0.12 },
  ]);
  ctx.save();
  ctx.beginPath();
  path(ctx);
  ctx.clip();
  ctx.fillStyle = 'rgba(234,222,188,.9)';
  ctx.fillRect(70, top - 4, 220, 40);
  for (let x = 76; x < 286; x += 1.25) {
    ctx.strokeStyle = `rgba(150,128,88,${0.08 + r() * 0.12})`;
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + (r() - 0.5) * 1.6, bot);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.fillRect(70, top, 220, 5);
  ctx.fillStyle = 'rgba(120,100,60,.10)';
  ctx.fillRect(70, bot - 4, 220, 5);
  ctx.restore();
  texText(ctx, text, 180, cy + 7, {
    size: 26,
    w: 600,
    align: 'center',
    col: '#3c3c3e',
    max: 190,
    min: 18,
  });
  ctx.restore();
}

function shaving(ctx: Ctx, x: number, y: number, a: number, r0: number, seed: number): void {
  const r = RNG(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  const pts: Pt[] = [[0, 0]];
  const n = 26;
  const span = rad(150);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const an = -span / 2 + span * t;
    const rr = r0 * (1 + 0.1 * Math.sin(t * Math.PI * 8 + r() * 0.6));
    pts.push([Math.cos(an) * rr, Math.sin(an) * rr]);
  }
  castShadow(
    ctx,
    (c) => {
      c.moveTo(0, 0);
      pts.forEach((p) => c.lineTo(p[0], p[1]));
      c.closePath();
    },
    [
      { dx: 0.4, dy: 0.6, blur: 0.8, a: 0.35 },
      { dx: 1.6, dy: 2.2, blur: 2.5, a: 0.18 },
    ]
  );
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r0);
  g.addColorStop(0, '#3d3a38');
  g.addColorStop(0.16, '#6e5a44');
  g.addColorStop(0.26, '#E6CBA2');
  g.addColorStop(0.85, '#D8B285');
  g.addColorStop(1, '#C79C6B');
  ctx.fillStyle = g;
  poly(ctx, pts);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,80,40,.35)';
  ctx.lineWidth = 0.3;
  for (let i = 0; i < 6; i++) {
    const an = -span / 2 + (span * (i + 0.5)) / 6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(an) * r0 * 0.3, Math.sin(an) * r0 * 0.3);
    ctx.lineTo(Math.cos(an) * r0 * 0.92, Math.sin(an) * r0 * 0.92);
    ctx.stroke();
  }
  // painted rim: red/black facets
  ctx.lineWidth = 1.3;
  for (let i = 1; i < pts.length - 1; i++) {
    ctx.strokeStyle = Math.floor(i / 4.5) % 2 ? '#1d1a1a' : '#A8261E';
    ctx.beginPath();
    ctx.moveTo(pts[i]![0], pts[i]![1]);
    ctx.lineTo(pts[i + 1]![0], pts[i + 1]![1]);
    ctx.stroke();
  }
  ctx.restore();
}

function pencilProp(ctx: Ctx): void {
  ctx.save();
  ctx.translate(46, 620);
  ctx.rotate(rad(-9));
  const body = (c: Ctx) => {
    c.moveTo(-120, -3.7);
    c.lineTo(26, -3.7);
    c.lineTo(38, -0.9);
    c.lineTo(41.5, 0);
    c.lineTo(38, 0.9);
    c.lineTo(26, 3.7);
    c.lineTo(-120, 3.7);
    c.closePath();
  };
  castShadow(ctx, body, [
    { dx: 0.7, dy: 1, blur: 1.2, a: 0.55 },
    { dx: 4, dy: 5.5, blur: 5, a: 0.32 },
  ]);
  const fac: [number, number, string, string][] = [
    [-3.7, -1.25, '#D33A2C', '#E9574A'],
    [-1.25, 1.25, '#1E1B1B', '#3a3636'],
    [1.25, 3.7, '#97211A', '#7d1a14'],
  ];
  for (const [a, b, c1, c2] of fac) {
    const g = ctx.createLinearGradient(0, a, 0, b);
    g.addColorStop(0, c2);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.fillRect(-120, a, 146, b - a);
  }
  ctx.strokeStyle = 'rgba(255,255,255,.55)';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(-120, -2.9);
  ctx.lineTo(25, -2.9);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.25)';
  ctx.beginPath();
  ctx.moveTo(-120, -0.6);
  ctx.lineTo(25, -0.6);
  ctx.stroke();
  ctx.fillStyle = 'rgba(214,176,92,.85)';
  for (let i = 0; i < 9; i++) ctx.fillRect(-60 + i * 3.2, -0.7, 2.2, 1.4);
  // sharpened wood cone with scalloped paint edge
  ctx.beginPath();
  ctx.moveTo(26, -3.7);
  ctx.quadraticCurveTo(24, -2.5, 26.5, -1.25);
  ctx.quadraticCurveTo(24.5, 0, 26.5, 1.25);
  ctx.quadraticCurveTo(24, 2.5, 26, 3.7);
  ctx.lineTo(37.6, 1);
  ctx.lineTo(37.6, -1);
  ctx.closePath();
  let g = ctx.createLinearGradient(0, -3.7, 0, 3.7);
  g.addColorStop(0, '#F2D9B2');
  g.addColorStop(0.5, '#DDB98A');
  g.addColorStop(1, '#B88E5C');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(130,90,50,.35)';
  ctx.lineWidth = 0.3;
  for (const yy of [-1.6, 0, 1.6]) {
    ctx.beginPath();
    ctx.moveTo(27, yy);
    ctx.lineTo(37, yy * 0.3);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(37.4, -1.05);
  ctx.lineTo(41.6, 0);
  ctx.lineTo(37.4, 1.05);
  ctx.closePath();
  g = ctx.createLinearGradient(0, -1, 0, 1);
  g.addColorStop(0, '#8a8a90');
  g.addColorStop(0.4, '#4b4b50');
  g.addColorStop(1, '#2a2a2e');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  shaving(ctx, 98, 606, rad(30), 6.5, 3);
  shaving(ctx, 112, 628, rad(-50), 5.5, 4);
  shaving(ctx, 86, 634, rad(190), 5, 5);
}

/* ---------------- the classroom's own desk item (bottom-right, cropped) ---------------- */

/** A soft two-layer cast shadow, as for every prop. */
function propShadow(ctx: Ctx, path: (c: Ctx) => void): void {
  castShadow(ctx, path, [
    { dx: 1, dy: 1.5, blur: 2, a: 0.5 },
    { dx: 7, dy: 10, blur: 12, a: 0.35 },
  ]);
}

/** India: a plain stainless-steel geometry box, brushed, with its lid seam. */
function steelBox(ctx: Ctx): void {
  ctx.save();
  ctx.translate(316, 626);
  ctx.rotate(rad(-7));
  const box = (c: Ctx) => c.roundRect(-62, -26, 150, 66, 7);
  propShadow(ctx, box);
  let g = ctx.createLinearGradient(-62, -26, 40, 40);
  g.addColorStop(0, '#F1F3F4');
  g.addColorStop(0.3, '#AEB5BB');
  g.addColorStop(0.55, '#DDE1E4');
  g.addColorStop(0.8, '#9AA2A9');
  g.addColorStop(1, '#C5CBD0');
  ctx.fillStyle = g;
  ctx.beginPath();
  box(ctx);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  box(ctx);
  ctx.clip();
  // brushed grain
  const r = RNG(91);
  for (let y = -26; y < 40; y += 1.1) {
    ctx.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(60,66,72,.10)';
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    ctx.moveTo(-62, y);
    ctx.lineTo(88, y + (r() - 0.5) * 0.6);
    ctx.stroke();
  }
  ctx.restore();
  // lid overlap and rolled rim
  ctx.strokeStyle = 'rgba(70,78,86,.55)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-60, -15);
  ctx.lineTo(86, -15);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(-60, -14);
  ctx.lineTo(86, -14);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.8)';
  ctx.beginPath();
  ctx.roundRect(-60.5, -24.5, 147, 63, 6);
  ctx.stroke();
  // a soft window reflection
  g = ctx.createLinearGradient(-40, -26, 10, 40);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.45, 'rgba(255,255,255,.35)');
  g.addColorStop(0.6, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  box(ctx);
  ctx.fill();
  ctx.restore();
}

/** Japan: a small box-shaped plastic pencil case in a pastel colour, with its clasp. */
function pencilCase(ctx: Ctx): void {
  ctx.save();
  ctx.translate(318, 624);
  ctx.rotate(rad(-5));
  const box = (c: Ctx) => c.roundRect(-64, -24, 156, 62, 12);
  propShadow(ctx, box);
  let g = ctx.createLinearGradient(0, -24, 0, 38);
  g.addColorStop(0, '#B9DDF2');
  g.addColorStop(0.5, '#93C4E4');
  g.addColorStop(1, '#78AED3');
  ctx.fillStyle = g;
  ctx.beginPath();
  box(ctx);
  ctx.fill();
  // lid: a slightly lighter raised panel
  g = ctx.createLinearGradient(0, -20, 0, 30);
  g.addColorStop(0, 'rgba(255,255,255,.55)');
  g.addColorStop(1, 'rgba(255,255,255,.08)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(-58, -19, 144, 50, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,90,130,.45)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.roundRect(-58, -19, 144, 50, 9);
  ctx.stroke();
  // magnetic clasp on the front edge
  ctx.fillStyle = '#F7F7F2';
  ctx.strokeStyle = 'rgba(40,90,130,.5)';
  ctx.beginPath();
  ctx.roundRect(-40, -27, 22, 9, 3);
  ctx.fill();
  ctx.stroke();
  // a little star sticker
  ctx.fillStyle = '#F6C94E';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? 3.2 : 7.5;
    ctx.lineTo(-20 + Math.cos(a) * rr, 6 + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.7)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-54, -21);
  ctx.quadraticCurveTo(10, -24, 80, -21);
  ctx.stroke();
  ctx.restore();
}

/** USA: a yellow hexagonal pencil with a pink eraser, and a pink bevelled eraser block. */
function pencilAndEraser(ctx: Ctx): void {
  // pencil
  ctx.save();
  ctx.translate(318, 622);
  ctx.rotate(rad(-16));
  const body = (c: Ctx) => c.rect(-70, -4, 130, 8);
  propShadow(ctx, body);
  const fac: [number, number, string][] = [
    [-4, -1.3, '#F7CF3B'],
    [-1.3, 1.3, '#E9B820'],
    [1.3, 4, '#C99712'],
  ];
  for (const [a, b, c] of fac) {
    ctx.fillStyle = c;
    ctx.fillRect(-60, a, 120, b - a);
  }
  // ferrule and eraser
  let g = ctx.createLinearGradient(0, -4, 0, 4);
  g.addColorStop(0, '#E8EAEC');
  g.addColorStop(0.5, '#A9AFB4');
  g.addColorStop(1, '#7E858B');
  ctx.fillStyle = g;
  ctx.fillRect(-72, -4.2, 12, 8.4);
  ctx.strokeStyle = 'rgba(70,74,78,.6)';
  ctx.lineWidth = 0.4;
  for (const x of [-69, -66, -63]) {
    ctx.beginPath();
    ctx.moveTo(x, -4.2);
    ctx.lineTo(x, 4.2);
    ctx.stroke();
  }
  ctx.fillStyle = '#E98A9A';
  ctx.beginPath();
  ctx.roundRect(-82, -4, 11, 8, [2.5, 0, 0, 2.5]);
  ctx.fill();
  ctx.restore();
  // eraser block, wedge ends
  ctx.save();
  ctx.translate(292, 628);
  ctx.rotate(rad(9));
  const blk = (c: Ctx) => {
    c.moveTo(-26, -9);
    c.lineTo(22, -9);
    c.lineTo(28, 9);
    c.lineTo(-20, 9);
    c.closePath();
  };
  propShadow(ctx, blk);
  g = ctx.createLinearGradient(0, -9, 0, 9);
  g.addColorStop(0, '#F7B9C4');
  g.addColorStop(1, '#E58FA1');
  ctx.fillStyle = g;
  ctx.beginPath();
  blk(ctx);
  ctx.fill();
  // top face
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  ctx.beginPath();
  ctx.moveTo(-24, -7);
  ctx.lineTo(21, -7);
  ctx.lineTo(23, -1);
  ctx.lineTo(-22, -1);
  ctx.closePath();
  ctx.fill();
  // worn corner, rubbed grey
  ctx.fillStyle = 'rgba(90,80,84,.25)';
  ctx.beginPath();
  ctx.ellipse(-21, 6, 4, 2.4, 0.3, 0, 7);
  ctx.fill();
  ctx.restore();
}

/** UK: a clear plastic protractor, flat edge down, cropped by the corner. */
function protractor(ctx: Ctx): void {
  ctx.save();
  ctx.translate(312, 640);
  ctx.rotate(rad(-6));
  const R = 64;
  const shape = (c: Ctx) => {
    c.moveTo(-R - 4, 4);
    c.lineTo(-R - 4, 0);
    c.arc(0, 0, R + 4, Math.PI, 0);
    c.lineTo(R + 4, 4);
    c.closePath();
  };
  castShadow(ctx, shape, [
    { dx: 1, dy: 1.5, blur: 2, a: 0.25 },
    { dx: 5, dy: 7, blur: 9, a: 0.18 },
  ]);
  ctx.fillStyle = 'rgba(225,240,236,.42)';
  ctx.beginPath();
  shape(ctx);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.75)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(0, 0, R + 3.4, Math.PI, 0);
  ctx.stroke();
  // inner cut-out and baseline
  ctx.strokeStyle = 'rgba(20,40,50,.75)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(0, 0, 22, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-R, -1);
  ctx.lineTo(R, -1);
  ctx.stroke();
  // degree scale
  ctx.fillStyle = 'rgba(30,50,60,.8)';
  ctx.font = `400 6px ${SERIF}`;
  ctx.textAlign = 'center';
  for (let d = 0; d <= 180; d += 5) {
    const a = Math.PI + rad(d);
    const L = d % 10 === 0 ? 8 : 4.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (R + 2), Math.sin(a) * (R + 2));
    ctx.lineTo(Math.cos(a) * (R + 2 - L), Math.sin(a) * (R + 2 - L));
    ctx.stroke();
    if (d % 30 === 0 && d > 0 && d < 180)
      ctx.fillText(String(d), Math.cos(a) * (R - 12), Math.sin(a) * (R - 12) + 2);
  }
  // shine
  ctx.strokeStyle = 'rgba(255,255,255,.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, R - 4, Math.PI * 1.15, Math.PI * 1.4);
  ctx.stroke();
  ctx.restore();
}

/** Brazil: a small spiral notebook (caderno) with a plain patterned cover and a label. */
function caderno(ctx: Ctx): void {
  ctx.save();
  ctx.translate(320, 628);
  ctx.rotate(rad(8));
  const cover = (c: Ctx) => c.roundRect(-52, -34, 116, 84, 3);
  propShadow(ctx, cover);
  ctx.fillStyle = '#F2EEE3'; // page edges
  ctx.fillRect(-50, -32, 115, 84);
  const g = ctx.createLinearGradient(-52, -34, 60, 50);
  g.addColorStop(0, '#2FA39A');
  g.addColorStop(1, '#1F7F7A');
  ctx.fillStyle = g;
  ctx.beginPath();
  cover(ctx);
  ctx.fill();
  // simple diagonal band
  ctx.save();
  ctx.beginPath();
  cover(ctx);
  ctx.clip();
  ctx.fillStyle = 'rgba(247,213,71,.85)';
  ctx.beginPath();
  ctx.moveTo(-52, 10);
  ctx.lineTo(64, -22);
  ctx.lineTo(64, -8);
  ctx.lineTo(-52, 24);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // blank label
  ctx.fillStyle = '#FFFDF6';
  ctx.beginPath();
  ctx.roundRect(-8, -24, 46, 22, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,90,110,.5)';
  ctx.lineWidth = 0.5;
  for (const y of [-17, -10]) {
    ctx.beginPath();
    ctx.moveTo(-4, y);
    ctx.lineTo(34, y);
    ctx.stroke();
  }
  // spiral along the left edge
  for (let y = -30; y < 50; y += 6) {
    ctx.strokeStyle = '#B9BEC3';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-52, y, 4.5, 2, 0, Math.PI * 0.6, Math.PI * 2.3);
    ctx.stroke();
    ctx.fillStyle = 'rgba(30,20,10,.55)';
    ctx.beginPath();
    ctx.arc(-47, y, 1, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}

/** Nigeria: a small slate in a wooden frame with chalk marks, and a stick of chalk. */
function slateAndChalk(ctx: Ctx): void {
  ctx.save();
  ctx.translate(320, 628);
  ctx.rotate(rad(-6));
  const frame = (c: Ctx) => c.roundRect(-62, -36, 130, 90, 4);
  propShadow(ctx, frame);
  let g = ctx.createLinearGradient(-62, -36, 60, 50);
  g.addColorStop(0, '#C79A66');
  g.addColorStop(1, '#9C7244');
  ctx.fillStyle = g;
  ctx.beginPath();
  frame(ctx);
  ctx.fill();
  g = ctx.createLinearGradient(-54, -28, 50, 46);
  g.addColorStop(0, '#46545A');
  g.addColorStop(1, '#323D42');
  ctx.fillStyle = g;
  ctx.fillRect(-54, -28, 114, 74);
  // chalk sums, half wiped
  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = '#EDEBE4';
  ctx.font = `600 17px ${HAND}`;
  ctx.fillText('7 + 5 = 12', -46, -6);
  ctx.globalAlpha = 0.18;
  ctx.fillRect(-48, 2, 60, 12);
  ctx.restore();
  ctx.restore();
  // chalk stick
  ctx.save();
  ctx.translate(256, 630);
  ctx.rotate(rad(-20));
  const stick = (c: Ctx) => c.roundRect(-14, -3, 28, 6, 3);
  castShadow(ctx, stick, [
    { dx: 0.6, dy: 1, blur: 1.2, a: 0.5 },
    { dx: 3, dy: 4, blur: 4, a: 0.3 },
  ]);
  g = ctx.createLinearGradient(0, -3, 0, 3);
  g.addColorStop(0, '#FFFFFB');
  g.addColorStop(1, '#D9D6CC');
  ctx.fillStyle = g;
  ctx.beginPath();
  stick(ctx);
  ctx.fill();
  ctx.restore();
}

/** Australia: a brown paper lunch-order bag, folded over, written on in pen. */
function lunchBag(ctx: Ctx): void {
  ctx.save();
  ctx.translate(316, 626);
  ctx.rotate(rad(-9));
  const bag = (c: Ctx) => {
    c.moveTo(-50, -30);
    c.lineTo(66, -30);
    c.lineTo(66, 50);
    c.lineTo(-50, 50);
    c.closePath();
  };
  propShadow(ctx, bag);
  const g = ctx.createLinearGradient(-50, -30, 60, 50);
  g.addColorStop(0, '#D7B98A');
  g.addColorStop(1, '#BC9864');
  ctx.fillStyle = g;
  ctx.beginPath();
  bag(ctx);
  ctx.fill();
  // folded-over top flap
  ctx.fillStyle = 'rgba(120,86,46,.22)';
  ctx.fillRect(-50, -30, 116, 12);
  ctx.strokeStyle = 'rgba(110,80,40,.5)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(-50, -18);
  ctx.lineTo(66, -18);
  ctx.stroke();
  // side gusset crease
  ctx.strokeStyle = 'rgba(110,80,40,.3)';
  ctx.beginPath();
  ctx.moveTo(-42, -18);
  ctx.lineTo(-42, 50);
  ctx.stroke();
  // the order, in blue pen
  ctx.fillStyle = 'rgba(31,63,153,.85)';
  ctx.font = `600 16px ${HAND}`;
  ctx.fillText('Lunch order', -34, -4);
  ctx.font = `500 14px ${HAND}`;
  ctx.fillText('1 pie, 1 apple', -32, 11);
  ctx.restore();
}

const DESK_ITEMS: Record<Classroom['id'], (ctx: Ctx) => void> = {
  in: steelBox,
  us: pencilAndEraser,
  jp: pencilCase,
  uk: protractor,
  br: caderno,
  ng: slateAndChalk,
  au: lunchBag,
};

/* ---------------- page content ---------------- */

const PENCIL: StrokeOpts = { w: 1.1, ink: C.graphite, alpha: 0.85, passes: 2, jit: 0.4 };

/** Hand-drawn pencil figure centred on (cx, cy), about 80 x 56 units. */
function figure(L: Ctx, type: FigureType, cx: number, cy: number): void {
  const o = PENCIL;
  const lab = (t: string, x: number, y: number) => {
    L.fillStyle = C.graphite;
    L.font = `500 17px ${HAND}`;
    L.fillText(t, x, y);
  };
  if (type === 'triangle') {
    rBox(L, [[cx - 34, cy + 24], [cx + 34, cy + 24], [cx - 34, cy - 26]], o);
    stroke(L, [[cx - 34, cy + 14], [cx - 24, cy + 14], [cx - 24, cy + 24]], { ...o, seed: sd(), passes: 1 });
    lab('6 cm', cx - 10, cy + 42);
    lab('8 cm', cx - 70, cy + 4);
  } else if (type === 'circle') {
    rEll(L, cx, cy, 26, 26, { ...o, seed: sd(), passes: 2 });
    stroke(L, [[cx, cy], [cx + 18, cy - 19]], { ...o, seed: sd() });
    L.fillStyle = C.graphite;
    L.beginPath();
    L.arc(cx, cy, 1.6, 0, 7);
    L.fill();
    lab('r', cx + 11, cy - 3);
  } else if (type === 'rect') {
    // a bar of chocolate in quarters, three shaded: 3/4
    const x0 = cx - 36;
    const y0 = cy - 22;
    const w = 72;
    const h = 44;
    hatch(L, rectP(x0, y0, w * 0.75, h), { angle: -50, gap: 3.2, w: 0.7, alpha: 0.6 });
    rBox(L, rectP(x0, y0, w, h), o);
    for (let i = 1; i < 4; i++)
      stroke(L, [[x0 + (w * i) / 4, y0], [x0 + (w * i) / 4 + 0.6, y0 + h]], { ...o, passes: 1, seed: sd() });
    stroke(L, [[x0, cy], [x0 + w, cy + 0.5]], { ...o, passes: 1, alpha: 0.6, seed: sd() });
    lab('3/4', cx - 12, cy + 42);
  } else if (type === 'bars') {
    // two fraction strips: 2/5 against 1/2
    const x0 = cx - 40;
    const w = 80;
    const h = 16;
    const y1 = cy - 20;
    const y2 = cy + 6;
    hatch(L, rectP(x0, y1, w * 0.4, h), { angle: -50, gap: 3, w: 0.7, alpha: 0.6 });
    hatch(L, rectP(x0, y2, w * 0.5, h), { angle: 40, gap: 3, w: 0.7, alpha: 0.6 });
    rBox(L, rectP(x0, y1, w, h), o);
    rBox(L, rectP(x0, y2, w, h), o);
    for (let i = 1; i < 5; i++)
      stroke(L, [[x0 + (w * i) / 5, y1], [x0 + (w * i) / 5, y1 + h]], { ...o, passes: 1, seed: sd() });
    stroke(L, [[x0 + w / 2, y2], [x0 + w / 2, y2 + h]], { ...o, passes: 1, seed: sd() });
    lab('2/5', x0 + w + 6, y1 + 13);
    lab('1/2', x0 + w + 6, y2 + 13);
  } else {
    // number line from 0 to 1 in quarters, a dot at 3/4
    const x0 = cx - 44;
    const x1 = cx + 44;
    stroke(L, [[x0 - 6, cy], [x1 + 6, cy]], { ...o, seed: sd() });
    stroke(L, [[x1 + 1, cy - 4], [x1 + 7, cy], [x1 + 1, cy + 4]], { ...o, passes: 1, seed: sd() });
    for (let i = 0; i <= 4; i++) {
      const tx = x0 + (i * (x1 - x0)) / 4;
      stroke(L, [[tx, cy - (i % 4 ? 5 : 8)], [tx + 0.3, cy + (i % 4 ? 5 : 8)]], { ...o, passes: 1, seed: sd() });
    }
    L.fillStyle = C.graphite;
    L.beginPath();
    L.arc(x0 + (3 * (x1 - x0)) / 4, cy, 3, 0, 7);
    L.fill();
    lab('0', x0 - 4, cy + 24);
    lab('1', x1 - 3, cy + 24);
    lab('3/4', x0 + (3 * (x1 - x0)) / 4 - 10, cy - 12);
  }
}

function doodle(L: Ctx, type: DoodleType, cx: number, cy: number): void {
  const o = { w: 1.5, ink: C.graphite, alpha: 0.8, passes: 1, jit: 0.2, blob: 0 };
  L.fillStyle = C.graphite;
  if (type === 'smiley') {
    stroke(L, ellPts(cx, cy, 12, 12, 40, 0.4, 1.08), { ...o, seed: 31 });
    stroke(L, [[cx - 5, cy + 3], [cx, cy + 7], [cx + 5, cy + 3]], { ...o, w: 1.4, jit: 0.1, seed: 32 });
    L.beginPath();
    L.arc(cx - 4, cy - 3, 1.4, 0, 7);
    L.arc(cx + 4, cy - 3, 1.4, 0, 7);
    L.fill();
  } else if (type === 'star') {
    const pts: Pt[] = [];
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
      pts.push([cx + 14 * Math.cos(a), cy + 14 * Math.sin(a)]);
    }
    stroke(L, pts, { ...o, seed: 33, bow: 0.3 });
  } else if (type === 'flower') {
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      rEll(L, cx + Math.cos(a) * 7, cy - 4 + Math.sin(a) * 7, 5, 5, { ...o, w: 1.2, seed: 40 + i, turns: 1.05 });
    }
    L.beginPath();
    L.arc(cx, cy - 4, 1.8, 0, 7);
    L.fill();
    stroke(L, [[cx, cy + 8], [cx + 1, cy + 16], [cx - 1, cy + 24]], { ...o, w: 1.2, seed: 46 });
    stroke(L, [[cx, cy + 18], [cx + 7, cy + 14]], { ...o, w: 1.1, seed: 47 });
  } else {
    // cat face
    stroke(L, ellPts(cx, cy, 12, 10, 40, 0.3, 1.06), { ...o, seed: 50 });
    stroke(L, [[cx - 11, cy - 4], [cx - 9, cy - 16], [cx - 3, cy - 9]], { ...o, w: 1.3, seed: 51 });
    stroke(L, [[cx + 11, cy - 4], [cx + 9, cy - 16], [cx + 3, cy - 9]], { ...o, w: 1.3, seed: 52 });
    L.beginPath();
    L.arc(cx - 4, cy - 1, 1.3, 0, 7);
    L.arc(cx + 4, cy - 1, 1.3, 0, 7);
    L.fill();
    for (const s of [-1, 1]) {
      stroke(L, [[cx + s * 4, cy + 4], [cx + s * 16, cy + 2]], { ...o, w: 0.8, seed: 53 + s });
      stroke(L, [[cx + s * 4, cy + 5], [cx + s * 15, cy + 7]], { ...o, w: 0.8, seed: 56 + s });
    }
  }
}

/** How far each figure reaches left and right of its centre, labels included. */
const FIG_EXT: Record<FigureType, [number, number]> = {
  triangle: [-70, 34],
  circle: [-26, 26],
  rect: [-36, 36],
  bars: [-40, 68],
  numberline: [-50, 51],
};

/**
 * Both figures sit in world x 60..214, left of where the teacher leans in over the page
 * (their shoulder reaches about x 223 at figure height), shrunk a little if a pair is wide.
 */
function figureLayout(
  a: FigureType,
  b: FigureType
): { type: FigureType; cx: number; k: number }[] {
  const LEFT = 60;
  const RIGHT = 214;
  const GAP = 10;
  const [la, ra] = FIG_EXT[a];
  const [lb, rb] = FIG_EXT[b];
  const need = ra - la + (rb - lb);
  const k = Math.min(0.85, (RIGHT - LEFT - GAP) / need);
  const cxB = RIGHT - rb * k;
  const spare = RIGHT - LEFT - GAP - need * k;
  const cxA = LEFT - la * k + spare / 2;
  return [
    { type: a, cx: cxA, k },
    { type: b, cx: cxB, k },
  ];
}

const CJK = /[\u3000-\u9fff\uff00-\uffef\u2460-\u24ff]/;

/**
 * Fit text with the handwriting stack. Lines with Japanese fall through to a system CJK
 * face (Klee, or a rounded gothic), which looks heavier and larger than Caveat: draw those
 * a little smaller and lighter so the page still reads as one hand.
 */
function handFit(L: Ctx, t: string, max: number, size: number, min: number, w: number): void {
  if (CJK.test(t)) fitFont(L, t, max, size * 0.84, min * 0.84, Math.min(w, 500), HAND);
  else fitFont(L, t, max, size, min, w, HAND);
}

/** Exercise text: heading, subtitle, optional boxed panel, lines. Returns the last row used. */
function pageText(ctx: Ctx, room: Classroom, page: PageRect): number {
  const { x, y, w } = page;
  const rowY = (k: number) => y + ROW0 + ROW * k;
  const tx = x + 58;
  const maxW = x + w - 12 - tx;
  let row = 3;
  pcl(ctx, (L) => {
    L.fillStyle = C.graphite;
    // heading stays clear of the flick tally in the top-right corner
    handFit(L, room.heading, 150, 26, 18, 700);
    L.fillText(room.heading, tx, rowY(0) + 2);
    stroke(
      L,
      [
        [tx, rowY(0) + 7],
        [tx + Math.min(150, L.measureText(room.heading).width), rowY(0) + 6],
      ],
      { w: 1.1, ink: C.graphite, alpha: 0.8, passes: 2, seed: sd(), blob: 0 }
    );
    handFit(L, room.sub, maxW, 20, 16, 500);
    L.fillText(room.sub, tx, rowY(1) + 2);

    const line = (l: string) => {
      if (l.startsWith('#')) {
        const t = l.slice(1);
        handFit(L, t, maxW, 20, 16, 700);
        L.fillText(t, tx, rowY(row) + 2);
        stroke(
          L,
          [
            [tx, rowY(row) + 6],
            [tx + L.measureText(t).width, rowY(row) + 5.5],
          ],
          { w: 0.8, ink: C.graphite, alpha: 0.6, passes: 1, seed: sd(), blob: 0 }
        );
      } else {
        const ind = l.length - l.trimStart().length ? 14 : 0;
        const t = l.trim();
        handFit(L, t, maxW - ind, 19, 15, 500);
        L.fillText(t, tx + ind, rowY(row) + 2);
      }
      row++;
    };
    const panel = () => {
      const p = room.panel;
      if (!p) return;
      const start = row;
      handFit(L, p.title, maxW - 10, 20, 16, 700);
      L.fillText(p.title, tx + 4, rowY(row) + 2);
      row++;
      for (const l of p.lines) {
        const ind = l.length - l.trimStart().length ? 14 : 0;
        const t = l.trim();
        handFit(L, t, maxW - 10 - ind, 19, 15, 500);
        L.fillText(t, tx + 4 + ind, rowY(row) + 2);
        row++;
      }
      rBox(
        L,
        rectP(tx - 8, rowY(start) - 16, maxW + 12, rowY(row - 1) - rowY(start) + 24),
        { w: 1, ink: C.graphite, alpha: 0.7, passes: 1, jit: 0.4 }
      );
      row++;
    };
    if (room.panel?.first) panel();
    room.lines.forEach(line);
    if (room.panel && !room.panel.first) {
      row++;
      panel();
    }
  });
  return row;
}

function book(ctx: Ctx, room: Classroom, page: PageRect): void {
  const { x, y, w, h } = page;
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(BOOK_TILT);
  ctx.translate(-cx, -cy);
  castShadow(ctx, (c) => c.rect(x - 11, y + 1, w + 21, h + 10), [
    { dx: 0.8, dy: 1.4, blur: 2, a: 0.55 },
    { dx: 9, dy: 13, blur: 18, a: 0.42 },
  ]);
  // brown paper cover peeking out at left and bottom
  ctx.fillStyle = '#8B6A44';
  ctx.fillRect(x - 11, y + 1, w + 21, h + 10);
  ctx.fillStyle = 'rgba(255,255,255,.08)';
  ctx.fillRect(x - 11, y + 1, w + 21, 2);
  // page stack
  const stack: [number, string][] = [
    [9, '#DCD1B6'],
    [6, '#E6DCC4'],
    [3, '#EEE6D2'],
  ];
  for (const [o, col] of stack) {
    ctx.fillStyle = col;
    ctx.fillRect(x + o - 1, y + o - 3, w, h);
    ctx.strokeStyle = 'rgba(120,100,70,.35)';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(x + o - 1, y + o - 3, w, h);
  }
  ctx.strokeStyle = 'rgba(140,120,90,.4)';
  ctx.lineWidth = 0.35;
  for (let i = 1; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 12, y + h + i * 0.9);
    ctx.lineTo(x + w + i * 0.9, y + h + i * 0.9);
    ctx.lineTo(x + w + i * 0.9, y + 8);
    ctx.stroke();
  }
  // binding strip and stitches
  ctx.fillStyle = '#E2D8C0';
  ctx.fillRect(x - 9, y + 2, 10, h - 2);
  ctx.strokeStyle = 'rgba(120,100,70,.4)';
  ctx.lineWidth = 0.5;
  for (const xx of [x - 7, x - 5, x - 3, x - 1]) {
    ctx.beginPath();
    ctx.moveTo(xx, y + 4);
    ctx.lineTo(xx, y + h);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(90,80,70,.55)';
  ctx.lineWidth = 0.8;
  for (let yy = y + 40; yy < y + h - 20; yy += 96) {
    ctx.beginPath();
    ctx.moveTo(x - 3, yy);
    ctx.lineTo(x - 3, yy + 10);
    ctx.stroke();
  }
  // page corner under the dog-ear
  ctx.fillStyle = '#EFE7D3';
  ctx.beginPath();
  ctx.moveTo(x + w, y + h - 17);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w - 17, y + h);
  ctx.closePath();
  ctx.fill();
  // top page
  const top = (c: Ctx) => {
    c.moveTo(x, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w, y + h - 17);
    c.lineTo(x + w - 17, y + h);
    c.lineTo(x, y + h);
    c.closePath();
  };
  castShadow(ctx, top, [{ dx: 0.3, dy: 0.5, blur: 0.8, a: 0.3 }]);
  paperSurface(ctx, top, room.page, 101, [x, y, w, h]);
  ctx.save();
  ctx.beginPath();
  top(ctx);
  ctx.clip();
  const rows = Math.floor((h - ROW0) / ROW);
  if (room.grid) {
    // squared paper: two squares per writing row
    for (let k = 0; k <= rows * 2 + 1; k++)
      ruledLine(ctx, x, x + w, y + ROW0 + 4 - ROW + (k * ROW) / 2, '#A9CDB8', 200 + k, true);
    ctx.save();
    ctx.strokeStyle = '#A9CDB8';
    ctx.lineWidth = 0.6;
    ctx.globalAlpha = 0.7;
    for (let gx = x + 14; gx < x + w; gx += ROW / 2) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    for (let k = 0; k <= rows; k++)
      ruledLine(ctx, x, x + w, y + ROW0 + ROW * k + 4, '#9DB3D2', 200 + k, true);
  }
  if (room.id === 'us' || room.id === 'uk' || room.id === 'au') {
    // red margin line
    ctx.save();
    ctx.strokeStyle = 'rgba(214,120,120,.65)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x + 48, y);
    ctx.lineTo(x + 48, y + h);
    ctx.stroke();
    ctx.restore();
  }

  pageText(ctx, room, page);

  // figures and the doodle, drawn by hand in pencil
  const fy = y + 368;
  const fig = figureLayout(room.figures[0], room.figures[1]);
  pcl(ctx, (L) => {
    for (const f of fig) {
      L.save();
      L.translate(f.cx, fy);
      L.scale(f.k, f.k);
      L.translate(-f.cx, -fy);
      figure(L, f.type, f.cx, fy);
      L.restore();
    }
  });
  layer(ctx, (L) => doodle(L, room.doodle, x + w - 40, y + h - 40), {
    mask: TX().pencil,
    alpha: 0.85,
  });
  // ghost of an old pencil sum, half rubbed out, between the exercise and the figures
  const gx = x + 190;
  const gy = y + 324;
  layer(
    ctx,
    (L) => {
      L.translate(gx, gy);
      L.rotate(rad(-4));
      L.font = `600 24px ${HAND}`;
      L.fillStyle = C.graphite;
      L.fillText('11/8 + 2 = ?', -60, 0);
    },
    {
      mask: TX().pencil,
      alpha: 0.18,
      post: (L) => {
        L.save();
        L.globalCompositeOperation = 'destination-out';
        L.strokeStyle = 'rgba(0,0,0,.75)';
        L.lineCap = 'round';
        L.lineWidth = 7;
        for (let i = 0; i < 5; i++) {
          L.beginPath();
          L.moveTo(gx - 44 + i * 9, gy - 22 + i * 5);
          L.lineTo(gx + 36 + i * 7, gy - 6 + i * 2);
          L.stroke();
        }
        L.restore();
      },
    }
  );
  // eraser smudge
  ctx.save();
  ctx.translate(gx + 8, gy - 6);
  ctx.rotate(rad(-12));
  let g = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
  g.addColorStop(0, 'rgba(120,114,104,.13)');
  g.addColorStop(1, 'rgba(120,114,104,0)');
  ctx.scale(1.7, 0.55);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, 7);
  ctx.fill();
  ctx.restore();
  // gutter: page curls down into the binding
  g = ctx.createLinearGradient(x, 0, x + 46, 0);
  g.addColorStop(0, 'rgba(60,38,18,.42)');
  g.addColorStop(0.18, 'rgba(60,38,18,.16)');
  g.addColorStop(0.32, 'rgba(255,255,255,.10)');
  g.addColorStop(0.45, 'rgba(60,38,18,.04)');
  g.addColorStop(1, 'rgba(60,38,18,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, 46, h);
  ctx.restore();
  // dog-ear flap with its shadow on the page
  const flap = (c: Ctx) => {
    c.moveTo(x + w, y + h - 17);
    c.lineTo(x + w - 17, y + h);
    c.lineTo(x + w - 16, y + h - 16.2);
    c.closePath();
  };
  castShadow(ctx, flap, [
    { dx: 0.6, dy: 0.9, blur: 1.4, a: 0.35 },
    { dx: 1.6, dy: 2.2, blur: 3, a: 0.18 },
  ]);
  g = ctx.createLinearGradient(x + w - 17, y + h - 17, x + w - 8, y + h - 8);
  g.addColorStop(0, '#E9E1CC');
  g.addColorStop(1, '#F6F0E0');
  ctx.fillStyle = g;
  ctx.beginPath();
  flap(ctx);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.7)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(x + w, y + h - 17);
  ctx.lineTo(x + w - 17, y + h);
  ctx.stroke();
  ctx.restore();
}

/** Top of the book layer in world units (just above the tape on the page's top edge). */
export const BOOK_TOP = 40;

/**
 * The desk in two layers so the book can slide in on its own: the base (wood, pencil,
 * the classroom's desk item, ruler) and the book with the day's page and the place tape.
 * The book layer covers world y from BOOK_TOP down to the bottom edge.
 */
export function deskLayers(
  room: Classroom,
  page: PageRect
): { base: HTMLCanvasElement; book: HTMLCanvasElement } {
  seedStream(1001);
  const [c, x] = worldCanvas(W, H);
  x.drawImage(woodCanvas(), 0, 0, W, H);
  // each classroom's desk is a slightly different wood
  x.save();
  x.globalCompositeOperation = 'soft-light';
  x.globalAlpha = 0.35;
  x.fillStyle = room.desk;
  x.fillRect(0, 0, W, H);
  x.restore();
  timed('props', () => {
    pencilProp(x);
    DESK_ITEMS[room.id](x);
    ruler(x);
  });
  const [b, bx] = worldCanvas(W, H - BOOK_TOP, 0, BOOK_TOP);
  timed('book page', () => book(bx, room, page));
  timed('tape', () => tape(bx, room.place, page.y - 4));
  return { base: c, book: b };
}

/** Tally box (world 96 x 30): "flicks" and three pencil strokes, used ones struck out. */
export const TALLY_BOX = { w: 96, h: 30 };
export function tallyCanvas(used: number): HTMLCanvasElement {
  seedStream(2001);
  const [c, x] = worldCanvas(TALLY_BOX.w, TALLY_BOX.h);
  texText(x, 'flicks', 2, 22, { size: 20, w: 500 });
  const marks: [number, number, number, number, number][] = [
    [52, 6, 53, 24, 41],
    [61, 5, 62, 24, 42],
    [70, 6, 69, 24, 43],
  ];
  marks.forEach(([x0, y0, x1, y1, s], i) => {
    pencilLine(x, [[x0, y0], [x1, y1]], 2.2, i < used ? 0.35 : 0.9, s);
  });
  if (used > 0) {
    const end = 52 + (used - 1) * 9 + 6;
    pencilLine(x, [[47, 19], [end, 9]], 1.8, 0.9, 49 + used);
  }
  return c;
}

/**
 * Window light as two overlays: one multiplies (vignette), one screens (warm glow).
 * Pure soft gradients, so they are painted at 1 px per world unit and stretched; at full
 * render resolution they would cost two whole-screen textures for no visible gain.
 */
export function lightCanvases(): { mul: HTMLCanvasElement; scr: HTMLCanvasElement } {
  const flat = (): [HTMLCanvasElement, Ctx] => {
    const c = makeCanvas(W, H);
    const x = c.getContext('2d');
    if (!x) throw new Error('2d canvas unavailable');
    return [c, x];
  };
  const [m, mx] = flat();
  lightMultiply(mx);
  const [s, sx] = flat();
  lightScreen(sx);
  return { mul: m, scr: s };
}
