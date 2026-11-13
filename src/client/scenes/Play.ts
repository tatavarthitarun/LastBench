import * as Phaser from 'phaser';
import { WORLD_H, WORLD_W, type Level, type PieceSpec } from '../../shared/level.ts';
import { isOnBook, judge, type Outcome } from '../../shared/rules.ts';
import { RIVAL_BODY, STRIKER } from '../../shared/pieces.ts';
import {
  phaseAt,
  teacherSchedule,
  type Pass,
  type Phase,
} from '../../shared/teacher.ts';
import type { Classroom } from '../classrooms.ts';
import type { TodayResponse } from '../../shared/api.ts';
import { fetchBoard, postResult, postShare, todayOnce } from '../net';
import { TODAY_KEY } from './Boot';
import { res, rot2 } from '../art/core.ts';
import { mark, profOn, profReport, timed } from '../prof.ts';
import { BOOK_TOP, TALLY_BOX } from '../art/desk.ts';
import { dismissCover } from '../cover.ts';
import {
  BOARD_HITS,
  boardCanvas,
  SLIP_HITS,
  slipCanvas,
  type BoardView,
  type SlipInfo,
} from '../art/slip.ts';
import { TEACHER_BOX, type TeacherMode } from '../art/teacher.ts';
import {
  bakeEssentials,
  bakeExtras,
  bakeTeacher,
  bakeTeachers,
  bookKey,
  deskKey,
  ensureTally,
  takeSaveArt,
  handText,
  pieceKey,
  putCanvas,
  resolveSession,
  shadowKey,
  tallyKey,
  teacherKey,
} from './bake.ts';
import { drawAimLine, GRAPHITE, MAX_PULL } from './aim.ts';
import { Tutorial, tutorialDone, tutorialWanted } from './tutorial.ts';
import { goalLine } from '../../shared/goal.ts';

type Body = ReturnType<Phaser.Physics.Matter.Factory['rectangle']>;
type State = 'aim' | 'moving' | 'done';

type Piece = {
  spec: PieceSpec;
  body: Body;
  img: Phaser.GameObjects.Image;
  tight: Phaser.GameObjects.Image;
  soft: Phaser.GameObjects.Image;
  onBook: boolean;
  /** 0 on the page, 1 held up above it (the drop-in at the start); visual only */
  lift: number;
};

const MAX_FLICKS = 3;
const GRAB_RADIUS = 46;
const MIN_PULL = 10;
const SPEED_PER_PX = 0.15; // matter px per step, per px of pull (max ~16.5, keeps tunnelling away)
const CALM_FRAMES = 10;
const INK_BLUE = 0x1f3f99;
/** Idle time before the tutorial hand shows again (it stops on any touch). */
const TUTORIAL_IDLE_MS = 4000;
const SAFETY_MS = 6000;


/** Shadow offsets in world space (light from the top-left). */
const TIGHT_OFF = { x: 0.6, y: 0.9 };
const SOFT_OFF = { x: 3.2, y: 4.6 };

/** Ease-out (close to cubic-bezier(.23,1,.32,1)) for short UI motion. */
const easeOut = (t: number) => 1 - Math.pow(1 - Phaser.Math.Clamp(t, 0, 1), 4);
/** The same curve as a tween ease. */
const EASE = (t: number) => easeOut(t);

/** The book slides up only the first time the game opens, not on "Play again". */
let opened = false;

const D = {
  desk: 0,
  shadow: 1,
  piece: 2,
  aim: 5,
  light: 6,
  teacher: 7,
  hint: 8,
  fx: 9,
  dim: 10,
  slip: 11,
  slipHit: 12,
  board: 20,
};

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

/** ?slip=won|lost|caught shows that result slip at once, for screenshots. Never saves. */
function slipDev(): 'won' | 'lost' | 'caught' | null {
  const s = new URLSearchParams(window.location.search).get('slip');
  return s === 'won' || s === 'lost' || s === 'caught' ? s : null;
}

/** ?slowmo=N slows the display tweens N times, to look at motion frames. Physics is untouched. */
function slowmo(): number {
  const n = Number(new URLSearchParams(window.location.search).get('slowmo'));
  return Number.isFinite(n) && n > 1 ? n : 1;
}

function reducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Which way up the pen art should be so its highlight faces the window (top-left). */
function litFlip(a: number): boolean {
  return rot2(-1, -1, -a)[1] > 0;
}

