/**
 * Paper overlays: the result slip (test-paper slip held by a paperclip) and the board
 * (a class register page). Each renders to a full 360x640 canvas, transparent around the
 * paper, and is re-rendered when its data changes.
 */
import type { PieceKind } from '../../shared/pieces.ts';
import { pieceName } from '../../shared/pieces.ts';
import {
  C,
  castShadow,
  cross,
  devPat,
  fitFont,
  H,
  HAND,
  hlStroke,
  inkPass,
  layer,
  paperSurface,
  pcl,
  pencilLine,
  rad,
  res,
  RNG,
  ruledLine,
  sd,
  seedStream,
  SERIF,
  stroke,
  texText,
  tick,
  TX,
  W,
  worldCanvas,
  type Ctx,
  type Pt,
} from './core.ts';
import { drawPiece } from './pieces.ts';

/* ---------------- shared bits ---------------- */

const CLIP_BACK = 'M86 52V98Q86 106 94 106Q102 106 102 98V60';
const CLIP_FRONT = 'M102 60Q102 54 96 54Q90 54 90 60V92';

function wire(ctx: Ctx, d: string, shadow: boolean): void {
  const p = new Path2D(d);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (shadow) {
    ctx.save();
    ctx.strokeStyle = 'rgba(30,26,20,.35)';
    ctx.lineWidth = 2.6;
    ctx.filter = `blur(${1.2 * res()}px)`;
    ctx.translate(1.6, 2.4);
    ctx.stroke(p);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(30,26,20,.45)';
    ctx.lineWidth = 2.4;
    ctx.translate(0.5, 0.8);
    ctx.stroke(p);
    ctx.restore();
  }
  ctx.strokeStyle = '#5E6670';
  ctx.lineWidth = 2.7;
  ctx.stroke(p);
  ctx.strokeStyle = '#A9B1B9';
  ctx.lineWidth = 1.9;
  ctx.stroke(p);
  ctx.strokeStyle = '#E9EEF2';
  ctx.lineWidth = 0.8;
  ctx.save();
  ctx.translate(-0.45, -0.45);
  ctx.stroke(p);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.95)';
  ctx.lineWidth = 0.35;
  ctx.save();
  ctx.translate(-0.6, -0.6);
  ctx.stroke(p);
  ctx.restore();
  ctx.restore();
}

/** Round rubber stamp, two or one lines of capitals. */
function stamp(ctx: Ctx, cx: number, cy: number, ang: number, lines: string[], stars: boolean): void {
  layer(
    ctx,
    (L) => {
      L.translate(cx, cy);
      L.rotate(rad(ang));
      L.strokeStyle = '#A51F2B';
      L.fillStyle = '#A51F2B';
      L.lineWidth = 4.2;
      L.beginPath();
      L.arc(0, 0, 54, 0, 7);
      L.stroke();
      L.lineWidth = 1.6;
      L.beginPath();
      L.arc(0, 0, 46, 0, 7);
      L.stroke();
      if (stars)
        for (const [sx, sy, s] of [
          [0, -31, 6],
          [-17, -27, 4.2],
          [17, -27, 4.2],
        ] as const) {
          L.beginPath();
          for (let i = 0; i < 10; i++) {
            const an = -Math.PI / 2 + (i * Math.PI) / 5;
            const rr = i % 2 ? s * 0.42 : s;
            L.lineTo(sx + rr * Math.cos(an), sy + rr * Math.sin(an));
          }
          L.closePath();
          L.fill();
        }
      L.textAlign = 'center';
      const [a = '', b = ''] = lines;
      // the circle narrows towards the bottom, so the second line gets less room
      for (const [t, y, max] of [
        [a, 4, 80],
        [b, 28, 62],
      ] as const) {
        let s = 22;
        L.font = `700 ${s}px ${SERIF}`;
        L.letterSpacing = '1.5px';
        while (s > 12 && L.measureText(t).width > max) {
          s -= 0.5;
          L.font = `700 ${s}px ${SERIF}`;
        }
        L.fillText(t, 2, y);
      }
      L.letterSpacing = '0px';
      L.lineWidth = 1.2;
      L.beginPath();
      L.moveTo(-30, 10);
      L.lineTo(30, 10);
      L.stroke();
    },
    {
      mask: TX().stamp,
      mode: 'multiply',
      alpha: 0.92,
      post: (L) => {
        L.save();
        L.setTransform(1, 0, 0, 1, 0, 0);
        L.globalCompositeOperation = 'destination-out';
        const R = res();
        const g = L.createLinearGradient((cx - 50) * R, (cy - 50) * R, (cx + 60) * R, (cy + 50) * R);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.6, 'rgba(0,0,0,.15)');
        g.addColorStop(1, 'rgba(0,0,0,.55)');
        L.fillStyle = g;
        L.fillRect(0, 0, L.canvas.width, L.canvas.height);
        L.restore();
      },
    }
  );
}

