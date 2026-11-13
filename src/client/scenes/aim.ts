import type * as Phaser from 'phaser';

export const GRAPHITE = 0x3a3a3a;
export const HL = 0xf5d547;
export const HL_EDGE = 0xe0ad12;
export const PAPER = 0xf7f2e4;
export const MAX_PULL = 110;

/**
 * Pencil aim: a dotted line in the flick direction with paper-coloured halos so it reads
 * on wood too, and a power arc round the pen that turns highlighter yellow at full pull.
 * `v` is the pull (from where the finger went down to where it is now, at most MAX_PULL).
 * Used for real aiming and, unchanged, by the tutorial's demonstration.
 */
export function drawAimLine(
  g: Phaser.GameObjects.Graphics,
  px: number,
  py: number,
  v: { x: number; y: number }
): void {
  const len = Math.hypot(v.x, v.y);
  if (len < 1) return;
  const k = len / MAX_PULL;
  const dx = -v.x / len;
  const dy = -v.y / len;
  const dir = Math.atan2(dy, dx);
  // faint line back to the finger
  g.lineStyle(1.5, GRAPHITE, 0.35);
  g.beginPath();
  g.moveTo(px, py);
  g.lineTo(px + v.x, py + v.y);
  g.strokePath();
  // power arc, growing both ways from the flick direction
  const span = ((20 + 90 * k) * Math.PI) / 180;
  const full = k >= 0.98;
  g.lineStyle(full ? 10 : 7, PAPER, 0.55);
  g.beginPath();
  g.arc(px, py, 50, dir - span, dir + span);
  g.strokePath();
  if (full) {
    g.lineStyle(9, HL_EDGE, 0.95);
    g.beginPath();
    g.arc(px, py, 50, dir - span, dir + span);
    g.strokePath();
    g.lineStyle(6.5, HL, 1);
  } else {
    g.lineStyle(4, GRAPHITE, 0.9);
  }
  g.beginPath();
  g.arc(px, py, 50, dir - span, dir + span);
  g.strokePath();
  // dotted aim line ahead of the pen, longer with more pull
  const reach = 34 + len * 1.3;
  for (let s = 30; s <= reach; s += 9) {
    const x = px + dx * s;
    const y = py + dy * s;
    g.fillStyle(PAPER, 0.6);
    g.fillCircle(x, y, 4);
    g.fillStyle(GRAPHITE, 1);
    g.fillCircle(x, y, 2.4);
  }
  const ex = px + dx * (reach + 8);
  const ey = py + dy * (reach + 8);
  g.lineStyle(5, PAPER, 0.6);
  g.strokeCircle(ex, ey, 6);
  g.lineStyle(2.2, GRAPHITE, 1);
  g.strokeCircle(ex, ey, 6);
}
