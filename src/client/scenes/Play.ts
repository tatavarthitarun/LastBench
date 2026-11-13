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
import { fetchBoard, postResult, postShare } from '../net';
import { TODAY_KEY } from './Boot';
import { res, rot2 } from '../art/core.ts';
import { mark, profReport } from '../prof.ts';
import { TALLY_BOX } from '../art/desk.ts';
import {
  BOARD_HITS,
  boardCanvas,
  SLIP_HITS,
  slipCanvas,
  type BoardView,
  type SlipInfo,
} from '../art/slip.ts';
import type { TeacherMode } from '../art/teacher.ts';
import {
  bakeSession,
  deskKey,
  handText,
  pieceKey,
  putCanvas,
  resolveSession,
  shadowKey,
  tallyKey,
  teacherKey,
} from './bake.ts';

type Body = ReturnType<Phaser.Physics.Matter.Factory['rectangle']>;
type State = 'aim' | 'moving' | 'done';

type Piece = {
  spec: PieceSpec;
  body: Body;
  img: Phaser.GameObjects.Image;
  tight: Phaser.GameObjects.Image;
  soft: Phaser.GameObjects.Image;
  onBook: boolean;
};

const MAX_FLICKS = 3;
const GRAB_RADIUS = 46;
const MAX_PULL = 110;
const MIN_PULL = 10;
const SPEED_PER_PX = 0.15; // matter px per step, per px of pull (max ~16.5, keeps tunnelling away)
const CALM_FRAMES = 10;
const SAFETY_MS = 6000;

const GRAPHITE = 0x3a3a3a;
const HL = 0xf5d547;
const HL_EDGE = 0xe0ad12;
const PAPER = 0xf7f2e4;

/** Shadow offsets in world space (light from the top-left). */
const TIGHT_OFF = { x: 0.6, y: 0.9 };
const SOFT_OFF = { x: 3.2, y: 4.6 };

/** Ease-out (close to cubic-bezier(.23,1,.32,1)) for short UI motion. */
const easeOut = (t: number) => 1 - Math.pow(1 - Phaser.Math.Clamp(t, 0, 1), 4);