function starPts(R: number, r: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const an = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r : R;
    pts.push([Math.cos(an) * rr, Math.sin(an) * rr]);
  }
  return pts;
}

/** Embossed gold-foil star sticker with one lifted point. */
export function star(ctx: Ctx, cx: number, cy: number, ang: number, R = 46, label = ''): void {
  const pts = starPts(R, R / 2);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rad(ang));
  const k = R / 46;
  const rounded = (c: Ctx) => {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i + n - 1) % n]!;
      const p1 = pts[i]!;
      const p2 = pts[(i + 1) % n]!;
      const m0: Pt = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      if (i === 0) c.moveTo(m0[0], m0[1]);
      c.arcTo(p1[0], p1[1], (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (i % 2 ? 2 : 3.2) * k);
    }
    c.closePath();
  };
  castShadow(ctx, rounded, [
    { dx: 0.5, dy: 0.8, blur: 1, a: 0.4 },
    { dx: 1.6 * k, dy: 2.6 * k, blur: 3.5 * k, a: 0.22 },
  ]);
  const lift = [pts[1]!, pts[2]!, pts[3]!];
  castShadow(
    ctx,
    (c) => {
      c.moveTo(lift[0]![0], lift[0]![1]);
      c.lineTo(lift[1]![0], lift[1]![1]);
      c.lineTo(lift[2]![0], lift[2]![1]);
      c.closePath();
    },
    [{ dx: 2.6 * k, dy: 3.8 * k, blur: 3.5 * k, a: 0.3 }]
  );
  ctx.save();
  ctx.beginPath();
  rounded(ctx);
  ctx.clip();
  // ten facets, each lit by its angle to the window light
  const Lg = rad(-135);
  for (let i = 0; i < 10; i++) {
    const p1 = pts[i]!;
    const p2 = pts[(i + 1) % 10]!;
    const mid = Math.atan2((p1[1] + p2[1]) / 2, (p1[0] + p2[0]) / 2);
    const lum = 0.5 + 0.5 * Math.cos(mid - Lg) * (i % 2 ? 0.8 : 1);
    const c0 = [150, 100, 24];
    const c1 = [255, 232, 150];
    const col = c0.map((v, j) => Math.round(v + ((c1[j] ?? v) - v) * lum));
    ctx.fillStyle = `rgb(${col.join(',')})`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(p1[0] * 1.2, p1[1] * 1.2);
    ctx.lineTo(p2[0] * 1.2, p2[1] * 1.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = devPat(ctx, TX().foil);
  ctx.fillRect(-R - 4, -R - 4, R * 2 + 8, R * 2 + 8);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'overlay';
  const g = ctx.createConicGradient(rad(20), 0, 0);
  (
    [
      [0, 'rgba(255,255,255,.0)'],
      [0.12, 'rgba(255,250,220,.55)'],
      [0.3, 'rgba(120,80,0,.25)'],
      [0.55, 'rgba(255,250,220,.4)'],
      [0.75, 'rgba(100,70,0,.2)'],
      [1, 'rgba(255,255,255,0)'],
    ] as const
  ).forEach(([o, cc]) => g.addColorStop(o, cc));
  ctx.fillStyle = g;
  ctx.fillRect(-R - 4, -R - 4, R * 2 + 8, R * 2 + 8);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(255,248,215,.28)';
  ctx.beginPath();
  ctx.moveTo(lift[0]![0], lift[0]![1]);
  ctx.lineTo(lift[1]![0] * 1.2, lift[1]![1] * 1.2);
  ctx.lineTo(lift[2]![0], lift[2]![1]);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,240,.9)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(lift[0]![0], lift[0]![1]);
  ctx.lineTo(lift[2]![0], lift[2]![1]);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(120,78,10,.6)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  rounded(ctx);
  ctx.stroke();
  ctx.restore();
  if (label)
    texText(ctx, label, cx, cy + 13 * k, {
      size: 40 * k,
      w: 700,
      align: 'center',
      col: '#1d1a24',
      mask: TX().ink,
      rotate: rad(ang),
      max: R * 1.2,
      min: 12,
    });
}

