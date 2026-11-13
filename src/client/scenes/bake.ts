import type * as Phaser from 'phaser';
import type { TodayResponse } from '../../shared/api.ts';
import { dayNumber } from '../../shared/day.ts';
import { makeLevel, type Level } from '../../shared/level.ts';
import { PIECE_KINDS } from '../../shared/pieces.ts';
import { pickClassroom, type Classroom } from '../classrooms.ts';
import { HAND, res, TX } from '../art/core.ts';
import { mark, record, timed } from '../prof.ts';
import { deskCanvas, lightCanvases, tallyCanvas } from '../art/desk.ts';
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

/** Paint every texture the Play scene needs for this session. Cached across restarts. */
export async function bakeSession(
  scene: Phaser.Scene,
  s: Session
): Promise<void> {
  if (!scene.textures.exists(deskKey(s.room))) mark('bake start');
  timed('textures (TX)', TX);
  addOnce(scene, deskKey(s.room), () => timed('desk total', () => deskCanvas(s.room, s.level.page)));
  if (!scene.textures.exists('light-mul')) {
    const l = timed('light', lightCanvases);
    scene.textures.addCanvas('light-mul', l.mul);
    scene.textures.addCanvas('light-scr', l.scr);
  }
  timed('pieces+shadows', () => {
    for (const kind of PIECE_KINDS) {
      addOnce(scene, pieceKey(kind, true), () => pieceCanvas(kind, true));
      addOnce(scene, shadowKey(kind, true), () => shadowCanvas(kind, true));
      addOnce(scene, shadowKey(kind, false), () => shadowCanvas(kind, false));
    }
    addOnce(scene, pieceKey('pen', false), () => pieceCanvas('pen', false));
  });
  timed('tallies', () => {
    for (let i = 0; i <= 3; i++) addOnce(scene, tallyKey(i), () => tallyCanvas(i));
  });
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
  const modes: TeacherMode[] = ['warning', 'over', 'caught'];
  const tt = performance.now();
  await Promise.all(
    modes.map(async (m) => {
      const key = teacherKey(s.room, m);
      if (scene.textures.exists(key)) return;
      try {
        scene.textures.addCanvas(
          key,
          await teacherCanvas(s.room.id, m, s.room.caughtLine)
        );
      } catch {
        /* the game still works without her art; Play checks the key */
      }
    })
  );
  record('teachers', tt);
  mark('bake end');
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
