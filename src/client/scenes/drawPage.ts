import type * as Phaser from 'phaser';
import { WORLD_H, WORLD_W, type Level } from '../../shared/level.ts';
import type { Classroom, FigureType } from '../classrooms.ts';

export const HAND_FONT =
  '"Bradley Hand", "Segoe Print", "Comic Sans MS", cursive';
export const PRINT_FONT = 'Georgia, "Times New Roman", serif';

function hexNum(s: string): number {
  return parseInt(s.replace('#', ''), 16);
}

export function drawDesk(scene: Phaser.Scene, room: Classroom): void {
  scene.add.rectangle(
    WORLD_W / 2,
    WORLD_H / 2,
    WORLD_W,
    WORLD_H,
    hexNum(room.desk)
  );
  const g = scene.add.graphics();
  g.lineStyle(1.5, hexNum(room.grain), 0.5);
  for (let i = 0; i < 9; i++) {
    const y0 = 20 + i * 76 + (i % 3) * 9;
    const amp = 3 + (i % 4);
    const phase = i * 1.7;
    g.beginPath();
    for (let x = 0; x <= WORLD_W; x += 8) {
      const y = y0 + Math.sin(x / 38 + phase) * amp;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokePath();
  }
}

export function txt(
  scene: Phaser.Scene,
  x: number,
  y: number,
  s: string,
  size: number,
  color: string,
  family: string,
  bold = false
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, s, {
    fontFamily: family,
    fontSize: `${size}px`,
    color,
    fontStyle: bold ? 'bold' : 'normal',
  });
  t.setResolution(2);
  return t;
}

export type PageDrawing = {
  /** Mark how many flicks have been used (0..3). */
  setFlicksUsed(used: number): void;
};

const GREY = '#a3a8b0';
const FIG = 0xb9bdc4;
const PEN = 0x555555;

type Rect = { x: number; y: number; w: number; h: number };

function drawFigure(
  g: Phaser.GameObjects.Graphics,
  kind: FigureType,
  side: 'left' | 'right',
  page: Rect
): void {
  const { x, y, w } = page;
  g.lineStyle(1.5, FIG, 1);
  g.fillStyle(FIG, 1);
  if (side === 'left') {
    const tx = x + 36;
    const ty = y + 400;
    if (kind === 'triangle') {
      g.beginPath();
      g.moveTo(tx, ty);
      g.lineTo(tx, ty - 70);
      g.lineTo(tx + 90, ty);
      g.closePath();
      g.strokePath();
      g.strokeRect(tx, ty - 8, 8, 8);
    } else if (kind === 'rect') {
      g.strokeRect(tx, ty - 56, 96, 56);
      g.lineStyle(1, FIG, 1);
      g.beginPath();
      for (let i = 1; i < 4; i++) {
        g.moveTo(tx + i * 24, ty - 56);
        g.lineTo(tx + i * 24, ty);
      }
      g.strokePath();
    } else if (kind === 'bars') {
      g.strokeRect(tx, ty - 24, 96, 24);
      g.beginPath();
      for (let i = 1; i < 4; i++) {
        g.moveTo(tx + i * 24, ty - 24);
        g.lineTo(tx + i * 24, ty);
      }
      g.strokePath();
      g.fillStyle(FIG, 0.5);
      g.fillRect(tx, ty - 24, 72, 24);
    } else if (kind === 'numberline') {
      g.beginPath();
      g.moveTo(tx, ty - 20);
      g.lineTo(tx + 120, ty - 20);
      for (let i = 0; i <= 4; i++) {
        g.moveTo(tx + i * 30, ty - 26);
        g.lineTo(tx + i * 30, ty - 14);
      }
      g.strokePath();
      g.fillCircle(tx + 90, ty - 20, 3);
    } else {
      g.strokeCircle(tx + 40, ty - 40, 36);
    }
    return;
  }
  const cx = x + w - 90;
  const cy = y + 360;
  if (kind === 'circle') {
    g.strokeCircle(cx, cy, 44);
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + 44, cy);
    g.strokePath();
    g.fillCircle(cx, cy, 2);
  } else if (kind === 'rect') {
    g.strokeRect(cx - 44, cy - 30, 88, 60);
  } else if (kind === 'triangle') {
    g.beginPath();
    g.moveTo(cx - 44, cy + 34);
    g.lineTo(cx + 44, cy + 34);
    g.lineTo(cx, cy - 36);
    g.closePath();
    g.strokePath();
  } else if (kind === 'bars') {
    g.strokeRect(cx - 44, cy - 12, 88, 24);
    g.beginPath();
    for (let i = 1; i < 4; i++) {
      g.moveTo(cx - 44 + i * 22, cy - 12);
      g.lineTo(cx - 44 + i * 22, cy + 12);
    }
    g.strokePath();
    g.fillStyle(FIG, 0.5);
    g.fillRect(cx - 44, cy - 12, 66, 24);
  } else {
    g.beginPath();
    g.moveTo(cx - 44, cy);
    g.lineTo(cx + 44, cy);
    for (let i = 0; i <= 4; i++) {
      g.moveTo(cx - 44 + i * 22, cy - 6);
      g.lineTo(cx - 44 + i * 22, cy + 6);
    }
    g.strokePath();
  }
}