/* ---------------- result slip ---------------- */

export type ShareState = 'hidden' | 'wait' | 'ready' | 'busy' | 'done';

export type SlipInfo = {
  won: boolean;
  caught: boolean;
  /** Reddit username, or '' when offline. */
  name: string;
  day: number;
  period: string;
  rivals: { kind: PieceKind; off: boolean }[];
  myOff: boolean;
  flicks: number;
  /** Current streak after this result; null while saving, undefined when offline. */
  streak: number | null | undefined;
  share: ShareState;
  showBoard: boolean;
  /** Small red note under the actions (errors). */
  note: string;
};

/** Where the slip's tappable words are, in world units. */
export const SLIP_HITS = {
  post: { x: 60, y: 486, w: 240, h: 50 },
  board: { x: 52, y: 552, w: 100, h: 44 },
  again: { x: 190, y: 552, w: 120, h: 44 },
};

function slipPath(c: Ctx): void {
  const r = RNG(55);
  c.moveTo(30, 70);
  for (let x = 30; x <= 330; x += 3) c.lineTo(x, 68 + r() * 2.4 - (x % 6 ? 0 : 0.6));
  c.lineTo(330, 604);
  c.lineTo(30, 604);
  c.closePath();
}

function reasonLine(s: SlipInfo): string {
  if (s.won)
    return s.flicks === 1 ? 'One flick. Legend.' : `Cleared in ${s.flicks} flicks.`;
  if (s.caught) return 'Flicked while being watched!';
  if (s.myOff) return 'Your own pen fell off.';
  return 'Out of flicks.';
}

