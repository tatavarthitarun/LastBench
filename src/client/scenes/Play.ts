import * as Phaser from 'phaser';
import {
  makeLevel,
  WORLD_H,
  WORLD_W,
  type Level,
  type PieceSpec,
} from '../../shared/level.ts';
import { isOnBook, judge, type Outcome } from '../../shared/rules.ts';
import { dayNumber } from '../../shared/day.ts';
import {
  phaseAt,
  teacherSchedule,
  type Pass,
  type Phase,
} from '../../shared/teacher.ts';
import { pickClassroom, type Classroom } from '../classrooms.ts';
import type { Me, TodayResponse } from '../../shared/api.ts';
import { fetchBoard, postResult, postShare } from '../net';
import { TODAY_KEY } from './Boot';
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

const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** A ?day=N override is for testing: it plays that day offline and never touches the server. */
function dayOverride(): number | null {
  const q = new URLSearchParams(window.location.search).get('day');
  if (q === null) return null;
  const n = Math.floor(Number(q));
  return Number.isFinite(n) && n >= 1 ? n : null;
}

type TeacherDev = {
  /** ?noteacher=1 switches her off */
  off: boolean;
  /** ?teacherphase=over|warning pins the phase, for screenshots */
  forced: Phase | null;
};

function teacherDev(): TeacherDev {
  const q = new URLSearchParams(window.location.search);
  const f = q.get('teacherphase');
  return {
    off: q.get('noteacher') === '1',
    forced: f === 'over' || f === 'warning' ? f : null,
  };
}

function reducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

type Button = {
  setEnabled(on: boolean): void;
  setLabel(label: string): void;
  destroy(): void;
};

export class Play extends Phaser.Scene {
  private level!: Level;
  private room!: Classroom;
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
  private today: TodayResponse | null = null;
  private online = false;
  private boardOpen = false;
  private schedule: Pass[] = [];
  private teacherMs = 0;
  private teacherClock = false;
  private teacherDev: TeacherDev = { off: false, forced: null };
  private reduced = false;
  private caught = false;
  private shadowGfx!: Phaser.GameObjects.Graphics;
  private footsteps: Phaser.GameObjects.Text | null = null;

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
    this.teacherMs = 0;
    this.teacherClock = false;
    this.caught = false;
    this.teacherDev = teacherDev();
    this.reduced = reducedMotion();

    const override = dayOverride();
    const reg: TodayResponse | null | undefined = this.registry.get(TODAY_KEY);
    this.today = reg && override === null ? reg : null;
    this.online = this.today !== null;
    this.boardOpen = false;
    this.level = makeLevel(
      override ?? this.today?.day ?? dayNumber(Date.now())
    );
    this.room = pickClassroom(
      window.location.search,
      this.today?.classroom ?? null,
      this.level.day
    );
    drawDesk(this, this.room);
    this.page = drawPage(this, this.level, this.room);

    for (const spec of this.level.pieces)
      this.pieces.push(this.makePiece(spec));
    this.aimGfx = this.add.graphics().setDepth(5);
    this.makeHint();
    this.schedule = this.teacherDev.off ? [] : teacherSchedule(this.level.day);
    this.shadowGfx = this.add.graphics().setDepth(3);
    this.footsteps = txt(
      this,
      WORLD_W / 2,
      this.level.page.y + this.level.page.h + 26,
      'Footsteps...',
      18,
      '#f6f3ea',
      HAND_FONT
    )
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(4);
    if (this.teacherDev.forced) {
      this.teacherClock = true;
      this.clearHint();
    }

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
    if (this.currentPhase() === 'over') {
      // the teacher sees the flick: no launch, round lost
      this.caught = true;
      this.clearHint();
      this.state = 'done';
      this.time.delayedCall(400, () => this.showResult(this.outcome()));
      return;
    }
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