export class Play extends Phaser.Scene {
  private level!: Level;
  private room!: Classroom;
  private pieces: Piece[] = [];
  private state: State = 'aim';
  private flicksUsed = 0;
  private tally!: Phaser.GameObjects.Image;
  private aimGfx!: Phaser.GameObjects.Graphics;
  private aiming = false;
  private dragStart = new Phaser.Math.Vector2();
  private calmFrames = 0;
  private flickAt = 0;
  private hintObjs: Phaser.GameObjects.GameObject[] = [];
  /** The first-flick hand, while it may still be shown this round. */
  private tutorial: Tutorial | null = null;
  /** Scene time of the last touch, for bringing the hand back when idle. */
  private lastInputAt = -1e9;
  private today: TodayResponse | null = null;
  private online = false;
  private boardOpen = false;
  private schedule: Pass[] = [];
  private teacherMs = 0;
  private teacherClock = false;
  private teacherDev: TeacherDev = { off: false, forced: null };
  private reduced = false;
  private caught = false;
  private caughtAt = 0;
  private teacher: Phaser.GameObjects.Image | null = null;
  /** The teacher's poses being painted (started after the opening), or null. */
  private teacherArt: Promise<boolean> | null = null;
  private ready = false;
  private gen = 0;
  private lastHitAt = -1e9;
  private frozenMs = 0;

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
    this.tutorial = null;
    this.lastInputAt = -1e9;
    this.teacherMs = 0;
    this.teacherClock = false;
    this.caught = false;
    this.caughtAt = 0;
    this.teacher = null;
    this.teacherArt = null;
    this.ready = false;
    this.boardOpen = false;
    this.teacherDev = teacherDev();
    this.reduced = reducedMotion();
    this.cameras.main.setZoom(res()).centerOn(WORLD_W / 2, WORLD_H / 2);
    this.tweens.timeScale = 1 / slowmo();

