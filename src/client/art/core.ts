/**
 * Procedural art engine: textures, pencil/ink strokes, soft shadows.
 * Ported from the approved "A real desk" mockup. Everything draws in 360x640 world units
 * onto canvases whose backing store is scaled by the render resolution `res()`.
 */

export const W = 360;
export const H = 640;

let RES = 2;
/** Render resolution: backing-store pixels per world unit. Set once at boot. */
export function setRes(r: number): void {
  RES = r;
}
export function res(): number {
  return RES;
}

export type Pt = [number, number];
export type Ctx = CanvasRenderingContext2D;

export const C = {
  paper: '#F7F2E4',
  graphite: '#4A4A4A',
  blue: '#1F3F99',
  hl: '#F5D547',
  red: '#D0312D',
  ink: '#2B2118',
};

/**
 * Handwriting stack. Caveat has no CJK glyphs (and misses a few symbols such as ₦ and ①),
 * so the browser falls through, glyph by glyph, to a system font with a pen-like weight:
 * Klee (macOS), then rounded / plain Japanese gothics on other systems.
 */
export const HAND =
  'Caveat, Klee, "Hiragino Maru Gothic ProN", "Yu Gothic", "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans JP", sans-serif';
export const SERIF = '"Crimson Pro", Georgia, serif';

export const rad = (d: number): number => (d * Math.PI) / 180;
export const cl = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export function rot2(x: number, y: number, a: number): Pt {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}

/* ---------------- random + noise ---------------- */

export function RNG(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type NoiseFn = ((x: number, y: number, per?: number) => number) & {
  fbm: (x: number, y: number, o?: number, per?: number) => number;
};

export function Noise(seed: number): NoiseFn {
  const r = RNG(seed);
  const p = new Uint8Array(512);
  const g = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    p[i] = i;
    g[i] = r();
  }
  for (let i = 255; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    const t = p[i]!;
    p[i] = p[j]!;
    p[j] = t;
  }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i]!;
  const f = ((x: number, y: number, per = 256) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const m = per - 1;
    const X = xi & m;
    const Y = yi & m;
    const X1 = (xi + 1) & m;
    const Y1 = (yi + 1) & m;
    const a = g[p[p[X]! + Y]!]!;
    const b = g[p[p[X1]! + Y]!]!;
    const c = g[p[p[X]! + Y1]!]!;
    const d = g[p[p[X1]! + Y1]!]!;
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }) as NoiseFn;
  f.fbm = (x, y, o = 4, per = 256) => {
    let s = 0;
    let am = 0.5;
    let n = 0;
    for (let i = 0; i < o; i++) {
      s += am * f(x, y, per);
      n += am;
      x *= 2;
      y *= 2;
      per = Math.min(256, per * 2);
      am *= 0.5;
    }
    return s / n;
  };
  return f;
}

let SEQ = 1;
/** Deterministic seed stream; reset with `seedStream` before each drawing. */
export function sd(): number {
  SEQ = (SEQ * 48271 + 11) % 2147483647;
  return SEQ;
}
export function seedStream(n: number): void {
  SEQ = n;
}

/* ---------------- canvas helpers ---------------- */

export function makeCanvas(wPx: number, hPx: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(wPx));
  c.height = Math.max(1, Math.round(hPx));
  return c;
}

function ctx2d(c: HTMLCanvasElement): Ctx {
  const x = c.getContext('2d');
  if (!x) throw new Error('2d canvas unavailable');
  return x;
}

/**
 * A canvas covering `w`x`h` world units at the render resolution, with the world origin at
 * (ox, oy). Drawing in world coordinates lands in the right pixels.
 */
export function worldCanvas(
  w: number,
  h: number,
  ox = 0,
  oy = 0
): [HTMLCanvasElement, Ctx] {
  const c = makeCanvas(w * RES, h * RES);
  const x = ctx2d(c);
  x.setTransform(RES, 0, 0, RES, -ox * RES, -oy * RES);
  return [c, x];
}

export function blit(
  ctx: Ctx,
  c: HTMLCanvasElement,
  mode: GlobalCompositeOperation = 'source-over',
  alpha = 1
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = mode;
  ctx.globalAlpha = alpha;
  ctx.drawImage(c, 0, 0);
  ctx.restore();
}

