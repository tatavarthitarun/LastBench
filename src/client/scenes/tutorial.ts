/**
 * First-flick tutorial: a cartoon hand shows the flick on your pen (moves in, presses,
 * pulls back with the real aim drawing, lets go; a faint ghost pen slides off), then pauses
 * and repeats. Display only: nothing here touches the physics. Play stops it the moment
 * the screen is touched and starts it again after a few idle seconds, until the first flick.
 */
import type * as Phaser from 'phaser';
import { res } from '../art/core.ts';
import { HAND_BOX, handCanvas } from '../art/hand.ts';
import { drawAimLine, GRAPHITE, PAPER } from './aim.ts';

const KEY = 'lastbench.tutorialDone';
/** Shown once the first flick has gone, for the rest of this visit even without storage. */
let doneThisVisit = false;

/** ?tutorial=1 shows it every time, for testing. */
function forced(): boolean {
  return new URLSearchParams(window.location.search).get('tutorial') === '1';
}

/** Should the hand be shown this round? */
export function tutorialWanted(): boolean {
  if (forced()) return true;
  if (doneThisVisit) return false;
  try {
    return window.localStorage.getItem(KEY) !== '1';
  } catch {
    return true; // storage blocked: show it each visit
  }
}

/** The player has flicked: never show the hand again. */
export function tutorialDone(): void {
  doneThisVisit = true;
  try {
    window.localStorage.setItem(KEY, '1');
  } catch {
    /* storage blocked: remembered for this visit only */
  }
}

type Pt = { x: number; y: number };

export type TutorialSpec = {
  /** Your pen, where it rests. */
  pen: Pt & { angle: number; flipY: boolean; key: string };
  /** Where the demo aims (a rival), or null to pull straight down. */
  target: Pt | null;
  reduced: boolean;
  depth: number;
};

/** One loop, in ms. */
const T = {
  fadeIn: 250,
  moveEnd: 800,
  pressEnd: 950,
  dragEnd: 1900,
  holdEnd: 2150,
  releaseEnd: 2300,
  fadeStart: 2650,
  fadeEnd: 2950,
  loop: 3500,
};
const PULL = 80;
const TILT = -0.32; // the finger leans a little, hand coming from the lower right
const GHOST_MS = 450;
const GHOST_RUN = 70;

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const inOut = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};
const span = (t: number, a: number, b: number) => (t - a) / (b - a);

/** A pull of about PULL that aims at `target` and keeps the hand on screen. */
export function demoPull(pen: Pt, target: Pt | null, w = 360, h = 640): Pt {
  const dirs: Pt[] = [];
  if (target) {
    const dx = target.x - pen.x;
    const dy = target.y - pen.y;
    const l = Math.hypot(dx, dy) || 1;
    dirs.push({ x: -dx / l, y: -dy / l });
  }
  dirs.push({ x: 0, y: 1 }, { x: 0, y: -1 });
  const inside = (p: Pt) => p.x > 24 && p.x < w - 24 && p.y > 80 && p.y < h - 70;
  for (const d of dirs)
    for (const len of [PULL, 64, 48]) {
      const v = { x: d.x * len, y: d.y * len };
      if (inside({ x: pen.x + v.x, y: pen.y + v.y })) return v;
    }
  return { x: 0, y: 48 };
}