    const s = resolveSession(this.registry.get(TODAY_KEY));
    this.today = s.today;
    this.online = this.today !== null;
    this.level = s.level;
    this.room = s.room;
    // Boot has painted these already; on a restart they are cached
    bakeEssentials(this, s);
    const gen = ++this.gen;
    const introMs = this.build();
    bakeExtras(this, takeSaveArt(), introMs);
    // the teacher's poses right after the opening (so it stays smooth); their clock
    // cannot start before these are painted, see settle()
    this.time.delayedCall(introMs, () => void this.teacherArtReady());
    void todayOnce().then(() => {
      if (gen === this.gen) this.syncToday();
    });
  }

  /**
   * The server's answer can land after the first frame. Same day and classroom: just note
   * who is playing. Different (a clock edge at midnight): repaint and start over.
   */
  private syncToday() {
    const s = resolveSession(this.registry.get(TODAY_KEY));
    if (s.room.id !== this.room.id || s.level.day !== this.level.day) {
      bakeEssentials(this, s);
      this.scene.restart();
      return;
    }
    this.today = s.today;
    this.online = this.today !== null;
  }

  private img(x: number, y: number, key: string, depth: number) {
    return this.add
      .image(x, y, key)
      .setScale(1 / res())
      .setDepth(depth);
  }

  /** Lay out the round; returns how long the opening motion runs, in ms. */
  private build(): number {
    this.img(0, 0, deskKey(this.room), D.desk).setOrigin(0, 0);
    const book = this.img(0, BOOK_TOP, bookKey({ level: this.level, room: this.room, today: null }), D.desk).setOrigin(0, 0);
    const { page } = this.level;
    this.tally = this.img(
      page.x + page.w - TALLY_BOX.w - 6,
      page.y + 12,
      tallyKey(0),
      D.desk
    ).setOrigin(0, 0);
    // the light overlays are baked at 1 px per world unit and stretched
    this.add
      .image(0, 0, 'light-mul')
      .setOrigin(0, 0)
      .setDisplaySize(WORLD_W, WORLD_H)
      .setDepth(D.light)
      .setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.add
      .image(0, 0, 'light-scr')
      .setOrigin(0, 0)
      .setDisplaySize(WORLD_W, WORLD_H)
      .setDepth(D.light)
      .setBlendMode(Phaser.BlendModes.SCREEN);

    for (const spec of this.level.pieces) this.pieces.push(this.makePiece(spec));
    this.aimGfx = this.add.graphics().setDepth(D.aim);
    this.schedule = this.teacherDev.off ? [] : teacherSchedule(this.level.day);
    this.ready = true;
    mark('playable');
    profReport();
    const introMs = this.intro(book);
    dismissCover();
    this.matter.world.on('collisionstart', this.onHit, this);

    const slip = slipDev();
    if (slip) {
      this.caught = slip === 'caught';
      this.state = 'done';
      this.showResult(slip === 'won' ? 'won' : 'lost', true);
      return introMs;
    }
    // the pull hint waits for the pieces to land (a tween, so ?slowmo slows it too)
    this.tweens.addCounter({ from: 0, to: 1, duration: introMs, onComplete: () => {
      if (
        this.state === 'aim' &&
        this.flicksUsed === 0 &&
        !this.aiming &&
        !this.teacherDev.forced
      )
        this.makeHint();
    } });
    if (this.teacherDev.forced) {
      this.teacherClock = true;
      this.clearHint();
    }
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);
    return introMs;
  }

  private myPiece(): Piece {
    const p = this.pieces.find((q) => q.spec.owner === 'me');
    if (!p) throw new Error('no player piece');
    return p;
  }

  // ---------- pieces ----------

  private makePiece(spec: PieceSpec): Piece {
    const rival = spec.owner === 'rival';
    const cfg = rival ? RIVAL_BODY[spec.kind] : STRIKER;
    const body = this.matter.add.rectangle(spec.x, spec.y, spec.w, spec.h, {
      chamfer: { radius: cfg.chamfer },
      angle: spec.angle,
      frictionAir: cfg.frictionAir,
      friction: cfg.friction,
      frictionStatic: cfg.frictionStatic,
      restitution: cfg.restitution,
      density: cfg.density,
    });
    const soft = this.img(spec.x, spec.y, shadowKey(spec.kind, true), D.shadow);
    const tight = this.img(spec.x, spec.y, shadowKey(spec.kind, false), D.shadow);
    const img = this.img(spec.x, spec.y, pieceKey(spec.kind, rival), D.piece);
    const piece: Piece = { spec, body, img, tight, soft, onBook: true, lift: 0 };
    this.syncGfx(piece);
    return piece;
  }

  private syncGfx(p: Piece) {
    const { x, y } = p.body.position;
    const a = p.body.angle;
    p.img.setPosition(x, y).setRotation(a);
    if (p.spec.kind === 'pen') p.img.setFlipY(litFlip(a));
    if (p.lift > 0) {
      // held above the page: a little bigger, the cast shadow further off and fainter
      const k = 1 + 2.2 * p.lift;
      p.tight.setPosition(x + TIGHT_OFF.x * k, y + TIGHT_OFF.y * k).setRotation(a);
      p.soft.setPosition(x + SOFT_OFF.x * k, y + SOFT_OFF.y * k).setRotation(a);
      p.img.setScale((1 + 0.18 * p.lift) / res());
      p.tight.setAlpha(1 - p.lift);
      p.soft.setAlpha(1 - 0.5 * p.lift);
      return;
    }
    p.tight.setPosition(x + TIGHT_OFF.x, y + TIGHT_OFF.y).setRotation(a);
    p.soft.setPosition(x + SOFT_OFF.x, y + SOFT_OFF.y).setRotation(a);
  }

  // ---------- opening ----------

  /**
   * The book slides up and settles (first open only), then the pieces drop onto the page
   * one after another. Pure display: the bodies sit still at their places throughout.
   * Returns when it is done, in ms.
   */
  private intro(book: Phaser.GameObjects.Image): number {
    const BOOK_MS = 300;
    const DROP_MS = 200;
    const STAGGER = 60;
    const slide = !opened;
    opened = true;
    const onPage = [book, this.tally];
    if (slide) {
      if (this.reduced) {
        for (const o of onPage) o.setAlpha(0);
        this.tweens.add({ targets: onPage, alpha: 1, duration: 200 });
      } else {
        for (const o of onPage) o.setData('y0', o.y).setY(o.y + 72);
        this.tweens.addCounter({
          from: 72,
          to: 0,
          duration: BOOK_MS,
          ease: EASE,
          onUpdate: (tw) => {
            const v = tw.getValue() ?? 0;
            for (const o of onPage) o.setY((o.getData('y0') as number) + v);
          },
        });
      }
    }
    const start = slide ? (this.reduced ? 120 : BOOK_MS - 60) : 0;
    this.pieces.forEach((p, i) => {
      const parts = [p.img, p.tight, p.soft];
      for (const o of parts) o.setAlpha(0);
      const delay = start + i * STAGGER;
      if (this.reduced) {
        this.tweens.add({ targets: parts, alpha: 1, duration: 180, delay });
        return;
      }
      p.lift = 1;
      for (const o of parts) o.setVisible(false).setAlpha(1);
      this.syncGfx(p);
      this.tweens.addCounter({
        from: 1,
        to: 0,
        duration: DROP_MS,
        delay,
        ease: EASE,
        onStart: () => {
          if (p.onBook) for (const o of parts) o.setVisible(true);
        },
        onUpdate: (tw) => {
          p.lift = tw.getValue() ?? 0;
          if (p.lift < 0.001) p.lift = 0;
          if (p.onBook) this.syncGfx(p);
        },
        onComplete: () => {
          p.lift = 0;
          if (!p.onBook) return; // already knocked off: its own exit tween owns it
          p.img.setScale(1 / res());
          p.tight.setAlpha(1);
          p.soft.setAlpha(1);
          this.syncGfx(p);
        },
      });
    });
    return start + (this.pieces.length - 1) * STAGGER + DROP_MS;
  }

  // ---------- hits ----------

  /**
   * Two pieces meet hard enough: a 50 ms hit-freeze, four graphite flecks and a small
   * handwritten "tak!". The freeze only pauses the fixed-step world; on resume it skips the
   * paused time instead of catching up, so every step, and the result, is unchanged.
   */
  private onHit(ev: { pairs: { bodyA: Body; bodyB: Body; collision: { supports?: { x: number; y: number }[] } }[] }) {
    if (this.state !== 'moving') return;
    for (const pair of ev.pairs) {
      const a = this.pieces.find((p) => p.body === pair.bodyA);
      const b = this.pieces.find((p) => p.body === pair.bodyB);
      if (!a || !b) continue;
      const dv = Math.hypot(
        a.body.velocity.x - b.body.velocity.x,
        a.body.velocity.y - b.body.velocity.y
      );
      if (dv < 2.5 || this.time.now - this.lastHitAt < 160) continue;
      this.lastHitAt = this.time.now;
      const sp = pair.collision.supports?.[0];
      const x = sp ? sp.x : (a.body.position.x + b.body.position.x) / 2;
      const y = sp ? sp.y : (a.body.position.y + b.body.position.y) / 2;
      this.hitFx(x, y);
      if (!this.reduced) this.freeze(50);
      return;
    }
  }

  private freeze(ms: number) {
    const world = this.matter.world;
    if (!world.enabled) return;
    world.pause();
    this.frozenMs += ms;
    this.time.delayedCall(ms, () => {
      // forget the paused gap so the runner does not run extra steps to catch up
      (world.runner as { timeLastTick: number }).timeLastTick = 0;
      world.resume();
      this.flickAt += ms; // the safety timeout counts world time
    });
  }

  private hitFx(x: number, y: number) {
    const dur = 250;
    const tak = handText(this, x + 6, y - 14, 'tak!', 18, '#3a3a3a', 700)
      .setOrigin(0.5)
      .setDepth(D.fx)
      .setRotation(-0.12)
      .setShadow(0, 0, 'rgba(247,242,228,.95)', 3, false, true);
    this.tweens.add({
      targets: tak,
      y: this.reduced ? tak.y : tak.y - 10,
      alpha: { from: 1, to: 0 },
      duration: this.reduced ? 300 : dur,
      ease: EASE,
      onComplete: () => tak.destroy(),
    });
    if (this.reduced) return;
    const g = this.add.graphics().setDepth(D.fx);
    const flecks = [0.4, 1.9, 3.5, 5.0].map((ang, i) => ({
      ang: ang + (i % 2 ? 0.3 : -0.2),
      r: i % 2 ? 1.3 : 1.7,
    }));
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: dur,
      ease: EASE,
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 1;
        g.clear();
        g.fillStyle(GRAPHITE, 1 - t);
        for (const f of flecks) {
          const d = 4 + 12 * t;
          g.fillCircle(x + Math.cos(f.ang) * d, y + Math.sin(f.ang) * d, f.r);
        }
      },
      onComplete: () => g.destroy(),
    });
  }

  // ---------- hint ----------

  /**
   * Before the first flick: a soft glowing ring round your pen, today's goal and how to
   * flick at the bottom, and (until you have flicked once, ever) the demonstrating hand.
   */
  private makeHint() {
    const me = this.myPiece();
    const ring = this.add.graphics().setDepth(D.aim);
    // a soft glow in your pen's ink blue, then the pencil ring
    ring.lineStyle(16, INK_BLUE, 0.08);
    ring.strokeCircle(0, 0, 42);
    ring.lineStyle(8, INK_BLUE, 0.14);
    ring.strokeCircle(0, 0, 42);
    ring.lineStyle(2, GRAPHITE, 0.75);
    ring.strokeCircle(0, 0, 42);
    ring.setPosition(me.body.position.x, me.body.position.y);
    if (this.reduced) ring.setAlpha(0.8);
    else
      this.tweens.add({
        targets: ring,
        scale: { from: 0.9, to: 1.12 },
        alpha: { from: 0.95, to: 0.35 },
        duration: 1100,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1,
      });
    const rivals = this.level.pieces.filter((p) => p.owner === 'rival').map((p) => p.kind);
    const goal = this.bottomLine(goalLine(rivals), 600, 22, 700);
    const how = this.bottomLine('Pull back on your blue pen and let go', 624, 18, 600);
    this.hintObjs = [ring, goal, how];
    if (tutorialWanted()) {
      const target = this.pieces
        .filter((p) => p.spec.owner === 'rival')
        .sort(
          (p, q) =>
            Phaser.Math.Distance.Between(p.body.position.x, p.body.position.y, me.body.position.x, me.body.position.y) -
            Phaser.Math.Distance.Between(q.body.position.x, q.body.position.y, me.body.position.x, me.body.position.y)
        )[0];
      this.tutorial = new Tutorial(this, {
        pen: {
          x: me.body.position.x,
          y: me.body.position.y,
          angle: me.body.angle,
          flipY: me.img.flipY,
          key: pieceKey('pen', false),
        },
        target: target ? { x: target.body.position.x, y: target.body.position.y } : null,
        reduced: this.reduced,
        // under the goal text, so the words stay readable as the hand passes
        depth: D.aim + 0.2,
      });
    }
  }

  /** Handwriting at the bottom of the screen, shrunk to fit the width if it must. */
  private bottomLine(s: string, y: number, size: number, weight: number) {
    const t = handText(this, WORLD_W / 2, y, s, size, '#f7f2e4', weight)
      .setOrigin(0.5)
      .setDepth(D.hint)
      .setShadow(0, 1, 'rgba(0,0,0,.75)', 4, false, true);
    for (let f = size - 1; t.displayWidth > WORLD_W - 20 && f >= 16; f--) t.setFontSize(f);
    return t;
  }

  /** Off the screen, at once or with a short fade (after the first flick). */
  private clearHint(fade = false) {
    this.tutorial?.stop();
    this.tutorial = null;
    for (const o of this.hintObjs) {
      this.tweens.killTweensOf(o);
      if (fade && !this.reduced) {
        this.tweens.add({
          targets: o,
          alpha: 0,
          duration: 250,
          ease: EASE,
          onComplete: () => o.destroy(),
        });
      } else if (fade) {
        this.tweens.add({ targets: o, alpha: 0, duration: 200, onComplete: () => o.destroy() });
      } else o.destroy();
    }
    this.hintObjs = [];
  }

  // ---------- input ----------

  private onDown(pointer: Phaser.Input.Pointer) {
    // any touch stops the demonstrating hand at once; it comes back after a pause
    this.lastInputAt = this.time.now;
    this.tutorial?.stop();
    if (this.state !== 'aim' || !this.ready) return;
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
    if (pointer.isDown) this.lastInputAt = this.time.now;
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
    const me = this.myPiece();
    this.aimGfx.clear();
    drawAimLine(this.aimGfx, me.body.position.x, me.body.position.y, this.pull(pointer));
  }

  private onUp(pointer: Phaser.Input.Pointer) {
    this.lastInputAt = this.time.now;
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
      this.caughtAt = this.time.now;
      this.clearHint();
      this.state = 'done';
      const caughtKey = teacherKey(this.room, 'caught');
      if (profOn())
        mark(
          'caught; teacher textures: ' +
            (['warning', 'over', 'caught'] as const)
              .map((m) => `${m}=${this.textures.exists(teacherKey(this.room, m)) ? 'y' : 'n'}`)
              .join(' ')
        );
      // normally painted before their clock started; if not, paint it now (the slip
      // comes regardless)
      if (!this.textures.exists(caughtKey)) void bakeTeacher(this, this.room, 'caught');
      this.time.delayedCall(1100, () => this.showResult(this.outcome()));
      return;
    }
    const me = this.myPiece();
    const speed = len * SPEED_PER_PX;
    this.matter.setVelocity(me.body, (-v.x / len) * speed, (-v.y / len) * speed);
    this.flicksUsed++;
    const used = Math.min(3, this.flicksUsed);
    ensureTally(this, used); // normally painted in idle time already
    this.tally.setTexture(tallyKey(used));
    tutorialDone();
    this.clearHint(true);
    this.state = 'moving';
    this.calmFrames = 0;
    this.flickAt = this.time.now;
  }

  // ---------- loop ----------

  override update(_time: number, delta: number) {
    if (!this.ready) return;
    // the hand returns after a few idle seconds, until the first flick
    if (
      this.tutorial &&
      !this.tutorial.running &&
      this.state === 'aim' &&
      !this.aiming &&
      this.time.now - this.lastInputAt > TUTORIAL_IDLE_MS
    )
      this.tutorial.start();
    for (const p of this.pieces) if (p.onBook) this.syncGfx(p);
    // their clock runs only while you are aiming, never during a flick in flight
    if (this.teacherClock && this.state === 'aim') this.teacherMs += delta;
    this.drawTeacher();
    if (this.state !== 'moving') return;

    for (const p of this.pieces) {
      if (p.onBook && !isOnBook(p.body.position.x, p.body.position.y, this.level.page)) {
        this.dropPiece(p);
      }
    }

    const live = this.pieces.filter((p) => p.onBook);
    const calm = live.every((p) => p.body.speed < 0.05 && p.body.angularSpeed < 0.01);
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

  /** Off the page: it tips over the edge, shrinking, and is gone. */
  private dropPiece(p: Piece) {
    p.onBook = false;
    p.lift = 0;
    this.syncGfx(p);
    this.matter.world.remove(p.body);
    const targets = [p.img, p.tight, p.soft];
    const s = 1 / res();
    this.tweens.add({
      targets,
      scale: s * 0.6,
      alpha: 0,
      rotation: this.reduced ? p.body.angle : p.body.angle + 0.5,
      duration: this.reduced ? 200 : 300,
      ease: 'Cubic.easeOut',
      onComplete: () => targets.forEach((t) => t.setVisible(false)),
    });
  }

  private outcome(): Outcome {
    return judge({
      myOnBook: this.myPiece().onBook,
      rivalsOnBook: this.pieces.filter((p) => p.spec.owner === 'rival' && p.onBook).length,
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

  /** Painted once, then started on demand; always settles (false if painting failed). */
  private teacherArtReady(): Promise<boolean> {
    this.teacherArt ??= bakeTeachers(this, this.room);
    return this.teacherArt;
  }

  /**
   * Show a pose, `dx`/`dy` world units from where it rests. Each pose's texture covers only
   * its own box of the screen (TEACHER_BOX), so it is placed at that box's corner.
   */
  private teacherImage(
    mode: TeacherMode,
    dx: number,
    dy: number
  ): Phaser.GameObjects.Image | null {
    const key = teacherKey(this.room, mode);
    if (!this.textures.exists(key)) return null;
    if (!this.teacher) {
      this.teacher = this.img(0, 0, key, D.teacher).setOrigin(0, 0);
    } else if (this.teacher.texture.key !== key) {
      this.teacher.setTexture(key);
    }
    const b = TEACHER_BOX[mode];
    return this.teacher.setPosition(b.x + dx, b.y + dy).setVisible(true);
  }

  /** Peek in, lean over, leave: positions follow her clock, so pausing it freezes her. */
  private drawTeacher() {
    if (this.caught) {
      const since = this.time.now - this.caughtAt;
      const shake = this.reduced || since > 320 ? 0 : Math.sin((since / 320) * Math.PI * 3) * 5;
      // if the caught pose could not be painted, the leaning pose still shakes (never a
      // frozen frame) and the slip says what happened
      const t = this.teacherImage('caught', shake, 0) ?? this.teacherImage('over', shake, 0);
      t?.setAlpha(1);
      return;
    }
    const forced = this.teacherDev.forced;
    let phase: Phase = 'away';
    let into = 0; // ms into the current phase
    let pass: Pass | null = null;
    if (forced) {
      phase = forced;
      into = forced === 'warning' ? 700 : 1400;
      pass = { startMs: 0, warnMs: 1000, crossMs: 2800 };
    } else if (this.teacherClock) {
      // keep drawing while a flick is moving (frozen, since the clock is paused)
      const t = this.teacherMs;
      for (const p of this.schedule)
        if (t >= p.startMs && t < p.startMs + p.warnMs + p.crossMs) pass = p;
      if (pass) {
        phase = t < pass.startMs + pass.warnMs ? 'warning' : 'over';
        into = phase === 'warning' ? t - pass.startMs : t - pass.startMs - pass.warnMs;
      }
    }
    if (!pass || phase === 'away') {
      this.teacher?.setVisible(false);
      return;
    }
    if (phase === 'warning') {
      // the top of the head rises from the right edge
      if (this.reduced) this.teacherImage('warning', 0, 0)?.setAlpha(Math.min(1, into / 150));
      else this.teacherImage('warning', 0, (1 - easeOut(into / 300)) * 90)?.setAlpha(1);
      return;
    }
    const out = pass.crossMs - into; // ms until they leave
    if (this.reduced) {
      this.teacherImage('over', 0, 0)?.setAlpha(Math.min(1, into / 150, out / 150));
      return;
    }
    const inK = easeOut(into / 260);
    const outK = out < 240 ? easeOut((240 - out) / 240) : 0;
    this.teacherImage('over', (1 - inK + outK) * 160, 0)?.setAlpha(1);
  }

  private settle() {
    // where everything came to rest, for checking that display effects never move a piece
    mark(
      'settled ' +
        this.pieces
          .map((p) => (p.onBook ? `${p.body.position.x.toFixed(2)},${p.body.position.y.toFixed(2)}` : 'off'))
          .join(' ')
    );
    profReport();
    // first flick has settled: their rounds begin, once their poses are painted (a few
    // ms; at most JOB_MS per pose if painting fails), so a flick while they lean over
    // always has the caught pose ready
    if (!this.teacherClock) {
      const gen = this.gen;
      void this.teacherArtReady().then(() => {
        if (gen === this.gen) this.teacherClock = true;
      });
    }
    const result = this.outcome();
    if (result === 'playing') {
      this.state = 'aim';
      return;
    }
    this.state = 'done';
    this.time.delayedCall(600, () => this.showResult(result));
  }

  // ---------- result slip ----------

  /**
   * Darken the desk behind a paper and swallow taps meant for what is underneath.
   * An image, not a Rectangle shape: shapes drawn after the blend-mode light overlays
   * did not show in the WebGL renderer.
   */
  private dim(alpha: number, depth: number): Phaser.GameObjects.Image {
    return this.add
      .image(0, 0, 'dim')
      .setOrigin(0, 0)
      .setDisplaySize(WORLD_W, WORLD_H)
      .setAlpha(alpha)
      .setDepth(depth)
      .setInteractive();
  }

  private showResult(result: Outcome, preview = false) {
    const won = result === 'won';
    const online = this.online && !preview;
    const info: SlipInfo = {
      won,
      caught: this.caught,
      name: this.today?.username ?? '',
      day: this.level.day,
      period: this.room.period,
      rivals: this.pieces
        .filter((p) => p.spec.owner === 'rival')
        .map((p) => ({ kind: p.spec.kind, off: preview ? won : !p.onBook })),
      myOff: !this.myPiece().onBook,
      flicks: preview ? 2 : this.flicksUsed,
      streak: online ? null : this.today ? this.today.me.streak : undefined,
      share: online ? 'wait' : this.today ? 'ready' : 'hidden',
      showBoard: this.today !== null,
      note: '',
    };
    // painting the slip needs a large canvas; if the browser refuses one (low memory on a
    // phone), a plain slip still shows the result and "Play again"
    let painted = true;
    const render = () => {
      if (!painted) return;
      try {
        putCanvas(this, 'slip', timed('slip', () => slipCanvas(info)));
      } catch (e) {
        painted = false;
        mark(`FAILED slip: ${e instanceof Error ? e.message : String(e)}`);
        if (profOn()) console.warn('[lastbench] slip failed:', e);
      }
    };
    render();
    profReport();

    this.dim(0.5, D.dim);
    const slip = painted
      ? this.img(0, 0, 'slip', D.slip).setOrigin(0, 0)
      : this.plainSlip(info);
    if (this.reduced) {
      slip.setAlpha(0);
      this.tweens.add({ targets: slip, alpha: 1, duration: 200 });
    } else {
      slip.setY(WORLD_H * 0.6);
      this.tweens.add({ targets: slip, y: 0, duration: 280, ease: 'Cubic.easeOut' });
    }

    const zone = (r: { x: number; y: number; w: number; h: number }, fn: () => void) =>
      this.add
        .zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h)
        .setDepth(D.slipHit)
        .setInteractive({ useHandCursor: true })
        .on('pointerup', () => {
          if (!this.boardOpen) fn();
        });

    zone(SLIP_HITS.again, () => this.scene.restart());
    if (info.showBoard) zone(SLIP_HITS.board, () => this.openBoard());
    if (info.share !== 'hidden' && painted)
      zone(SLIP_HITS.post, () => {
        if (info.share !== 'ready' || preview) return;
        info.share = 'busy';
        info.note = '';
        render();
        void postShare().then((r) => {
          if (r.ok) info.share = 'done';
          else {
            info.note = r.message;
            // already posted today stays done; other failures can be retried
            info.share = r.message === 'You already posted today' ? 'done' : 'ready';
          }
          render();
        });
      });

    if (!online) return;
    void postResult(this.level.day, won).then((r) => {
      if (r.ok) {
        info.streak = r.data.me.streak;
        info.share = 'ready';
      } else {
        info.note = 'Result not saved';
      }
      render();
    });
  }

  /** The result in plain text on a paper sheet, when the painted slip cannot be made. */
  private plainSlip(info: SlipInfo): Phaser.GameObjects.Container {
    const ink = '#2b2118';
    const paper = this.add
      .image(30, 68, 'paper')
      .setOrigin(0, 0)
      .setDisplaySize(300, 536);
    const title = info.won ? 'Cleared!' : info.caught ? 'Caught out!' : 'Not this time';
    const why = info.caught
      ? 'Flicked while being watched!'
      : info.won
        ? `Day ${info.day}`
        : info.myOff
          ? 'Your own pen fell off.'
          : 'Out of flicks.';
    const parts: Phaser.GameObjects.GameObject[] = [
      paper,
      handText(this, 180, 200, title, 40, info.caught || !info.won ? '#d0312d' : ink, 700).setOrigin(0.5),
      handText(this, 180, 260, why, 24, ink).setOrigin(0.5),
      handText(this, SLIP_HITS.again.x + SLIP_HITS.again.w / 2, SLIP_HITS.again.y + 22, 'Play again', 28, ink, 700).setOrigin(0.5),
    ];
    if (info.showBoard)
      parts.push(
        handText(this, SLIP_HITS.board.x + SLIP_HITS.board.w / 2, SLIP_HITS.board.y + 22, 'Board', 28, ink, 700).setOrigin(0.5)
      );
    // room for the handwriting's overhang (the "!" was clipped)
    for (const o of parts) if (o instanceof Phaser.GameObjects.Text) o.setPadding(10, 4, 10, 4);
    return this.add.container(0, 0, parts).setDepth(D.slip);
  }

  // ---------- board ----------

  private openBoard() {
    this.boardOpen = true;
    const day = this.level.day;
    const me = this.today?.username ?? '';
    const draw = (v: BoardView) =>
      putCanvas(this, 'board', timed('board', () => boardCanvas(v, day)));
    draw({ kind: 'loading' });
    // the dim also swallows taps meant for the slip underneath
    const dim = this.dim(0.35, D.board);
    const page = this.img(0, 0, 'board', D.board + 1).setOrigin(0, 0);
    const r = BOARD_HITS.back;
    const back = this.add
      .zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h)
      .setDepth(D.board + 2)
      .setInteractive({ useHandCursor: true });
    let open = true;
    back.on('pointerup', () => {
      open = false;
      dim.destroy();
      page.destroy();
      back.destroy();
      this.boardOpen = false;
    });
    void fetchBoard().then((res) => {
      if (!open) return;
      if (!res.ok) return draw({ kind: 'message', text: res.message });
      if (res.data.top.length === 0)
        return draw({ kind: 'message', text: 'No streaks yet. Be the first.' });
      const mine = (n: string) => me !== '' && n === me;
      draw({
        kind: 'rows',
        top: res.data.top.map((row) => ({ ...row, mine: mine(row.name) })),
        me: res.data.me ? { ...res.data.me, mine: true } : null,
      });
    });
  }
}