const D = {
  desk: 0,
  shadow: 1,
  piece: 2,
  aim: 5,
  light: 6,
  teacher: 7,
  hint: 8,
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
  private ready = false;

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
    this.caughtAt = 0;
    this.teacher = null;
    this.ready = false;
    this.boardOpen = false;
    this.teacherDev = teacherDev();
    this.reduced = reducedMotion();
    this.cameras.main.setZoom(res()).centerOn(WORLD_W / 2, WORLD_H / 2);

    const s = resolveSession(this.registry.get(TODAY_KEY));
    this.today = s.today;
    this.online = this.today !== null;
    this.level = s.level;
    this.room = s.room;
    // Boot normally paints everything; this only waits if something is missing
    void bakeSession(this, s).then(() => this.build());
  }

  private img(x: number, y: number, key: string, depth: number) {
    return this.add
      .image(x, y, key)
      .setScale(1 / res())
      .setDepth(depth);
  }

  private build() {
    this.img(0, 0, deskKey(this.room), D.desk).setOrigin(0, 0);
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

    const slip = slipDev();
    if (slip) {
      this.caught = slip === 'caught';
      this.state = 'done';
      this.showResult(slip === 'won' ? 'won' : 'lost', true);
      return;
    }
    this.makeHint();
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
    const piece: Piece = { spec, body, img, tight, soft, onBook: true };
    this.syncGfx(piece);
    return piece;
  }

  private syncGfx(p: Piece) {
    const { x, y } = p.body.position;
    const a = p.body.angle;
    p.img.setPosition(x, y).setRotation(a);
    if (p.spec.kind === 'pen') p.img.setFlipY(litFlip(a));
    p.tight.setPosition(x + TIGHT_OFF.x, y + TIGHT_OFF.y).setRotation(a);
    p.soft.setPosition(x + SOFT_OFF.x, y + SOFT_OFF.y).setRotation(a);
  }

  // ---------- hint ----------

  private makeHint() {
    const me = this.myPiece();
    const ring = this.add.graphics().setDepth(D.aim);
    ring.lineStyle(2, GRAPHITE, 0.75);
    ring.strokeCircle(0, 0, 42);
    ring.setPosition(me.body.position.x, me.body.position.y);
    if (this.reduced) ring.setAlpha(0.7);
    else
      this.tweens.add({
        targets: ring,
        scale: { from: 0.9, to: 1.1 },
        alpha: { from: 0.9, to: 0.3 },
        duration: 900,
        yoyo: true,
        repeat: -1,
      });
    const line = handText(
      this,
      WORLD_W / 2,
      616,
      'Pull back on your blue pen and let go',
      21,
      '#f7f2e4'
    )
      .setOrigin(0.5)
      .setDepth(D.hint)
      .setShadow(0, 1, 'rgba(0,0,0,.7)', 4, false, true);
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

  /**
   * Pencil aim: a dotted line in the flick direction with paper-coloured halos so it reads
   * on wood too, and a power arc round the pen that turns highlighter yellow at full pull.
   */
  private drawAim(pointer: Phaser.Input.Pointer) {
    const g = this.aimGfx;
    g.clear();
    const me = this.myPiece();
    const px = me.body.position.x;
    const py = me.body.position.y;
    const v = this.pull(pointer);
    const len = v.length();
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
    const span = Phaser.Math.DegToRad(20 + 90 * k);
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
      this.caughtAt = this.time.now;
      this.clearHint();
      this.state = 'done';
      this.time.delayedCall(1100, () => this.showResult(this.outcome()));
      return;
    }
    const me = this.myPiece();
    const speed = len * SPEED_PER_PX;
    this.matter.setVelocity(me.body, (-v.x / len) * speed, (-v.y / len) * speed);
    this.flicksUsed++;
    this.tally.setTexture(tallyKey(Math.min(3, this.flicksUsed)));
    this.clearHint();
    this.state = 'moving';
    this.calmFrames = 0;
    this.flickAt = this.time.now;
  }

  // ---------- loop ----------

  override update(_time: number, delta: number) {
    if (!this.ready) return;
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

  private teacherImage(mode: TeacherMode): Phaser.GameObjects.Image | null {
    const key = teacherKey(this.room, mode);
    if (!this.textures.exists(key)) return null;
    if (!this.teacher) {
      this.teacher = this.img(0, 0, key, D.teacher).setOrigin(0, 0);
    } else if (this.teacher.texture.key !== key) {
      this.teacher.setTexture(key);
    }
    return this.teacher.setVisible(true);
  }

  /** Peek in, lean over, leave: positions follow her clock, so pausing it freezes her. */
  private drawTeacher() {
    if (this.caught) {
      const t = this.teacherImage('caught');
      if (!t) return;
      const since = this.time.now - this.caughtAt;
      const shake = this.reduced || since > 320 ? 0 : Math.sin((since / 320) * Math.PI * 3) * 5;
      t.setPosition(shake, 0).setAlpha(1);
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
    const t = this.teacherImage(phase === 'warning' ? 'warning' : 'over');
    if (!t) return;
    if (phase === 'warning') {
      // the top of the head rises from the right edge
      if (this.reduced) t.setPosition(0, 0).setAlpha(Math.min(1, into / 150));
      else t.setPosition(0, (1 - easeOut(into / 300)) * 90).setAlpha(1);
      return;
    }
    const out = pass.crossMs - into; // ms until they leave
    if (this.reduced) {
      t.setPosition(0, 0).setAlpha(Math.min(1, into / 150, out / 150));
      return;
    }
    const inK = easeOut(into / 260);
    const outK = out < 240 ? easeOut((240 - out) / 240) : 0;
    t.setPosition((1 - inK + outK) * 160, 0).setAlpha(1);
  }

  private settle() {
    this.teacherClock = true; // first flick has settled: their rounds begin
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
    const render = () => putCanvas(this, 'slip', slipCanvas(info));
    render();

    this.dim(0.5, D.dim);
    const slip = this.img(0, 0, 'slip', D.slip).setOrigin(0, 0);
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
    if (info.share !== 'hidden')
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

  // ---------- board ----------

  private openBoard() {
    this.boardOpen = true;
    const day = this.level.day;
    const me = this.today?.username ?? '';
    const draw = (v: BoardView) => putCanvas(this, 'board', boardCanvas(v, day));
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
