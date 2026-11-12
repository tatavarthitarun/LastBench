import * as Phaser from 'phaser';
import {
  makeLevel,
  WORLD_H,
  WORLD_W,
  type Level,
  type PieceSpec,
} from '../../shared/level.ts';
import { isOnBook, judge, type Outcome } from '../../shared/rules.ts';
import {
  drawDesk,
  drawPage,
  HAND_FONT,
  txt,
  type PageDrawing,
} from './drawPage';

type Body = ReturnType<Phaser.Physics.Matter.Factory['rectangle']>;
type State = 'aim' | 'moving' | 'done';

type Piece = {
  spec: PieceSpec;
  body: Body;
  gfx: Phaser.GameObjects.Graphics;
  onBook: boolean;
};

const MAX_FLICKS = 3;
const GRAB_RADIUS = 46;
const MAX_PULL = 110;
const MIN_PULL = 10;
const SPEED_PER_PX = 0.15; // matter px per step, per px of pull (max ~16.5, keeps tunnelling away)
const CALM_FRAMES = 10;
const SAFETY_MS = 6000;
const BLUE = 0x1b3a8c;

function getDay(): number {
  const q = new URLSearchParams(window.location.search).get('day');
  if (q !== null) {
    const n = Math.floor(Number(q));
    if (Number.isFinite(n) && n >= 1) return n;
  }
  return Math.max(1, Math.floor(Date.now() / 86400000) - 20404);
}

