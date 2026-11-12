import type * as Phaser from 'phaser';
import { WORLD_H, WORLD_W, type Level } from '../../shared/level.ts';

export const HAND_FONT =
  '"Bradley Hand", "Segoe Print", "Comic Sans MS", cursive';
export const PRINT_FONT = 'Georgia, "Times New Roman", serif';
export const DESK_HEX = 0x6b4226;

function hexNum(s: string): number {
  return parseInt(s.replace('#', ''), 16);
}

export function drawDesk(scene: Phaser.Scene): void {
  scene.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, DESK_HEX);
  const g = scene.add.graphics();
  g.lineStyle(1.5, hexNum('#573419'), 0.5);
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

export function drawPage(scene: Phaser.Scene, level: Level): PageDrawing {
  const { x, y, w, h } = level.page;

  // Place and period above the page, on the desk.
  txt(
    scene,
    WORLD_W / 2,
    24,
    level.classroom.place,
    18,
    '#f6f3ea',
    HAND_FONT
  ).setOrigin(0.5);
  txt(
    scene,
    WORLD_W / 2,
    48,
    'Maths period: pen fight',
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
  g.fillStyle(hexNum('#f6f3ea'), 1);
  g.fillRoundedRect(x, y, w, h, 6);

  // Textbook print.
  const grey = '#a3a8b0';
  const px = x + 22;
  txt(scene, px, y + 18, 'Exercise 6.2', 19, grey, PRINT_FONT, true);
  txt(scene, px, y + 44, 'Fractions', 14, grey, PRINT_FONT);
  g.lineStyle(1, hexNum(grey), 0.8);
  g.beginPath();
  g.moveTo(px, y + 68);
  g.lineTo(x + w - 22, y + 68);
  g.strokePath();
  const lines = [
    '1. Simplify:  3/4 + 5/8',
    '2. A train covers 240 km in',
    '    4 hours. Find its speed.',
    '3. Ravi has Rs 50. He buys 3',
    '    pens at Rs 12 each. How',
    '    much money is left?',
  ];
  lines.forEach((l, i) => {
    txt(scene, px, y + 80 + i * 21 + (i > 0 ? 8 : 0), l, 15, grey, PRINT_FONT);
  });
  txt(
    scene,
    x + w - 14,
    y + h - 12,
    String(level.day),
    14,
    grey,
    PRINT_FONT
  ).setOrigin(1, 1);

  // Geometry figure, lower on the page.
  const fig = hexNum('#b9bdc4');
  g.lineStyle(1.5, fig, 1);
  // Right triangle.
  const tx = x + 36;
  const ty = y + 400;
  g.beginPath();
  g.moveTo(tx, ty);
  g.lineTo(tx, ty - 70);
  g.lineTo(tx + 90, ty);
  g.closePath();
  g.strokePath();
  g.strokeRect(tx, ty - 8, 8, 8);
  // Circle with a radius line.
  const cx = x + w - 90;
  const cy = y + 360;
  g.strokeCircle(cx, cy, 44);
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + 44, cy);
  g.strokePath();
  g.fillStyle(fig, 1);
  g.fillCircle(cx, cy, 2);
  // Pencil smiley doodle inside the circle.
  const pen = hexNum('#555555');
  g.lineStyle(1.5, pen, 0.9);
  g.strokeCircle(cx - 12, cy - 12, 14);
  g.fillStyle(pen, 0.9);
  g.fillCircle(cx - 17, cy - 16, 1.6);
  g.fillCircle(cx - 8, cy - 16, 1.6);
  g.beginPath();
  g.arc(cx - 12, cy - 11, 7, 0.2, Math.PI - 0.2);
  g.strokePath();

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
      tally.lineStyle(2, pen, isUsed ? 0.35 : 0.9);
      tally.beginPath();
      tally.moveTo(sx, sy);
      tally.lineTo(sx + 1, sy + 20);
      tally.strokePath();
      if (isUsed) {
        tally.lineStyle(2, pen, 0.9);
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