  override update(_time: number, delta: number) {
    for (const p of this.pieces) if (p.onBook) this.syncGfx(p);
    // her clock runs only while you are aiming, never during a flick in flight
    if (this.teacherClock && this.state === 'aim') this.teacherMs += delta;
    this.drawTeacher();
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
      caught: this.caught,
    });
  }

  // ---------- teacher ----------

  private currentPhase(): Phase {
    if (this.teacherDev.forced) return this.teacherDev.forced;
    if (!this.teacherClock || this.state !== 'aim') return 'away';
    return phaseAt(this.schedule, this.teacherMs);
  }

  private drawTeacher() {
    const g = this.shadowGfx;
    g.clear();
    const forced = this.teacherDev.forced;
    let phase: Phase = 'away';
    let passIdx = -1;
    let into = 0; // ms into the current phase
    let pass: Pass | null = null;
    if (forced) {
      phase = forced;
      into = forced === 'warning' ? 700 : 1400;
      pass = { startMs: 0, warnMs: 1000, crossMs: 2800 };
      passIdx = 0;
    } else if (this.teacherClock) {
      // keep drawing while a flick is moving (frozen, since the clock is paused)
      const t = this.teacherMs;
      this.schedule.forEach((p, i) => {
        if (t >= p.startMs && t < p.startMs + p.warnMs + p.crossMs) {
          pass = p;
          passIdx = i;
        }
      });
      if (pass) {
        const p: Pass = pass;
        phase = t < p.startMs + p.warnMs ? 'warning' : 'over';
        into = phase === 'warning' ? t - p.startMs : t - p.startMs - p.warnMs;
      }
    }
    const fs = this.footsteps;
    if (!pass || phase === 'away') {
      fs?.setAlpha(0);
      return;
    }
    const p: Pass = pass;
    const fromLeft = passIdx % 2 === 0;
    if (phase === 'warning') {
      const k = Phaser.Math.Clamp(into / p.warnMs, 0, 1);
      this.drawEdge(g, fromLeft, k);
      fs?.setAlpha(Math.sin(k * Math.PI) * 0.9);
      return;
    }
    fs?.setAlpha(0);
    const k = Phaser.Math.Clamp(into / p.crossMs, 0, 1);
    if (this.reduced) {
      const fade = Math.min(1, k / 0.2, (1 - k) / 0.2);
      this.drawPerson(g, WORLD_W / 2, 1.9, fade);
      return;
    }
    const from = fromLeft ? -130 : WORLD_W + 130;
    const to = fromLeft ? WORLD_W + 130 : -130;
    this.drawPerson(g, from + (to - from) * k, 1, 1);
  }

  /** Soft dark edge creeping in from one side of the page. */
  private drawEdge(
    g: Phaser.GameObjects.Graphics,
    fromLeft: boolean,
    k: number
  ) {
    const reach = this.reduced ? 1 : k;
    const fade = this.reduced ? Math.sin(k * Math.PI) : 1;
    const width = 80 * reach;
    const steps = 14;
    for (let i = 0; i < steps; i++) {
      const w = width * (1 - i / steps);
      g.fillStyle(0x000000, (0.34 / steps) * fade);
      g.fillRect(fromLeft ? 0 : WORLD_W - w, 0, w, WORLD_H);
    }
  }

  /** A blurred person-shaped shadow: stacked, slightly grown copies at low alpha. */
  private drawPerson(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    wide: number,
    fade: number
  ) {
    const layers = 14;
    for (let i = 0; i < layers; i++) {
      const grow = (layers - 1 - i) * 2;
      g.fillStyle(0x000000, (0.35 / layers) * fade);
      // head
      g.fillEllipse(cx, 150, 70 + grow * 2, 84 + grow * 2);
      // shoulders
      g.fillEllipse(cx, 252, (170 + grow * 2) * wide, 80 + grow * 2);
      // body running off the bottom of the desk
      g.fillRoundedRect(
        cx - ((120 + grow * 2) * wide) / 2,
        245,
        (120 + grow * 2) * wide,
        WORLD_H,
        30
      );
    }
  }

  private settle() {
    this.teacherClock = true; // first flick has settled: her rounds begin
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
    const cardH = this.online ? 410 : 330;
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
      txt(this, left, -cardH / 2 + 22, this.room.place, 18, blue, HAND_FONT)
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
      : this.caught
        ? 'You flicked while the teacher was looking.'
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
      : this.caught
        ? this.room.caughtLine
        : 'See me after class.';
    card.add(
      txt(this, left, 28, remark, 18, red, HAND_FONT).setRotation(
        Phaser.Math.DegToRad(-4)
      )
    );

    // Buttons sit outside the rotated container so hit areas stay simple.
    const bottom = cy + cardH / 2;
    this.makeButton(
      cx,
      bottom - 44,
      this.online ? 220 : 140,
      38,
      'Play again',
      12,
      () => {
        if (!this.boardOpen) this.scene.restart();
      }
    );
    if (!this.online) return;

    const streakText = txt(this, left, 52, '', 18, blue, HAND_FONT);
    const note = txt(this, left, 80, '', 14, red, HAND_FONT);
    note.setWordWrapWidth(cardW - 60);
    card.add([streakText, note]);

    const showMe = (me: Me) =>
      streakText.setText(`Streak ${me.streak}, best ${me.best}`);

    const share = this.makeButton(
      cx - 62,
      bottom - 92,
      118,
      38,
      'Post my result',
      12,
      () => {
        if (this.boardOpen) return;
        share.setEnabled(false);
        note.setText('');
        void postShare().then((r) => {
          if (r.ok) {
            share.setLabel('Posted');
          } else {
            note.setText(r.message);
            // already posted today stays disabled; other failures can be retried
            if (r.message !== 'You already posted today')
              share.setEnabled(true);
            else share.setLabel('Posted');
          }
        });
      }
    );
    share.setEnabled(false); // waits for the result to be saved

    this.makeButton(cx + 62, bottom - 92, 118, 38, 'Board', 12, () => {
      if (!this.boardOpen) this.openBoard();
    });

    const day = this.level.day;
    void postResult(day, won).then((r) => {
      if (r.ok) {
        showMe(r.data.me);
        share.setEnabled(true);
      } else {
        note.setText('Result not saved');
      }
    });
  }

  // ---------- buttons ----------

  private makeButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    depth: number,
    onClick: () => void
  ): Button {
    const gfx = this.add.graphics().setDepth(depth);
    const text = txt(this, x, y, label, 15, '#1c1c1c', SANS, true)
      .setOrigin(0.5)
      .setDepth(depth + 1);
    const zone = this.add
      .zone(x, y, w, h)
      .setDepth(depth + 2)
      .setInteractive({ useHandCursor: true });
    let enabled = true;
    const paint = () => {
      gfx.clear();
      gfx.fillStyle(0x000000, 0.2);
      gfx.fillRoundedRect(x - w / 2 + 1, y - h / 2 + 3, w, h, 10);
      gfx.fillStyle(enabled ? 0xf2d46b : 0xd8d2bd, 1);
      gfx.fillRoundedRect(x - w / 2, y - h / 2, w, h, 10);
      text.setAlpha(enabled ? 1 : 0.5);
    };
    paint();
    zone.on('pointerup', () => {
      if (enabled) onClick();
    });
    return {
      setEnabled: (on) => {
        enabled = on;
        paint();
      },
      setLabel: (l) => text.setText(l),
      destroy: () => {
        gfx.destroy();
        text.destroy();
        zone.destroy();
      },
    };
  }

  // ---------- board ----------

  private openBoard() {
    this.boardOpen = true;
    const objs: Phaser.GameObjects.GameObject[] = [];
    const D = 20;
    const pw = 300;
    const ph = 420;
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2 - 10;
    const blue = '#1b3a8c';

    // the paper also swallows taps meant for the buttons underneath
    const dim = this.add
      .rectangle(cx, WORLD_H / 2, WORLD_W, WORLD_H, 0x000000, 0.35)
      .setDepth(D)
      .setInteractive();
    const g = this.add.graphics().setDepth(D + 1);
    g.fillStyle(0xfbfdf8, 1);
    g.fillRoundedRect(cx - pw / 2, cy - ph / 2, pw, ph, 4);
    g.lineStyle(1, 0x9db7dd, 0.8);
    for (let ly = cy - ph / 2 + 62; ly < cy + ph / 2 - 60; ly += 28) {
      g.beginPath();
      g.moveTo(cx - pw / 2 + 6, ly);
      g.lineTo(cx + pw / 2 - 6, ly);
      g.strokePath();
    }
    objs.push(dim, g);

    const left = cx - pw / 2 + 24;
    const top = cy - ph / 2;
    objs.push(
      txt(this, left, top + 18, 'Top streaks', 22, blue, HAND_FONT).setDepth(
        D + 2
      )
    );
    const body = txt(this, left, top + 64, 'Loading...', 17, blue, HAND_FONT)
      .setDepth(D + 2)
      .setLineSpacing(8);
    body.setWordWrapWidth(pw - 48);
    objs.push(body);

    const back = this.makeButton(
      cx,
      cy + ph / 2 - 34,
      140,
      38,
      'Back',
      D + 3,
      () => {
        for (const o of objs) o.destroy();
        back.destroy();
        this.boardOpen = false;
      }
    );

    void fetchBoard().then((r) => {
      if (!body.active) return;
      if (!r.ok) {
        body.setText(r.message);
        return;
      }
      if (r.data.top.length === 0) {
        body.setText('No streaks yet. Be the first.');
        return;
      }
      const line = (row: { rank: number; name: string; streak: number }) =>
        `${row.rank}. ${row.name.slice(0, 18)}  ${row.streak}`;
      const lines = r.data.top.map(line);
      if (r.data.me) lines.push('...', line(r.data.me));
      body.setText(lines.join('\n'));
      body.setColor(blue);
    });
  }
}