export function slipCanvas(s: SlipInfo): HTMLCanvasElement {
  seedStream(2001);
  const [c, ctx] = worldCanvas(W, H);
  ctx.save();
  ctx.translate(180, 330);
  ctx.rotate(rad(1));
  ctx.translate(-180, -330);
  wire(ctx, CLIP_BACK, false);
  castShadow(ctx, slipPath, [
    { dx: 1, dy: 1.6, blur: 2, a: 0.5 },
    { dx: 8, dy: 12, blur: 16, a: 0.45 },
  ]);
  paperSurface(ctx, slipPath, '#FBF8EE', 303, [30, 66, 300, 540]);
  ctx.save();
  ctx.beginPath();
  slipPath(ctx);
  ctx.clip();
  for (let k = 0; k < 18; k++) ruledLine(ctx, 30, 330, 176 + k * 24, '#B8C9E0', 400 + k, false);
  ctx.strokeStyle = 'rgba(120,128,140,.75)';
  ctx.lineWidth = 0.8;
  const rows = s.rivals.length;
  const listEnd = 186 + rows * 44;
  for (const [x0, x1, yy] of [
    [52, 214, 130],
    [52, 312, 172],
    [52, 312, listEnd - 12],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x0, yy);
    ctx.lineTo(x1, yy);
    ctx.stroke();
  }
  const g = ctx.createLinearGradient(0, 66, 0, 80);
  g.addColorStop(0, 'rgba(120,100,70,.18)');
  g.addColorStop(1, 'rgba(120,100,70,0)');
  ctx.fillStyle = g;
  ctx.fillRect(30, 66, 300, 14);
  ctx.restore();

  // name in blue ballpoint
  inkPass(ctx, (L) => {
    L.fillStyle = C.blue;
    const label = s.name ? `Name: ${s.name}` : 'Name:';
    fitFont(L, label, 176, 26, 16, 600, HAND);
    L.fillText(label, 52, 124);
  });
  // pencil notes
  pcl(ctx, (L) => {
    L.fillStyle = C.graphite;
    L.font = `600 20px ${HAND}`;
    L.textAlign = 'right';
    L.fillText(`Day ${s.day}`, 312, 124);
    L.textAlign = 'left';
    fitFont(L, s.period, 260, 20, 16, 500, HAND);
    L.fillText(s.period, 52, 156);
    L.font = `500 20px ${HAND}`;
    s.rivals.forEach((p, i) => L.fillText(pieceName(p.kind, true), 130, 214 + i * 44));
    const off = s.rivals.filter((p) => p.off).length;
    L.font = `600 20px ${HAND}`;
    L.fillText(`Knocked off: ${off} of ${s.rivals.length}`, 52, listEnd + 22);
    if (s.streak !== undefined) {
      L.textAlign = 'center';
      L.font = `600 20px ${HAND}`;
      const st = s.streak;
      L.fillText(
        st === null ? (s.note ? '' : 'saving…') : `${st}-day streak`,
        104,
        462
      );
    }
  });
  // the pieces on the checklist
  s.rivals.forEach((p, i) => {
    const y = 206 + i * 44;
    ctx.save();
    ctx.translate(90, y);
    ctx.rotate(rad(-8));
    castShadow(
      ctx,
      (cx) => cx.rect(p.kind === 'pen' ? -28 : -14, -7, p.kind === 'pen' ? 56 : 28, 14),
      [{ dx: 1.5, dy: 2.2, blur: 3, a: 0.3 }]
    );
    if (p.kind === 'pen') ctx.scale(0.72, 0.72);
    else if (p.kind === 'eraser') ctx.scale(0.9, 0.9);
    drawPiece(ctx, p.kind, true);
    ctx.restore();
    if (p.off) tick(ctx, 268, y, 61 + i * 10);
    else cross(ctx, 274, y, 61 + i * 10);
  });
  // red-pen remark
  layer(
    ctx,
    (L) => {
      L.fillStyle = '#B7212A';
      L.translate(56, listEnd + 50);
      L.rotate(rad(-2));
      fitFont(L, reasonLine(s), 250, 21, 16, 600, HAND);
      L.fillText(reasonLine(s), 0, 0);
    },
    { mask: TX().ink }
  );
  // streak star
  if (s.streak !== undefined)
    star(ctx, 104, 392, -8, 44, s.streak === null ? '' : String(s.streak));
  else
    texText(ctx, 'practice desk', 104, 400, { size: 20, w: 600, align: 'center' });
  // grade stamp
  if (s.won) stamp(ctx, 246, 388, -12, ['WELL', 'DONE'], true);
  else if (s.caught) stamp(ctx, 246, 388, -12, ['CAUGHT', 'OUT'], false);
  else stamp(ctx, 246, 388, -12, ['SEE', 'ME'], false);

  // actions
  if (s.share !== 'hidden') {
    const live = s.share === 'ready';
    const a = live ? 0.75 : 0.3;
    hlStroke(ctx, [[62, 492], [180, 489], [300, 491]], 22, 31, a);
    hlStroke(ctx, [[66, 511], [190, 509], [298, 508]], 22, 32, a);
    hlStroke(ctx, [[60, 528], [170, 527], [296, 525]], 20, 33, a * 0.95);
    const label =
      s.share === 'busy' ? 'Posting…' : s.share === 'done' ? 'Posted' : 'Post my result';
    texText(ctx, label, 180, 519, {
      size: 26,
      w: 700,
      align: 'center',
      col: '#1c1a22',
      mask: TX().ink,
      alpha: s.share === 'wait' ? 0.45 : 1,
    });
  }
  if (s.showBoard) {
    texText(ctx, 'Board', 64, 580, { size: 26, w: 600 });
    pencilLine(ctx, [[62, 588], [94, 590], [126, 587]], 1.6, 0.8, 81);
  }
  texText(ctx, 'Play again', 296, 580, { size: 26, w: 600, align: 'right' });
  pencilLine(ctx, [[200, 589], [250, 591], [298, 587]], 1.6, 0.8, 82);
  if (s.note)
    texText(ctx, s.note, 180, 546, {
      size: 18,
      w: 600,
      align: 'center',
      col: '#B7212A',
      mask: TX().ink,
      max: 270,
      min: 14,
    });
  wire(ctx, CLIP_FRONT, true);
  ctx.save();
  ctx.beginPath();
  ctx.rect(70, 40, 40, 28.5);
  ctx.clip();
  wire(ctx, CLIP_BACK, false);
  ctx.restore();
  ctx.restore();
  return c;
}

/* ---------------- board: class register ---------------- */

export type BoardRowView = { rank: number; name: string; streak: number; mine: boolean };
export type BoardView =
  | { kind: 'loading' }
  | { kind: 'message'; text: string }
  | { kind: 'rows'; top: BoardRowView[]; me: BoardRowView | null };

export const BOARD_HITS = { back: { x: 130, y: 556, w: 100, h: 48 } };

const REG = { x: 26, y: 52, w: 308, h: 560 };

