import { Scene } from 'phaser';
import { fetchToday } from '../net';

export const TODAY_KEY = 'today';

export class Boot extends Scene {
  constructor() {
    super('Boot');
  }

  create() {
    // If the server is unreachable we still play, offline, without streaks.
    void fetchToday().then((r) => {
      this.registry.set(TODAY_KEY, r.ok ? r.data : null);
      this.scene.start('Play');
    });
  }
}
