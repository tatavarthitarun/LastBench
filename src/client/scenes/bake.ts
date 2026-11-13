import type * as Phaser from 'phaser';
import type { TodayResponse } from '../../shared/api.ts';
import { dayNumber } from '../../shared/day.ts';
import { makeLevel, type Level } from '../../shared/level.ts';
import type { PieceKind } from '../../shared/pieces.ts';
import { pickClassroom, type Classroom } from '../classrooms.ts';
import { builtTX, HAND, releaseCanvas, res, seedTX, TX } from '../art/core.ts';
import { canvasOf, loadCommon, pixelsOf, saveCommon, type CommonArt, type Pixels } from '../art/cache.ts';
import { mark, profOn, record, timed } from '../prof.ts';
import {
  builtWood,
  deskLayers,
  lightCanvases,
  seedWood,
  tallyCanvas,
  woodCanvas,
  woodRes,
} from '../art/desk.ts';
import { pieceCanvas, shadowCanvas } from '../art/pieces.ts';
import { teacherCanvas, type TeacherMode } from '../art/teacher.ts';

/** A ?day=N override is for testing: it plays that day offline and never touches the server. */
export function dayOverride(): number | null {
  const q = new URLSearchParams(window.location.search).get('day');
  if (q === null) return null;
  const n = Math.floor(Number(q));
  return Number.isFinite(n) && n >= 1 ? n : null;
}

export type Session = {
  today: TodayResponse | null;
  level: Level;
  room: Classroom;
};

/** Which day, desk and classroom to play, from the server's answer and the URL seams. */
export function resolveSession(reg: TodayResponse | null | undefined): Session {
  const override = dayOverride();
  const today = reg && override === null ? reg : null;
  const level = makeLevel(override ?? today?.day ?? dayNumber(Date.now()));
  const room = pickClassroom(
    window.location.search,
    today?.classroom ?? null,
    level.day
  );
  return { today, level, room };
}

export const deskKey = (room: Classroom) => `desk-${room.id}`;
export const bookKey = (s: Session) => `book-${s.room.id}-${s.level.day}`;
export const teacherKey = (room: Classroom, mode: TeacherMode) =>
  `teacher-${room.id}-${mode}`;
export const pieceKey = (kind: string, rival: boolean) =>
  `piece-${kind}-${rival ? 'rival' : 'me'}`;
export const shadowKey = (kind: string, soft: boolean) =>
  `shadow-${kind}-${soft ? 'soft' : 'tight'}`;
export const tallyKey = (used: number) => `tally-${used}`;

/** Add a canvas as a texture, or redraw an existing canvas texture in place. */
export function putCanvas(
  scene: Phaser.Scene,
  key: string,
  canvas: HTMLCanvasElement
): void {
  const tm = scene.textures;
  if (tm.exists(key)) {
    const t = tm.get(key) as Phaser.Textures.CanvasTexture;
    if (typeof t.refresh === 'function' && t.canvas) {
      if (t.canvas.width !== canvas.width || t.canvas.height !== canvas.height) {
        t.setSize(canvas.width, canvas.height);
      }
      const x = t.getContext();
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, t.canvas.width, t.canvas.height);
      x.drawImage(canvas, 0, 0);
      t.refresh();
      // copied into the texture's own canvas: free the fresh one's pixels now
      releaseCanvas(canvas);
      return;
    }
    tm.remove(key);
  }
  tm.addCanvas(key, canvas);
}

function addOnce(
  scene: Phaser.Scene,
  key: string,
  make: () => HTMLCanvasElement
): void {
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, make());
}

/** Wait for the bundled fonts so canvas text is drawn in Caveat / Crimson Pro. */
export async function loadFonts(): Promise<void> {
  if (!('fonts' in document)) return;
  const specs = [
    '500 20px Caveat',
    '600 20px Caveat',
    '700 20px Caveat',
    '400 14px "Crimson Pro"',
    '700 22px "Crimson Pro"',
  ];
  try {
    await Promise.race([
      Promise.all(specs.map((f) => document.fonts.load(f))),
      new Promise((r) => window.setTimeout(r, 3000)),
    ]);
  } catch {
    /* fall back to the system stack */
  }
}

