import type * as Phaser from 'phaser';
import type { TodayResponse } from '../../shared/api.ts';
import { dayNumber } from '../../shared/day.ts';
import { makeLevel, type Level } from '../../shared/level.ts';
import type { PieceKind } from '../../shared/pieces.ts';
import { pickClassroom, type Classroom } from '../classrooms.ts';
import { builtTX, HAND, res, seedTX, TX } from '../art/core.ts';
import { canvasOf, loadCommon, pixelsOf, saveCommon, type CommonArt, type Pixels } from '../art/cache.ts';
import { mark, record, timed } from '../prof.ts';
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
  addOnce(scene, 'dim', () => {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    const x = c.getContext('2d');
    if (x) {
      x.fillStyle = '#140c06';
      x.fillRect(0, 0, 4, 4);
    }
    return c;
  });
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

/**
 * Everything not needed for the first frame, one piece per idle slot: the other tally
 * marks and the teacher's three poses (they only appear after the first flick settles).
 */
export function bakeExtras(
  scene: Phaser.Scene,
  s: Session,
  saveArt = false,
  afterMs = 0
): void {
  const jobs: (() => void | Promise<void>)[] = [];
  for (let i = 1; i <= 3; i++) jobs.push(() => ensureTally(scene, i));
  const modes: TeacherMode[] = ['warning', 'over', 'caught'];
  for (const m of modes)
    jobs.push(async () => {
      const key = teacherKey(s.room, m);
      if (scene.textures.exists(key)) return;
      const t = performance.now();
      try {
        const c = await teacherCanvas(s.room.id, m, s.room.caughtLine);
        if (!scene.textures.exists(key)) scene.textures.addCanvas(key, c);
      } catch {
        /* the game still works without the teacher art; Play checks the key */
      }
      record(`teacher ${m}`, t);
    });
  if (saveArt)
    jobs.push(() => {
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
    });
  const next = () => {
    const job = jobs.shift();
    if (!job) return;
    idle(() => {
      if (!scene.sys.game) return; // game torn down
      void Promise.resolve(job()).then(next);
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
