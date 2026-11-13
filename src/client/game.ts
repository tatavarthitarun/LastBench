import * as Phaser from 'phaser';
import { AUTO, Game } from 'phaser';
import { WORLD_H, WORLD_W } from '../shared/level.ts';
import { setRes } from './art/core.ts';
import { Boot } from './scenes/Boot';
import { Play } from './scenes/Play';
import { startArtCache } from './scenes/bake.ts';
import { mark } from './prof.ts';
import { todayOnce } from './net.ts';

mark('script start');
// ask the server for today right away; the desk is painted while it answers
void todayOnce();

/**
 * Render resolution: backing-store pixels per world unit. The world stays 360x640; the
 * canvas is that times the device pixel ratio (and the fit scale), so the procedural art
 * is drawn sharp.
 *
 * Sized for the largest view this page can be shown at, not the window at boot: on desktop
 * the game starts in a small expanded frame and can then go fullscreen, so the screen size
 * counts too. Capped by texture memory (each full-screen texture is 360x640 x R^2 x 4
 * bytes) and by the 2048 px texture limit some phones still have.
 */
export function renderRes(): number {
  const dpr = window.devicePixelRatio || 1;
  const fitOf = (w: number, h: number) => {
    const f = Math.min(w / WORLD_W, h / WORLD_H);
    return Number.isFinite(f) && f > 0 ? f : 0;
  };
  const fit = Math.max(
    fitOf(window.innerWidth, window.innerHeight),
    fitOf(window.screen?.width ?? 0, window.screen?.height ?? 0),
    1
  );
  const touch =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  // phones: 640 x 3 = 1920 px stays under 2048; desktop GPUs take far bigger textures
  const cap = touch ? 3 : 3.5;
  return Math.max(1, Math.min(cap, Math.ceil(dpr * fit * 4) / 4));
}

const R = renderRes();
setRes(R);
startArtCache();
mark(`res ${R}`);

const config: Phaser.Types.Core.GameConfig = {
  type: AUTO,
  parent: 'game-container',
  backgroundColor: '#4e2e18',
  scale: {
    // Fixed logical size, scaled to fit the web view while keeping the aspect ratio.
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: Math.round(WORLD_W * R),
    height: Math.round(WORLD_H * R),
  },
  physics: {
    default: 'matter',
    matter: {
      gravity: { x: 0, y: 0 },
      debug: false,
      runner: { fps: 60 },
    },
  },
  scene: [Boot, Play],
};

const StartGame = (parent: string) => {
  return new Game({ ...config, parent });
};

document.addEventListener('DOMContentLoaded', () => {
  StartGame('game-container');
});
