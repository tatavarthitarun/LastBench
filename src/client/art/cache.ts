/**
 * Per-viewer cache of the slow, day-independent textures (wood grain, paper and pencil
 * grain), so a return visit skips painting them. IndexedDB, keyed by build: a new upload
 * starts fresh. A convenience only: every access is guarded, a blocked or empty store just
 * means painting as usual, and nothing here is game state.
 */

declare const __ART_BUILD__: string;

const DB = 'lastbench-art';
const STORE = 'px';
const KEY = 'common';
const OPEN_TIMEOUT_MS = 250;

export type Pixels = { w: number; h: number; data: Uint8ClampedArray };
export type CommonArt = { build: string; res: number; items: Record<string, Pixels> };

const build = (): string => (typeof __ART_BUILD__ === 'string' ? __ART_BUILD__ : 'dev');

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), OPEN_TIMEOUT_MS);
    const done = (db: IDBDatabase | null) => {
      window.clearTimeout(timer);
      resolve(db);
    };
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => done(req.result);
      req.onerror = () => done(null);
      req.onblocked = () => done(null);
    } catch {
      done(null);
    }
  });
}

/** The cached textures for this build and wood resolution, or null. Never rejects. */
export async function loadCommon(woodRes: number): Promise<CommonArt | null> {
  try {
    const db = await open();
    if (!db) return null;
    const v = await new Promise<unknown>((resolve) => {
      try {
        const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    db.close();
    const art = v as CommonArt | null | undefined;
    if (!art || art.build !== build() || art.res !== woodRes || !art.items) return null;
    return art;
  } catch {
    return null;
  }
}

/** Store the textures (replacing any older build). Fire and forget. */
export async function saveCommon(woodRes: number, items: Record<string, Pixels>): Promise<void> {
  try {
    const db = await open();
    if (!db) return;
    const art: CommonArt = { build: build(), res: woodRes, items };
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(art, KEY);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
    }
  } catch {
    /* storage blocked: fine */
  }
}

/** Raw pixels of a canvas, for saving. */
export function pixelsOf(c: HTMLCanvasElement): Pixels | null {
  try {
    const x = c.getContext('2d');
    if (!x) return null;
    return { w: c.width, h: c.height, data: x.getImageData(0, 0, c.width, c.height).data };
  } catch {
    return null;
  }
}

/** A canvas holding cached pixels. */
export function canvasOf(p: Pixels): HTMLCanvasElement | null {
  try {
    const c = document.createElement('canvas');
    c.width = p.w;
    c.height = p.h;
    const x = c.getContext('2d');
    if (!x || p.data.length !== p.w * p.h * 4) return null;
    x.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.w, p.h), 0, 0);
    return c;
  } catch {
    return null;
  }
}