export function boardCanvas(v: BoardView, day: number): HTMLCanvasElement {
  seedStream(3001);
  const [c, ctx] = worldCanvas(W, H);
  const { x, y, w, h } = REG;
  ctx.save();
  ctx.translate(180, 330);
  ctx.rotate(rad(-0.8));
  ctx.translate(-180, -330);
  const path = (p: Ctx) => p.rect(x, y, w, h);
  castShadow(ctx, path, [
    { dx: 1, dy: 1.6, blur: 2, a: 0.5 },
    { dx: 8, dy: 12, blur: 16, a: 0.45 },
  ]);
  paperSurface(ctx, path, '#F8F3E2', 707, [x, y, w, h]);
  ctx.save();
  ctx.beginPath();
  path(ctx);
  ctx.clip();
  // register ruling: header band, blue rows, red margin and column rules
  const top = y + 112;
  const rowH = 32;
  ctx.fillStyle = 'rgba(200,214,232,.35)';
  ctx.fillRect(x, top - rowH, w, rowH);
  for (let k = 0; k <= 13; k++) ruledLine(ctx, x, x + w, top + k * rowH, '#9DB3D2', 900 + k, false);
  ctx.strokeStyle = 'rgba(214,110,110,.8)';
  ctx.lineWidth = 0.9;
  for (const xx of [x + 52, x + 55]) {
    ctx.beginPath();
    ctx.moveTo(xx, y);
    ctx.lineTo(xx, y + h);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x, top + 1.5);
  ctx.lineTo(x + w, top + 1.5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,140,170,.55)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x + w - 86, top - rowH);
  ctx.lineTo(x + w - 86, y + h);
  ctx.stroke();
  // punched holes on the left
  for (const hy of [y + 120, y + 440]) {
    ctx.fillStyle = 'rgba(60,40,20,.55)';
    ctx.beginPath();
    ctx.arc(x + 16, hy, 6, 0, 7);
    ctx.fill();
  }
  ctx.restore();

  pcl(ctx, (L) => {
    L.fillStyle = C.graphite;
    L.font = `700 32px ${HAND}`;
    L.fillText('Class register', x + 62, y + 46);
    stroke(L, [[x + 62, y + 54], [x + 236, y + 52]], { w: 1.2, ink: C.graphite, alpha: 0.8, passes: 2, seed: sd(), blob: 0 });
    L.font = `500 19px ${HAND}`;
    L.fillText(`Day ${day} · ranked by streak`, x + 62, y + 74);
    L.font = `700 19px ${HAND}`;
    L.fillText('No.', x + 12, top - 10);
    L.fillText('Name', x + 64, top - 10);
    L.fillText('Streak', x + w - 76, top - 10);
  });

  if (v.kind !== 'rows') {
    texText(ctx, v.kind === 'loading' ? 'Calling the register…' : v.text, x + 64, top + 26, {
      size: 21,
      w: 600,
      col: C.blue,
      mask: TX().ink,
      max: w - 80,
    });
  } else {
    const list: (BoardRowView | null)[] = [...v.top];
    if (v.me) list.push(null, v.me);
    list.forEach((r, i) => {
      if (r?.mine) {
        const yy = top + i * rowH + rowH / 2 + 2;
        hlStroke(ctx, [[x + 60, yy], [x + w - 92, yy - 1]], 20, 70 + i, 0.6);
      }
    });
    pcl(ctx, (L) => {
      L.fillStyle = C.graphite;
      L.font = `600 20px ${HAND}`;
      list.forEach((r, i) => {
        const base = top + i * rowH + 23;
        if (!r) {
          L.fillText('…', x + 64, base);
          return;
        }
        L.textAlign = 'right';
        L.fillText(String(r.rank), x + 44, base);
        L.textAlign = 'left';
        L.fillText(`× ${r.streak}`, x + w - 50, base);
      });
    });
    inkPass(ctx, (L) => {
      L.fillStyle = C.blue;
      list.forEach((r, i) => {
        if (!r) return;
        const name = r.name.length > 20 ? r.name.slice(0, 19) + '…' : r.name;
        fitFont(L, name, w - 160, 21, 15, 600, HAND);
        L.fillText(name, x + 64, top + i * rowH + 23);
      });
    });
    list.forEach((r, i) => {
      if (r) star(ctx, x + w - 64, top + i * rowH + 16, -6 + (i % 3) * 5, 10);
    });
  }
  texText(ctx, 'Back', 180, 590, { size: 26, w: 600, align: 'center' });
  pencilLine(ctx, [[152, 598], [180, 600], [208, 597]], 1.6, 0.8, 91);
  ctx.restore();
  return c;
}