/** Fills `o` with the pixel's [r, g, b, a] (one shared array, no allocation per pixel). */
type TileFn = (i: number, j: number, n: NoiseFn, r: () => number, o: number[]) => void;

function tile(size: number, seed: number, fn: TileFn): HTMLCanvasElement {
  const c = makeCanvas(size, size);
  const x = ctx2d(c);
  const id = x.createImageData(size, size);
  const d = id.data;
  const n = Noise(seed);
  const r = RNG(seed + 1);
  const o = [0, 0, 0, 0];
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = (j * size + i) * 4;
      fn(i, j, n, r, o);
      d[k] = o[0]!;
      d[k + 1] = o[1]!;
      d[k + 2] = o[2]!;
      d[k + 3] = o[3]!;
    }
  x.putImageData(id, 0, 0);
  return c;
}

const set = (o: number[], a: number, b: number, c: number, d: number): void => {
  o[0] = a;
  o[1] = b;
  o[2] = c;
  o[3] = d;
};

/** A repeating pattern drawn at device pixels, whatever the current transform. */
export function devPat(ctx: Ctx, t: HTMLCanvasElement): CanvasPattern | string {
  const p = ctx.createPattern(t, 'repeat');
  if (!p) return '#000';
  try {
    p.setTransform(new DOMMatrix().scale(1 / RES));
  } catch {
    /* older engines: pattern stays at texture scale */
  }
  return p;
}

type Textures = {
  paper: HTMLCanvasElement;
  pencil: HTMLCanvasElement;
  ink: HTMLCanvasElement;
  hl: HTMLCanvasElement;
  speck: HTMLCanvasElement;
  stamp: HTMLCanvasElement;
  foil: HTMLCanvasElement;
};
let TXC: Textures | null = null;

const TX_NAMES = ['paper', 'pencil', 'ink', 'hl', 'speck', 'stamp', 'foil'] as const;

/** The grain tiles if built (for the per-viewer cache). */
export function builtTX(): Record<string, HTMLCanvasElement> | null {
  return TXC ? { ...TXC } : null;
}

/** Use cached grain tiles instead of painting them. Ignored unless all are present. */
export function seedTX(tiles: Record<string, HTMLCanvasElement | null>): void {
  if (TXC || !TX_NAMES.every((k) => tiles[k])) return;
  const t = tiles as Record<(typeof TX_NAMES)[number], HTMLCanvasElement>;
  TXC = {
    paper: t.paper,
    pencil: t.pencil,
    ink: t.ink,
    hl: t.hl,
    speck: t.speck,
    stamp: t.stamp,
    foil: t.foil,
  };
}

/** Small tiling textures (paper tooth, graphite grain, ink, highlighter, ...), built once. */
export function TX(): Textures {
  if (TXC) return TXC;
  const S = 256;
  TXC = {
    paper: tile(512, 3, (i, j, n, r, o) => {
      const f = n.fbm(i / 32, j / 32, 4, 16);
      const v = 250 - 14 * f - 7 * r() - (r() < 0.004 ? 22 : 0);
      set(o, v + 3, v + 1, v - 4, 255);
    }),
    pencil: tile(S, 5, (i, j, n, r, o) => {
      const tooth = n.fbm(i / 2.2, j / 2.2, 2, 128);
      set(o, 0, 0, 0, 255 * cl(0.15 + 1.1 * tooth * 0.9 + 0.35 * r() - 0.1));
    }),
    ink: tile(S, 7, (i, j, n, r, o) =>
      set(o, 0, 0, 0, 255 * cl(0.8 + 0.25 * n(i / 3, j / 3, 64) + 0.1 * r() - 0.05))
    ),
    hl: tile(S, 9, (i, j, n, r, o) =>
      set(o, 0, 0, 0, 255 * cl(0.86 + 0.2 * n(i / 40, j / 1.6, 8) + 0.06 * r()))
    ),
    speck: tile(S, 13, (_i, _j, _n, r, o) => {
      const d = r() < 0.012 ? 60 : 0;
      const v = 245 - d - 8 * r();
      set(o, v, v - 1, v - 4, 255);
    }),
    stamp: tile(S, 17, (i, j, n, r, o) => {
      const f = n.fbm(i / 18, j / 18, 3, 16);
      const sp = r();
      set(o, 0, 0, 0, 255 * cl((f - 0.2) * 3.6) * (sp < 0.04 ? 0.3 : 1));
    }),
    foil: tile(128, 19, (i, j, n, r, o) => {
      const v = 200 + 40 * n(i / 3, j / 3, 64) + 15 * r();
      set(o, v, v, v, 255);
    }),
  };
  return TXC;
}