function drawDoodle(
  g: Phaser.GameObjects.Graphics,
  kind: Classroom['doodle'],
  page: Rect
): void {
  // Pencil doodle in the right-hand figure area.
  const cx = page.x + page.w - 102;
  const cy = page.y + 348;
  g.lineStyle(1.5, PEN, 0.9);
  g.fillStyle(PEN, 0.9);
  if (kind === 'star') {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 14 : 6;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.strokePath();
  } else if (kind === 'flower') {
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5;
      g.strokeCircle(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, 6);
    }
    g.fillCircle(cx, cy, 2);
  } else if (kind === 'cat') {
    g.strokeCircle(cx, cy, 13);
    g.beginPath();
    g.moveTo(cx - 12, cy - 6);
    g.lineTo(cx - 11, cy - 20);
    g.lineTo(cx - 3, cy - 12);
    g.moveTo(cx + 12, cy - 6);
    g.lineTo(cx + 11, cy - 20);
    g.lineTo(cx + 3, cy - 12);
    g.strokePath();
    g.fillCircle(cx - 5, cy - 2, 1.6);
    g.fillCircle(cx + 5, cy - 2, 1.6);
  } else {
    g.strokeCircle(cx, cy, 14);
    g.fillCircle(cx - 5, cy - 4, 1.6);
    g.fillCircle(cx + 4, cy - 4, 1.6);
    g.beginPath();
    g.arc(cx, cy + 1, 7, 0.2, Math.PI - 0.2);
    g.strokePath();
  }
}

export function drawPage(
  scene: Phaser.Scene,
  level: Level,
  room: Classroom
): PageDrawing {
  const { x, y, w, h } = level.page;
  const font = room.printFont;

  // Place and period above the page, on the desk.
  txt(scene, WORLD_W / 2, 24, room.place, 18, '#f6f3ea', HAND_FONT).setOrigin(
    0.5
  );
  txt(
    scene,
    WORLD_W / 2,
    48,
    room.period,
    15,
    '#f6f3ea',
    HAND_FONT
  ).setOrigin(0.5);

  // Shadow and paper.
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.12);
  g.fillRoundedRect(x + 2, y + 5, w + 2, h + 2, 8);
  g.fillStyle(0x000000, 0.14);
  g.fillRoundedRect(x + 1, y + 3, w, h, 7);
  g.fillStyle(hexNum(room.page), 1);
  g.fillRoundedRect(x, y, w, h, 6);

  if (room.grid) {
    g.lineStyle(1, hexNum('#b9cfc4'), 0.45);
    g.beginPath();
    for (let gx = x + 16; gx < x + w - 4; gx += 16) {
      g.moveTo(gx, y + 8);
      g.lineTo(gx, y + h - 8);
    }
    for (let gy = y + 16; gy < y + h - 4; gy += 16) {
      g.moveTo(x + 8, gy);
      g.lineTo(x + w - 8, gy);
    }
    g.strokePath();
  }

  // Textbook print.
  const px = x + 22;
  txt(
    scene,
    px,
    y + 4,
    `${room.country} classroom ${room.flag}`,
    11,
    GREY,
    font
  );
  txt(scene, px, y + 18, room.heading, 19, GREY, font, true);
  txt(scene, px, y + 44, room.sub, 14, GREY, font);
  g.lineStyle(1, hexNum(GREY), 0.8);
  g.beginPath();
  g.moveTo(px, y + 68);
  g.lineTo(x + w - 22, y + 68);
  g.strokePath();

  let cy = y + 80;
  const panel = (): void => {
    const p = room.panel;
    if (!p) return;
    const ph = 10 + 22 + p.lines.length * 18 + 4;
    g.lineStyle(1, hexNum(GREY), 0.8);
    g.strokeRect(px - 6, cy, w - 32, ph);
    txt(scene, px, cy + 6, p.title, 13, GREY, font, true);
    p.lines.forEach((l, i) => {
      txt(scene, px, cy + 27 + i * 18, l, 14, GREY, font);
    });
    cy += ph + 10;
  };
  if (room.panel?.first) panel();
  room.lines.forEach((l, i) => {
    const cont = /^\s/.test(l);
    const head = l.startsWith('#');
    if (i > 0 && !cont) cy += head ? 6 : 8;
    if (head) txt(scene, px, cy + 2, l.slice(1), 13, GREY, font, true);
    else txt(scene, px, cy, l, 15, GREY, font);
    cy += head ? 19 : 21;
  });
  if (room.panel && !room.panel.first) {
    cy += 4;
    panel();
  }
  txt(
    scene,
    x + w - 14,
    y + h - 12,
    String(level.day),
    14,
    GREY,
    font
  ).setOrigin(1, 1);

  // Figures and doodle, lower on the page.
  drawFigure(g, room.figures[0], 'left', level.page);
  drawFigure(g, room.figures[1], 'right', level.page);
  drawDoodle(g, room.doodle, level.page);

  // Pencil tally top-right.
  const tally = scene.add.graphics();
  txt(scene, x + w - 14, y + 14, 'flicks', 15, '#555555', HAND_FONT).setOrigin(
    1,
    0
  );
  const drawTally = (used: number) => {
    tally.clear();
    for (let i = 0; i < 3; i++) {
      const sx = x + w - 66 + i * 14;
      const sy = y + 40;
      const isUsed = i < used;
      tally.lineStyle(2, PEN, isUsed ? 0.35 : 0.9);
      tally.beginPath();
      tally.moveTo(sx, sy);
      tally.lineTo(sx + 1, sy + 20);
      tally.strokePath();
      if (isUsed) {
        tally.lineStyle(2, PEN, 0.9);
        tally.beginPath();
        tally.moveTo(sx - 6, sy + 14);
        tally.lineTo(sx + 7, sy + 4);
        tally.strokePath();
      }
    }
  };
  drawTally(0);

  return { setFlicksUsed: drawTally };
}