export class Play extends Phaser.Scene {
  private level!: Level;
  private pieces: Piece[] = [];
  private state: State = 'aim';
  private flicksUsed = 0;
  private page!: PageDrawing;
  private aimGfx!: Phaser.GameObjects.Graphics;
  private aiming = false;
  private dragStart = new Phaser.Math.Vector2();
  private calmFrames = 0;
  private flickAt = 0;
  private hintObjs: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Play');
  }

  create() {
    this.pieces = [];
    this.state = 'aim';
    this.flicksUsed = 0;
    this.aiming = false;
    this.calmFrames = 0;
    this.hintObjs = [];

    this.level = makeLevel(getDay());
    drawDesk(this);
    this.page = drawPage(this, this.level);

    for (const spec of this.level.pieces)
      this.pieces.push(this.makePiece(spec));
    this.aimGfx = this.add.graphics().setDepth(5);
    this.makeHint();

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);
  }

  private myPiece(): Piece {
    const p = this.pieces.find((q) => q.spec.owner === 'me');
    if (!p) throw new Error('no player piece');
    return p;
  }

  // ---------- pieces ----------

  private makePiece(spec: PieceSpec): Piece {
    const body = this.matter.add.rectangle(spec.x, spec.y, spec.w, spec.h, {
      chamfer: { radius: 5 },
      angle: spec.angle,
      frictionAir: 0.022, // playtest 12 Nov: 0.04 felt weak
      friction: 0.05,
      frictionStatic: 0.05,
      // equal weight + bouncier hit: striker hands its push to the rival and
      // stops, instead of following it off the edge (playtest 12 Nov)
      restitution: 0.75,
      density: 0.002,
    });
    const gfx = this.add.graphics().setDepth(2);
    const color = spec.owner === 'me' ? 0x1b3a8c : 0xb3261e;
    const hw = spec.w / 2;
    const hh = spec.h / 2;
    // soft shadow
    gfx.fillStyle(0x000000, 0.18);
    gfx.fillRoundedRect(-hw + 1.5, -hh + 2.5, spec.w, spec.h, 5);
    // body
    gfx.fillStyle(color, 1);
    gfx.fillRoundedRect(-hw, -hh, spec.w, spec.h, 5);
    // light highlight along the barrel
    gfx.fillStyle(0xffffff, 0.2);
    gfx.fillRect(-hw + 8, -hh + 1.5, spec.w - 22, 2);
    // cream cap at the right end
    gfx.fillStyle(0xe9e2c8, 1);
    gfx.fillRoundedRect(hw - 20, -hh, 20, spec.h, 4);
    // dark nib at the left end
    gfx.fillStyle(0x2a2a2a, 1);
    gfx.fillTriangle(-hw, -hh + 1, -hw, hh - 1, -hw - 5, 0);
    const piece: Piece = { spec, body, gfx, onBook: true };
    this.syncGfx(piece);
    return piece;
  }

  private syncGfx(p: Piece) {
    p.gfx.setPosition(p.body.position.x, p.body.position.y);
    p.gfx.setRotation(p.body.angle);
  }

  // ---------- hint ----------

  private makeHint() {
    const me = this.myPiece();
    const ring = this.add.graphics().setDepth(1);
    ring.lineStyle(2, BLUE, 0.8);
    ring.strokeCircle(0, 0, 44);
    ring.setPosition(me.body.position.x, me.body.position.y);
    this.tweens.add({
      targets: ring,
      scale: { from: 0.85, to: 1.15 },
      alpha: { from: 1, to: 0.25 },
      duration: 900,
      yoyo: true,
      repeat: -1,
    });
    const line = txt(
      this,
      WORLD_W / 2,
      this.level.page.y + this.level.page.h + 26,
      'Pull back on your blue pen and let go',
      16,
      '#f6f3ea',
      HAND_FONT
    ).setOrigin(0.5);
    this.hintObjs = [ring, line];
  }

  private clearHint() {
    for (const o of this.hintObjs) {
      this.tweens.killTweensOf(o);
      o.destroy();
    }
    this.hintObjs = [];
  }

  // ---------- input ----------

  private onDown(pointer: Phaser.Input.Pointer) {
    if (this.state !== 'aim') return;
    const me = this.myPiece();
    const d = Phaser.Math.Distance.Between(
      pointer.worldX,
      pointer.worldY,
      me.body.position.x,
      me.body.position.y
    );
    if (d > GRAB_RADIUS) return;
    this.aiming = true;
    this.dragStart.set(pointer.worldX, pointer.worldY);
    this.drawAim(pointer);
  }

  private onMove(pointer: Phaser.Input.Pointer) {
    if (!this.aiming) return;
    this.drawAim(pointer);
  }

  private pull(pointer: Phaser.Input.Pointer): Phaser.Math.Vector2 {
    const v = new Phaser.Math.Vector2(
      pointer.worldX - this.dragStart.x,
      pointer.worldY - this.dragStart.y
    );
    if (v.length() > MAX_PULL) v.setLength(MAX_PULL);
    return v;
  }

  private drawAim(pointer: Phaser.Input.Pointer) {
    const g = this.aimGfx;
    g.clear();
    const me = this.myPiece();
    const px = me.body.position.x;
    const py = me.body.position.y;
    const v = this.pull(pointer);
    const len = v.length();
    if (len < 1) return;
    // faint line to the finger
    g.lineStyle(1.5, BLUE, 0.25);
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px + v.x, py + v.y);
    g.strokePath();
    // dashed aim line, opposite the drag
    const dx = -v.x / len;
    const dy = -v.y / len;
    g.lineStyle(3, BLUE, 0.9);
    for (let s = 20; s < len + 20; s += 14) {
      const e = Math.min(s + 8, len + 20);
      g.beginPath();
      g.moveTo(px + dx * s, py + dy * s);
      g.lineTo(px + dx * e, py + dy * e);
      g.strokePath();
    }
  }

  private onUp(pointer: Phaser.Input.Pointer) {
    if (!this.aiming) return;
    this.aiming = false;
    this.aimGfx.clear();
    if (this.state !== 'aim') return;
    const v = this.pull(pointer);
    const len = v.length();
    if (len < MIN_PULL) return;
    const me = this.myPiece();
    const speed = len * SPEED_PER_PX;
    this.matter.setVelocity(
      me.body,
      (-v.x / len) * speed,
      (-v.y / len) * speed
    );
    this.flicksUsed++;
    this.page.setFlicksUsed(this.flicksUsed);
    this.clearHint();
    this.state = 'moving';
    this.calmFrames = 0;
    this.flickAt = this.time.now;
  }

  // ---------- loop ----------

  override update() {
    for (const p of this.pieces) if (p.onBook) this.syncGfx(p);
    if (this.state !== 'moving') return;

    for (const p of this.pieces) {
      if (
        p.onBook &&
        !isOnBook(p.body.position.x, p.body.position.y, this.level.page)
      ) {
        this.dropPiece(p);
      }
    }

    const live = this.pieces.filter((p) => p.onBook);
    const calm = live.every(
      (p) => p.body.speed < 0.05 && p.body.angularSpeed < 0.01
    );
    this.calmFrames = calm ? this.calmFrames + 1 : 0;
    const timedOut = this.time.now - this.flickAt > SAFETY_MS;
    if (this.calmFrames >= CALM_FRAMES || timedOut) {
      if (timedOut) {
        for (const p of live) {
          this.matter.setVelocity(p.body, 0, 0);
          this.matter.setAngularVelocity(p.body, 0);
        }
      }
      this.settle();
    }
  }

  private dropPiece(p: Piece) {
    p.onBook = false;
    this.syncGfx(p);
    this.matter.world.remove(p.body);
    this.tweens.add({
      targets: p.gfx,
      scale: 0.6,
      alpha: 0,
      duration: 350,
      onComplete: () => p.gfx.setVisible(false),
    });
  }

  private outcome(): Outcome {
    return judge({
      myOnBook: this.myPiece().onBook,
      rivalsOnBook: this.pieces.filter(
        (p) => p.spec.owner === 'rival' && p.onBook
      ).length,
      flicksLeft: MAX_FLICKS - this.flicksUsed,
    });
  }

  private settle() {
    const result = this.outcome();
    if (result === 'playing') {
      this.state = 'aim';
      return;
    }
    this.state = 'done';
    this.time.delayedCall(600, () => this.showResult(result));
  }

  // ---------- result card ----------

  private showResult(result: Outcome) {
    const won = result === 'won';
    const blue = '#1b3a8c';
    const red = '#cf2e2e';
    const rivalsLeft = this.pieces.filter(
      (p) => p.spec.owner === 'rival' && p.onBook
    ).length;
    const cardW = 280;
    const cardH = 330;
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2 - 10;

    this.add
      .rectangle(cx, WORLD_H / 2, WORLD_W, WORLD_H, 0x000000, 0.35)
      .setDepth(10);

    const card = this.add
      .container(cx, cy)
      .setDepth(11)
      .setRotation(Phaser.Math.DegToRad(-2));
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25);
    g.fillRoundedRect(-cardW / 2 + 3, -cardH / 2 + 5, cardW, cardH, 4);
    g.fillStyle(0xfbfdf8, 1);
    g.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 4);
    g.lineStyle(1, 0x9db7dd, 0.8);
    for (let ly = -cardH / 2 + 62; ly < cardH / 2 - 8; ly += 26) {
      g.beginPath();
      g.moveTo(-cardW / 2 + 6, ly);
      g.lineTo(cardW / 2 - 6, ly);
      g.strokePath();
    }
    g.lineStyle(1.5, 0xd9534f, 0.8);
    g.beginPath();
    g.moveTo(-cardW / 2 + 34, -cardH / 2);
    g.lineTo(-cardW / 2 + 34, cardH / 2);
    g.strokePath();
    card.add(g);

    const left = -cardW / 2 + 44;
    card.add(
      txt(
        this,
        left,
        -cardH / 2 + 22,
        this.level.classroom.place,
        18,
        blue,
        HAND_FONT
      )
    );
    card.add(
      txt(
        this,
        left,
        -cardH / 2 + 46,
        this.level.classroom.game,
        16,
        blue,
        HAND_FONT
      )
    );

    const reason = won
      ? `Desk cleared in ${this.flicksUsed} ${this.flicksUsed === 1 ? 'flick' : 'flicks'}`
      : !this.myPiece().onBook
        ? 'Your pen fell off the book.'
        : `${rivalsLeft} ${rivalsLeft === 1 ? 'pen' : 'pens'} still on the book.`;
    const reasonText = txt(
      this,
      left,
      -cardH / 2 + 92,
      reason,
      17,
      blue,
      HAND_FONT
    );
    reasonText.setWordWrapWidth(cardW - 60);
    card.add(reasonText);

    // circled score, top right, in teacher's red
    const score = won ? `${this.flicksUsed}/3` : 'X';
    const sx = cardW / 2 - 40;
    const sy = -cardH / 2 + 34;
    const circle = this.add.graphics();
    circle.lineStyle(2.5, 0xcf2e2e, 1);
    circle.strokeEllipse(sx, sy, 56, 40);
    circle.strokeEllipse(sx + 1, sy - 1, 54, 42);
    card.add(circle);
    card.add(txt(this, sx, sy, score, 20, red, HAND_FONT, true).setOrigin(0.5));

    const remark = won
      ? this.flicksUsed === 1
        ? 'One flick. Legend.'
        : 'Good. Now sit straight!'
      : 'See me after class.';
    card.add(
      txt(this, left, 28, remark, 18, red, HAND_FONT).setRotation(
        Phaser.Math.DegToRad(-4)
      )
    );

    // yellow button, outside the rotated container so the hit area stays simple
    const bw = 140;
    const bh = 42;
    const bx = cx;
    const by = cy + cardH / 2 - 52;
    const btn = this.add.graphics().setDepth(12);
    btn.fillStyle(0x000000, 0.2);
    btn.fillRoundedRect(bx - bw / 2 + 1, by - bh / 2 + 3, bw, bh, 10);
    btn.fillStyle(0xf2d46b, 1);
    btn.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 10);
    txt(
      this,
      bx,
      by,
      'Play again',
      16,
      '#1c1c1c',
      'system-ui, -apple-system, "Segoe UI", sans-serif',
      true
    )
      .setOrigin(0.5)
      .setDepth(13);
    const zone = this.add
      .zone(bx, by, bw, bh)
      .setDepth(14)
      .setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => this.scene.restart());
  }
}