/** Piece kinds on today's desk (only these are painted). */
function kindsOf(s: Session): PieceKind[] {
  return [...new Set(s.level.pieces.map((p) => p.kind))];
}

/**
 * Textures that do not depend on the day: paper and pencil grain, the wood, the window
 * light. Painted while the server answers, so the network wait is not wasted.
 */
export function bakeCommon(scene: Phaser.Scene, cached: CommonArt | null = null): void {
  if (scene.textures.exists('light-mul')) return;
  if (cached) {
    timed('restore cached art', () => {
      const tiles: Record<string, HTMLCanvasElement | null> = {};
      for (const [k, p] of Object.entries(cached.items))
        if (k !== 'wood') tiles[k] = canvasOf(p);
      seedTX(tiles);
      const w = cached.items.wood;
      const c = w ? canvasOf(w) : null;
      if (c) seedWood(c);
    });
  }
  timed('textures (TX)', TX);
  timed('wood', woodCanvas);
  const l = timed('light', lightCanvases);
  scene.textures.addCanvas('light-mul', l.mul);
  scene.textures.addCanvas('light-scr', l.scr);
  // tiny flat colours, stretched: the dim behind papers, and plain paper for the fallback
  // slip (shapes drawn after the blend-mode light overlays do not show in WebGL)
  const flat = (col: string) => () => {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    const x = c.getContext('2d');
    if (x) {
      x.fillStyle = col;
      x.fillRect(0, 0, 4, 4);
    }
    return c;
  };
  addOnce(scene, 'dim', flat('#140c06'));
  addOnce(scene, 'paper', flat('#FBF8EE'));
}

let artP: Promise<CommonArt | null> | null = null;
let saveArt = false;

/** Look up the per-viewer art cache; call as early as possible (needs the resolution). */
export function startArtCache(): void {
  artP ??= loadCommon(woodRes());
}

/** bakeCommon, using the art cache when it has this build's textures. */
export async function bakeCommonCached(scene: Phaser.Scene): Promise<void> {
  if (scene.textures.exists('light-mul')) return;
  const t = performance.now();
  const art = artP ? await artP : null;
  record(art ? 'art cache hit' : 'art cache miss', t);
  bakeCommon(scene, art);
  saveArt = !art;
}

/** True once, if the grain textures were painted fresh and should be cached. */
export function takeSaveArt(): boolean {
  const v = saveArt;
  saveArt = false;
  return v;
}

/** What the first frame needs: the desk and today's page, today's pieces, the tally. */
export function bakeEssentials(scene: Phaser.Scene, s: Session): void {
  if (!scene.textures.exists(deskKey(s.room)) || !scene.textures.exists(bookKey(s))) {
    mark('bake start');
    bakeCommon(scene);
    const d = timed('desk + page', () => deskLayers(s.room, s.level.page));
    if (scene.textures.exists(deskKey(s.room))) scene.textures.remove(deskKey(s.room));
    scene.textures.addCanvas(deskKey(s.room), d.base);
    scene.textures.addCanvas(bookKey(s), d.book);
  }
  timed('pieces+shadows', () => {
    for (const kind of kindsOf(s)) {
      const rival = s.level.pieces.some((p) => p.kind === kind && p.owner === 'rival');
      if (rival) addOnce(scene, pieceKey(kind, true), () => pieceCanvas(kind, true));
      addOnce(scene, shadowKey(kind, true), () => shadowCanvas(kind, true));
      addOnce(scene, shadowKey(kind, false), () => shadowCanvas(kind, false));
    }
    addOnce(scene, pieceKey('pen', false), () => pieceCanvas('pen', false));
  });
  ensureTally(scene, 0);
  mark('bake end');
}

export function ensureTally(scene: Phaser.Scene, used: number): void {
  addOnce(scene, tallyKey(used), () => tallyCanvas(used));
}

/** Run `fn` when the browser is idle (or soon), so it never delays a frame much. */
function idle(fn: () => void): void {
  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
  };
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(fn, { timeout: 400 });
  else window.setTimeout(fn, 30);
}

/** Longest a single bake step may take before the next one goes ahead anyway. */
const JOB_MS = 1500;

