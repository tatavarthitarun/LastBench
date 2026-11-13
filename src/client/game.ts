import * as Phaser from 'phaser';
import { AUTO, Game } from 'phaser';
import { WORLD_H, WORLD_W } from '../shared/level.ts';
import { setRes } from './art/core.ts';
import { Boot } from './scenes/Boot';
import { Play } from './scenes/Play';

/**
 * Render resolution: backing-store pixels per world unit. The world stays 360x640; the
 * canvas is that times the device pixel ratio (and the fit scale), so the procedural art
 * is drawn sharp. Capped to keep texture memory and boot time sane on phones.
 */
function renderRes(): number {
  const dpr = window.devicePixelRatio || 1;
  const fit = Math.min(window.innerWidth / WORLD_W, window.innerHeight / WORLD_H);
  const r = dpr * (Number.isFinite(fit) && fit > 0 ? fit : 1);
  return Math.max(1, Math.min(2.5, Math.round(r * 4) / 4));
}

const R = renderRes();
setRes(R);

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