/** Soft shadow of a path only: the shape is drawn far away, its shadow lands in place. */
export type ShadowLayer = { dx: number; dy: number; blur: number; a: number };
export function castShadow(
  ctx: Ctx,
  pathFn: (c: Ctx) => void,
  layers: ShadowLayer[]
): void {
  const M = ctx.getTransform();
  const FAR = 20000;
  ctx.save();
  ctx.setTransform(new DOMMatrix().translateSelf(-FAR, 0).multiplySelf(M));
  for (const L of layers) {
    ctx.shadowColor = `rgba(34,20,10,${L.a})`;
    ctx.shadowBlur = L.blur * RES;
    ctx.shadowOffsetX = FAR + L.dx * RES;
    ctx.shadowOffsetY = L.dy * RES;
    ctx.beginPath();
    pathFn(ctx);
    ctx.fillStyle = '#000';
    ctx.fill();
  }
  ctx.restore();
}

/** Draw into a scratch layer, optionally mask it with a texture, then composite it. */
export function layer(
  ctx: Ctx,
  fn: (L: Ctx) => void,
  opts: {
    mask?: HTMLCanvasElement | null;
    mode?: GlobalCompositeOperation;
    alpha?: number;
    post?: (L: Ctx) => void;
  } = {}
): void {
  const { mask = null, mode = 'multiply', alpha = 1, post } = opts;
  const c = makeCanvas(ctx.canvas.width, ctx.canvas.height);
  try {
    const x = ctx2d(c);
    x.setTransform(ctx.getTransform());
    fn(x);
    if (post) post(x);
    if (mask) {
      x.save();
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'destination-in';
      x.fillStyle = x.createPattern(mask, 'repeat') ?? '#000';
      x.fillRect(0, 0, c.width, c.height);
      x.restore();
    }
    blit(ctx, c, mode, alpha);
  } finally {
    releaseCanvas(c);
  }
}

/**
 * Free a scratch canvas's pixels now. Mobile WebKit counts every canvas against a fixed
 * canvas-memory budget until the garbage collector runs; a full-screen scratch layer at
 * render resolution 3 is 8 MB, so a dozen of them in a row could use the budget up and
 * make the next getContext('2d') fail.
 */
export function releaseCanvas(c: HTMLCanvasElement): void {
  c.width = 0;
  c.height = 0;
}

export function poly(ctx: Ctx, pts: Pt[]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

export function fillP(ctx: Ctx, P: Pt[], col: string): void {
  ctx.fillStyle = col;
  poly(ctx, P);
  ctx.fill();
}

export function fitFont(
  ctx: Ctx,
  txt: string,
  max: number,
  size: number,
  min: number,
  w: number,
  fam: string
): number {
  let s = size;
  ctx.font = `${w} ${s}px ${fam}`;
  while (s > min && ctx.measureText(txt).width > max) {
    s -= 0.5;
    ctx.font = `${w} ${s}px ${fam}`;
  }
  return s;
}

/** Graphite or ink text pressed through a texture. */
export function texText(
  ctx: Ctx,
  txt: string,
  x: number,
  y: number,
  o: {
    size?: number;
    w?: number;
    fam?: string;
    col?: string;
    mask?: HTMLCanvasElement;
    align?: CanvasTextAlign;
    rotate?: number;
    alpha?: number;
    max?: number;
    min?: number;
  } = {}
): void {
  const {
    size = 20,
    w = 600,
    fam = HAND,
    col = C.graphite,
    mask = TX().pencil,
    align = 'left',
    rotate = 0,
    alpha = 1,
    max = 0,
    min = 16,
  } = o;
  layer(
    ctx,
    (L) => {
      L.translate(x, y);
      L.rotate(rotate);
      if (max) fitFont(L, txt, max, size, min, w, fam);
      else L.font = `${w} ${size}px ${fam}`;
      L.textAlign = align;
      L.fillStyle = col;
      L.fillText(txt, 0, 0);
    },
    { mask, alpha }
  );
}

/* ---------------- rough line engine ---------------- */

type DPt = [number, number, number];
export function densify(pts: Pt[], step: number): DPt[] {
  const out: DPt[] = [];
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(d / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, s + d * t]);
    }
    s += d;
  }
  const l = pts[pts.length - 1]!;
  out.push([l[0], l[1], s]);
  return out;
}