/** Resolve with `p`, or reject after `ms` so one stuck step can never hold up the rest. */
function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error(`${what} timed out`)), ms);
    p.then(
      (v) => {
        window.clearTimeout(t);
        resolve(v);
      },
      (e: unknown) => {
        window.clearTimeout(t);
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    );
  });
}

/** A bake step failed: the game carries on; `?prof=1` shows what and why. */
function failed(what: string, e: unknown): void {
  const msg = e instanceof Error ? e.message : String(e);
  mark(`FAILED ${what}: ${msg}`);
  if (profOn()) console.warn(`[lastbench] ${what} failed:`, e);
}

const teacherJobs = new Map<string, Promise<boolean>>();

/**
 * Paint one teacher pose into a texture, once. Calls for a pose already on its way share
 * that bake. Resolves true when the texture exists, false if painting failed or timed out
 * (never rejects).
 */
export function bakeTeacher(
  scene: Phaser.Scene,
  room: Classroom,
  mode: TeacherMode
): Promise<boolean> {
  const key = teacherKey(room, mode);
  if (scene.textures.exists(key)) return Promise.resolve(true);
  const running = teacherJobs.get(key);
  if (running) return running;
  const t = performance.now();
  const job = withTimeout(teacherCanvas(room.id, mode, room.caughtLine), JOB_MS, `teacher ${mode}`)
    .then((c) => {
      const game = scene.sys.game as Phaser.Game | undefined;
      if (!game) return false; // game torn down
      const tm = game.textures;
      if (!tm.exists(key)) tm.addCanvas(key, c);
      record(`teacher ${mode}`, t);
      return tm.exists(key);
    })
    .catch((e: unknown) => {
      failed(`teacher ${mode}`, e);
      return false;
    })
    .finally(() => teacherJobs.delete(key));
  teacherJobs.set(key, job);
  return job;
}

/**
 * All three teacher poses, the one you can get caught in first. They must exist before
 * the teacher's clock starts, so Play waits on this (it always settles, within about
 * JOB_MS per pose even when painting fails).
 */
export async function bakeTeachers(scene: Phaser.Scene, room: Classroom): Promise<boolean> {
  let ok = true;
  for (const m of ['caught', 'over', 'warning'] as const)
    ok = (await bakeTeacher(scene, room, m)) && ok;
  return ok;
}

/**
 * Everything not needed for the first frame and not urgent, one piece per idle slot: the
 * other tally marks and the art cache save. (The teacher's poses are baked by Play, see
 * bakeTeachers.) Each step has a time limit and its errors are caught, so one failing
 * step never stops the ones after it.
 */
export function bakeExtras(scene: Phaser.Scene, saveArt = false, afterMs = 0): void {
  const jobs: { name: string; run: () => void | Promise<void> }[] = [];
  for (let i = 1; i <= 3; i++) jobs.push({ name: `tally ${i}`, run: () => ensureTally(scene, i) });
  if (saveArt)
    jobs.push({
      name: 'art cache save',
      run: () => {
        // keep the slow grain textures for next time
        const items: Record<string, Pixels> = {};
        const wood = builtWood();
        const px = wood ? pixelsOf(wood) : null;
        if (px) items.wood = px;
        for (const [k, c] of Object.entries(builtTX() ?? {})) {
          const p = pixelsOf(c);
          if (p) items[k] = p;
        }
        void saveCommon(woodRes(), items);
      },
    });
  const next = () => {
    const job = jobs.shift();
    if (!job) return;
    idle(() => {
      if (!scene.sys.game) return; // game torn down
      let p: Promise<void>;
      try {
        p = withTimeout(Promise.resolve(job.run()), JOB_MS, job.name);
      } catch (e) {
        p = Promise.reject(e instanceof Error ? e : new Error(String(e)));
      }
      void p.catch((e: unknown) => failed(job.name, e)).then(next);
    });
  };
  // start once the opening motion is over, so it stays smooth
  window.setTimeout(next, afterMs);
}

/** Plain Phaser text in the handwriting font, crisp at the render resolution. */
export function handText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  s: string,
  size: number,
  color: string,
  weight = 600
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, s, {
    fontFamily: HAND,
    fontSize: `${size}px`,
    fontStyle: String(weight),
    color,
  });
  t.setResolution(res());
  return t;
}
