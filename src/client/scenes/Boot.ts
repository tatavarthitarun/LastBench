import { Scene } from 'phaser';
import { fetchToday } from '../net';
import { H, res, W } from '../art/core.ts';
import { mark } from '../prof.ts';
import { bakeSession, loadFonts, resolveSession } from './bake.ts';

export const TODAY_KEY = 'today';

export class Boot extends Scene {
  constructor() {
    super('Boot');
  }

  create() {
    mark('boot scene');
    this.cameras.main.setZoom(res()).centerOn(W / 2, H / 2);
    this.cameras.main.setBackgroundColor('#4e2e18');
    // If the server is unreachable we still play, offline, without streaks.
    void Promise.all([fetchToday(), loadFonts()]).then(async ([r]) => {
      mark('today + fonts');
      const today = r.ok ? r.data : null;
      this.registry.set(TODAY_KEY, today);
      // paint the desk, pieces and teacher once; Play reuses them on every restart
      await bakeSession(this, resolveSession(today));
      this.scene.start('Play');
    });
  }
}