export class Tutorial {
  private hand: Phaser.GameObjects.Image | null = null;
  private ghost: Phaser.GameObjects.Image | null = null;
  private gfx: Phaser.GameObjects.Graphics | null = null;
  private clock: Phaser.Tweens.Tween | null = null;
  private readonly pull: Pt;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly spec: TutorialSpec
  ) {
    this.pull = demoPull(spec.pen, spec.target);
  }

  get running(): boolean {
    return this.hand !== null;
  }

  start(): void {
    if (this.hand) return;
    const s = this.scene;
    if (!s.textures.exists('tutorial-hand')) s.textures.addCanvas('tutorial-hand', handCanvas());
    const { pen, depth } = this.spec;
    this.gfx = s.add.graphics().setDepth(depth);
    this.ghost = s.add
      .image(pen.x, pen.y, pen.key)
      .setScale(1 / res())
      .setRotation(pen.angle)
      .setFlipY(pen.flipY)
      .setDepth(depth)
      .setAlpha(0);
    this.hand = s.add
      .image(pen.x, pen.y, 'tutorial-hand')
      .setOrigin(HAND_BOX.tipX / HAND_BOX.w, HAND_BOX.tipY / HAND_BOX.h)
      .setScale(1 / res())
      .setRotation(TILT)
      .setDepth(depth + 0.5);
    if (this.spec.reduced) {
      this.still();
      return;
    }
    this.hand.setAlpha(0);
    this.clock = s.tweens.addCounter({
      from: 0,
      to: T.loop,
      duration: T.loop,
      repeat: -1,
      onUpdate: (tw) => this.frame(tw.getValue() ?? 0),
    });
  }

  /** Gone at once (the player touched the screen); start() shows it again. */
  stop(): void {
    this.clock?.remove();
    this.clock = null;
    for (const o of [this.hand, this.ghost, this.gfx]) o?.destroy();
    this.hand = this.ghost = this.gfx = null;
  }

  /** Reduced motion: the hand holding a pull, an arrow for the pull, the aim it makes. */
  private still(): void {
    const { hand, gfx } = this;
    if (!hand || !gfx) return;
    const { x, y } = this.spec.pen;
    const v = this.pull;
    hand.setPosition(x + v.x, y + v.y).setScale(0.92 / res());
    drawAimLine(gfx, x, y, v);
    // arrow beside the pull, pointing the way to drag
    const l = Math.hypot(v.x, v.y) || 1;
    const ux = v.x / l;
    const uy = v.y / l;
    const ox = -uy * 16;
    const oy = ux * 16;
    const a = { x: x + ox + ux * 14, y: y + oy + uy * 14 };
    const b = { x: x + ox + ux * (l - 8), y: y + oy + uy * (l - 8) };
    for (const [w, col, al] of [
      [6, PAPER, 0.6],
      [2.6, GRAPHITE, 1],
    ] as const) {
      gfx.lineStyle(w, col, al);
      gfx.beginPath();
      gfx.moveTo(a.x, a.y);
      gfx.lineTo(b.x, b.y);
      gfx.moveTo(b.x - ux * 9 - uy * 6, b.y - uy * 9 + ux * 6);
      gfx.lineTo(b.x, b.y);
      gfx.lineTo(b.x - ux * 9 + uy * 6, b.y - uy * 9 - ux * 6);
      gfx.strokePath();
    }
    for (const o of [hand, gfx]) o.setAlpha(0);
    this.scene.tweens.add({ targets: [hand, gfx], alpha: 1, duration: 200 });
  }

  /** The demo at `t` ms into the loop. */
  private frame(t: number): void {
    const { hand, ghost, gfx } = this;
    if (!hand || !ghost || !gfx) return;
    const { x: px, y: py } = this.spec.pen;
    const v = this.pull;
    const from = { x: px + 34, y: py + 74 };
    let hx = px;
    let hy = py;
    let press = 0;
    let alpha = 1;
    let pulled = 0;
    if (t < T.moveEnd) {
      const k = ease(span(t, 0, T.moveEnd));
      hx = from.x + (px - from.x) * k;
      hy = from.y + (py - from.y) * k;
      alpha = Math.min(1, t / T.fadeIn);
    } else if (t < T.pressEnd) {
      press = ease(span(t, T.moveEnd, T.pressEnd));
    } else if (t < T.holdEnd) {
      press = 1;
      pulled = inOut(span(t, T.pressEnd, T.dragEnd));
    } else if (t < T.releaseEnd) {
      pulled = 1;
      press = 1 - ease(span(t, T.holdEnd, T.releaseEnd));
    } else {
      pulled = 1;
      alpha = t < T.fadeStart ? 1 : 1 - span(t, T.fadeStart, T.fadeEnd);
    }
    hx += v.x * pulled;
    hy += v.y * pulled;
    hand
      .setPosition(hx, hy)
      .setScale((1 - 0.08 * press) / res())
      .setAlpha(Math.max(0, alpha));
    gfx.clear();
    if (t >= T.pressEnd && t < T.holdEnd) drawAimLine(gfx, px, py, { x: hx - px, y: hy - py });
    // after letting go: a faint ghost of the pen slides the way it would go
    const g = span(t, T.holdEnd, T.holdEnd + GHOST_MS);
    if (g > 0 && g < 1) {
      const l = Math.hypot(v.x, v.y) || 1;
      const k = ease(g);
      ghost
        .setPosition(px - (v.x / l) * GHOST_RUN * k, py - (v.y / l) * GHOST_RUN * k)
        .setAlpha(0.45 * (1 - g));
    } else ghost.setAlpha(0);
  }
}