function smooth1(r: () => number, L: number, wl: number): (s: number) => number {
  const n = Math.ceil(L / wl) + 3;
  const k = Array.from({ length: n }, () => r() * 2 - 1);
  return (s) => {
    const u = Math.max(0, s) / wl;
    const i = Math.min(n - 2, Math.floor(u));
    const f = u - i;
    const t = f * f * (3 - 2 * f);
    const a = k[i]!;
    return a + (k[i + 1]! - a) * t;
  };
}

export type StrokeOpts = {
  w?: number;
  ink?: string;
  alpha?: number;
  passes?: number;
  jit?: number;
  bow?: number;
  seed?: number;
  blob?: number;
  wl?: number;
  taper?: number;
};

/** One hand-made line: wobble, pressure, tapered ends, an optional second pass. */
export function stroke(ctx: Ctx, pts: Pt[], opts: StrokeOpts = {}): void {
  const o = {
    w: 1.3,
    ink: C.blue,
    alpha: 0.92,
    passes: 2,
    jit: 0.6,
    bow: 1,
    seed: 1,
    blob: 0.12,
    wl: 28,
    taper: 1,
    ...opts,
  };
  if (pts.length < 2) return;
  const D = densify(pts, 1.6);
  const L = D[D.length - 1]![2];
  if (L < 0.3) return;
  ctx.fillStyle = o.ink;
  for (let p = 0; p < o.passes; p++) {
    const r = RNG(o.seed * 9973 + p * 7919 + 13);
    const jx = smooth1(r, L, o.wl);
    const jy = smooth1(r, L, o.wl);
    const pr = smooth1(r, L, 12);
    const bow = (r() * 2 - 1) * o.bow * Math.min(2.4, L * 0.03);
    const amp = o.jit * (p ? 1.5 : 1);
    const e0 = (r() * 2 - 0.6) * (p ? 1.6 : 0.6);
    const e1 = (r() * 2 - 0.6) * (p ? 2 : 0.8);
    const wm = p ? 0.6 : 1;
    const Q = D.map(([x, y, s], i) => {
      const a = D[Math.max(0, i - 1)]!;
      const b = D[Math.min(D.length - 1, i + 1)]!;
      let tx = b[0] - a[0];
      let ty = b[1] - a[1];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      const bo = bow * Math.sin((Math.PI * s) / L);
      return [
        x - ty * bo + jx(s) * amp,
        y + tx * bo + jy(s + 37) * amp,
        tx,
        ty,
        s,
      ] as [number, number, number, number, number];
    });
    const q0 = Q[0]!;
    q0[0] -= q0[2] * e0;
    q0[1] -= q0[3] * e0;
    const q = Q[Q.length - 1]!;
    q[0] += q[2] * e1;
    q[1] += q[3] * e1;
    const left: Pt[] = [];
    const right: Pt[] = [];
    for (const [x, y, tx, ty, s] of Q) {
      let w = o.w * wm * (0.78 + 0.36 * (pr(s) * 0.5 + 0.5));
      const t0 = Math.min(1, (s + 1.2) / (2.5 * o.taper));
      const t1 = Math.min(1, (L - s + 0.5) / (5 * o.taper));
      w *= Math.max(0.3, Math.min(t0, t1));
      const h = w / 2;
      left.push([x - ty * h, y + tx * h]);
      right.push([x + ty * h, y - tx * h]);
    }
    ctx.globalAlpha = o.alpha * (p ? 0.72 : 1);
    ctx.beginPath();
    left.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    for (let i = right.length - 1; i >= 0; i--)
      ctx.lineTo(right[i]![0], right[i]![1]);
    ctx.closePath();
    ctx.fill();
  }
  const rb = RNG(o.seed + 4242);
  if (rb() < o.blob) {
    ctx.globalAlpha = Math.min(1, o.alpha + 0.05);
    const at = rb() < 0.65 ? D[0]! : D[D.length - 1]!;
    ctx.beginPath();
    ctx.arc(at[0], at[1], o.w * (0.62 + rb() * 0.3), 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function ellPts(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  n = 48,
  a0 = 0,
  turns = 1
): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n * turns; i++) {
    const t = a0 + (i / n) * Math.PI * 2;
    out.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
  }
  return out;
}

/** Hand-drawn ellipse that overshoots its start a little. */
export function rEll(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  o: StrokeOpts & { turns?: number } = {}
): void {
  const r = RNG((o.seed ?? sd()) + 3);
  const a0 = r() * 6.28;
  const dr = (r() - 0.5) * 0.06;
  const n = Math.max(24, Math.round((rx + ry) * 1.2));
  const pts: Pt[] = [];
  const turns = o.turns ?? 1.1;
  for (let i = 0; i <= n * turns; i++) {
    const t = a0 + (i / n) * Math.PI * 2;
    const k = 1 + dr * (i / n);
    pts.push([cx + rx * k * Math.cos(t), cy + ry * k * Math.sin(t)]);
  }
  stroke(ctx, pts, { passes: 1, bow: 0, ...o });
}

/** Closed polygon drawn as separate slightly overshooting strokes. */
export function rBox(ctx: Ctx, P: Pt[], o: StrokeOpts = {}): void {
  const n = P.length;
  for (let i = 0; i < n; i++) {
    const a = P[i]!;
    const b = P[(i + 1) % n]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    const e = 1.2;
    stroke(
      ctx,
      [
        [a[0] - (dx / l) * e, a[1] - (dy / l) * e],
        [b[0] + (dx / l) * e, b[1] + (dy / l) * e],
      ],
      { seed: sd(), ...o }
    );
  }
}

export const rectP = (x: number, y: number, w: number, h: number): Pt[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

export function rrP(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  n = 4
): Pt[] {
  const out: Pt[] = [];
  const cs: [number, number, number][] = [
    [x + w - r, y + r, -90],
    [x + w - r, y + h - r, 0],
    [x + r, y + h - r, 90],
    [x + r, y + r, 180],
  ];
  for (const [cx, cy, a] of cs)
    for (let i = 0; i <= n; i++) {
      const t = rad(a + (90 * i) / n);
      out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
    }
  return out;
}

export function hatch(
  ctx: Ctx,
  P: Pt[],
  opts: {
    angle?: number;
    gap?: number;
    w?: number;
    ink?: string;
    alpha?: number;
    jit?: number;
    seed?: number;
    inset?: number;
  } = {}
): void {
  const o = {
    angle: -45,
    gap: 3,
    w: 0.7,
    ink: C.graphite,
    alpha: 0.75,
    jit: 0.25,
    seed: sd(),
    inset: 0.5,
    ...opts,
  };
  const a = rad(o.angle);
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const q: Pt[] = P.map(([x, y]) => [x * ca + y * sa, -x * sa + y * ca]);
  const ys = q.map((p) => p[1]);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const r = RNG(o.seed);
  let k = 0;
  const B = (x: number, yy: number): Pt => [x * ca - yy * sa, x * sa + yy * ca];
  for (
    let y = y0 + o.gap * (0.3 + r() * 0.5);
    y < y1;
    y += o.gap * (0.82 + r() * 0.36)
  ) {
    const xs: number[] = [];
    for (let i = 0; i < q.length; i++) {
      const [ax, ay] = q[i]!;
      const [bx, by] = q[(i + 1) % q.length]!;
      if ((ay <= y && by > y) || (by <= y && ay > y))
        xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((m, n) => m - n);
    for (let j = 0; j + 1 < xs.length; j += 2) {
      const xa = xs[j]! + o.inset * r() * 1.6;
      const xb = xs[j + 1]! - o.inset * r() * 1.6;
      if (xb - xa < 0.8) continue;
      const yb = y + (r() - 0.5) * o.gap * 0.25;
      stroke(ctx, [B(xa, y), B(xb, yb)], {
        w: o.w,
        ink: o.ink,
        alpha: o.alpha * (0.8 + r() * 0.3),
        passes: 1,
        jit: o.jit,
        bow: 0.5,
        seed: o.seed * 31 + k++ * 7,
        blob: 0,
        wl: 16,
        taper: 0.4,
      });
    }
  }
}

/** Ballpoint pass (ink texture). */
export function inkPass(ctx: Ctx, fn: (L: Ctx) => void, alpha = 1): void {
  layer(ctx, fn, { mask: TX().ink, mode: 'multiply', alpha });
}
/** Pencil pass (graphite texture). */
export function pcl(ctx: Ctx, fn: (L: Ctx) => void, alpha = 1): void {
  layer(ctx, fn, { mask: TX().pencil, mode: 'multiply', alpha });
}

export function pencilLine(
  ctx: Ctx,
  pts: Pt[],
  w = 1.4,
  alpha = 0.85,
  seed = 1
): void {
  pcl(ctx, (L) =>
    stroke(L, pts, {
      w,
      ink: C.graphite,
      alpha,
      passes: 2,
      jit: 0.25,
      bow: 0.4,
      seed,
      blob: 0,
      wl: 30,
    })
  );
}

/* ---------------- paper ---------------- */

/** Paper surface: tone, grain, formation and a few fibres, clipped to a path. */
export function paperSurface(
  ctx: Ctx,
  pathFn: (c: Ctx) => void,
  tone: string,
  seed: number,
  b: [number, number, number, number]
): void {
  const r = RNG(seed);
  ctx.save();
  ctx.beginPath();
  pathFn(ctx);
  ctx.clip();
  ctx.fillStyle = tone;
  ctx.fillRect(b[0] - 20, b[1] - 20, b[2] + 40, b[3] + 40);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = devPat(ctx, TX().paper);
  ctx.fillRect(b[0] - 20, b[1] - 20, b[2] + 40, b[3] + 40);
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 26; i++) {
    const fx = b[0] + r() * b[2];
    const fy = b[1] + r() * b[3];
    const l = 2 + r() * 6;
    const a = r() * 6.28;
    const blue = r() < 0.18;
    ctx.strokeStyle = blue ? 'rgba(70,95,160,.22)' : 'rgba(140,124,96,.2)';
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(
      fx + Math.cos(a) * l * 0.5 + (r() - 0.5) * 2,
      fy + Math.sin(a) * l * 0.5 + (r() - 0.5) * 2,
      fx + Math.cos(a) * l,
      fy + Math.sin(a) * l
    );
    ctx.stroke();
  }
  ctx.restore();
}

/** Printed ruled line: slightly uneven ink, optionally curving down into the gutter. */
export function ruledLine(
  ctx: Ctx,
  x0: number,
  x1: number,
  y: number,
  col: string,
  seed: number,
  curl: boolean
): void {
  const n = Noise(seed);
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = 0.75;
  const yy = (v: number) =>
    y +
    0.25 * Math.sin(v * 0.02 + seed) -
    (curl ? 1.6 * Math.exp(-(v - x0) / 9) : 0);
  for (let x = x0; x < x1; x += 5) {
    ctx.globalAlpha = 0.45 + 0.45 * n(x * 0.05, seed * 0.1);
    ctx.beginPath();
    ctx.moveTo(x, yy(x));
    ctx.lineTo(Math.min(x1, x + 5.2), yy(x + 5));
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------------- highlighter ---------------- */

export function arcPts(
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number,
  n = 40
): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = rad(a0 + ((a1 - a0) * i) / n);
    return [cx + r * Math.cos(t), cy + r * Math.sin(t)] as Pt;
  });
}

/** One chisel-tip highlighter pass: translucent body, saturated edges, streaks. */
export function hlStroke(
  ctx: Ctx,
  pts: Pt[],
  wid: number,
  seed: number,
  alpha = 0.6,
  col = C.hl,
  edge = '#E9B915'
): void {
  layer(
    ctx,
    (L) => {
      const D = densify(pts, 1.5);
      const r = RNG(seed);
      const n = Noise(seed);
      const left: Pt[] = [];
      const right: Pt[] = [];
      const tan = (i: number): Pt => {
        const a = D[Math.max(0, i - 1)]!;
        const b = D[Math.min(D.length - 1, i + 1)]!;
        const tx = b[0] - a[0];
        const ty = b[1] - a[1];
        const tl = Math.hypot(tx, ty) || 1;
        return [tx / tl, ty / tl];
      };
      D.forEach(([x, y], i) => {
        const [tx, ty] = tan(i);
        const h = (wid / 2) * (1 + 0.04 * (n(i * 0.05, 1) - 0.5));
        const sl = (i === 0 ? -1 : i === D.length - 1 ? 1 : 0) * wid * 0.28;
        left.push([x - ty * h + tx * sl, y + tx * h + ty * sl]);
        right.push([x + ty * h - tx * sl, y - tx * h - ty * sl]);
      });
      L.fillStyle = col;
      L.globalAlpha = alpha;
      poly(L, [...left, ...right.slice().reverse()]);
      L.fill();
      L.globalAlpha = 0.55;
      L.strokeStyle = edge;
      L.lineWidth = 1.1;
      for (const side of [left, right]) {
        L.beginPath();
        side.forEach(([x, y], i) => (i ? L.lineTo(x, y) : L.moveTo(x, y)));
        L.stroke();
      }
      L.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 5; k++) {
        const o = (r() - 0.5) * wid * 0.8;
        L.globalAlpha = 0.1 + r() * 0.15;
        L.lineWidth = 0.5 + r() * 0.8;
        L.beginPath();
        D.forEach(([x, y], i) => {
          const [tx, ty] = tan(i);
          const px = x - ty * o;
          const py = y + tx * o;
          if (i) L.lineTo(px, py);
          else L.moveTo(px, py);
        });
        L.stroke();
      }
    },
    { mode: 'multiply' }
  );
}

