import * as Phaser from 'phaser';
import { AUTO, Game } from 'phaser';
import { WORLD_H, WORLD_W } from '../shared/level.ts';
import { Boot } from './scenes/Boot';
import { Play } from './scenes/Play';

const config: Phaser.Types.Core.GameConfig = {
  type: AUTO,
  parent: 'game-container',
  backgroundColor: '#6b4226',
  scale: {
    // Fixed logical size, scaled to fit the web view while keeping the aspect ratio.
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: WORLD_W,
    height: WORLD_H,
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