/* ---------------- shared small art ---------------- */

/** A red-pen tick mark. */
export function tick(ctx: Ctx, x: number, y: number, seed: number): void {
  layer(
    ctx,
    (L) => {
      stroke(
        L,
        [
          [x, y],
          [x + 5, y + 6.5],
          [x + 11, y + 13],
        ],
        { w: 3, ink: '#B7212A', alpha: 0.95, passes: 1, jit: 0.25, bow: 0.6, seed, blob: 1, wl: 20, taper: 0.6 }
      );
      stroke(
        L,
        [
          [x + 11, y + 13],
          [x + 20, y - 1],
          [x + 35, y - 17],
        ],
        { w: 2.6, ink: '#B7212A', alpha: 0.92, passes: 1, jit: 0.25, bow: 0.8, seed: seed + 1, blob: 0, wl: 30, taper: 1.6 }
      );
      L.fillStyle = 'rgba(120,10,20,.85)';
      L.beginPath();
      L.ellipse(x + 0.3, y + 0.2, 2.1, 1.7, 0.6, 0, 7);
      L.fill();
    },
    { mask: TX().ink }
  );
}

/** A red-pen cross. */
export function cross(ctx: Ctx, x: number, y: number, seed: number): void {
  layer(
    ctx,
    (L) => {
      const o = { w: 2.6, ink: '#B7212A', alpha: 0.95, passes: 1, jit: 0.3, bow: 0.6, blob: 0, taper: 1 };
      stroke(L, [[x, y - 8], [x + 20, y + 12]], { ...o, seed });
      stroke(L, [[x + 20, y - 9], [x + 1, y + 13]], { ...o, seed: seed + 1 });
    },
    { mask: TX().ink }
  );
}

/** Soft warm window light from the top-left, used as a multiply + screen overlay. */
export function lightMultiply(ctx: Ctx): void {
  const g = ctx.createRadialGradient(-40, -60, 40, -40, -60, 860);
  g.addColorStop(0, 'rgb(255,255,255)');
  g.addColorStop(0.45, 'rgb(246,240,232)');
  g.addColorStop(1, 'rgb(168,150,134)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
export function lightScreen(ctx: Ctx): void {
  const g = ctx.createRadialGradient(-20, -40, 10, -20, -40, 520);
  g.addColorStop(0, 'rgba(255,206,140,.26)');
  g.addColorStop(1, 'rgba(255,206,140,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
export function applyLight(ctx: Ctx): void {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  lightMultiply(ctx);
  ctx.globalCompositeOperation = 'screen';
  lightScreen(ctx);
  ctx.restore();
}
