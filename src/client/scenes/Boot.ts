import { Scene } from 'phaser';
import type { TodayResponse } from '../../shared/api.ts';
import { todayOnce } from '../net';
import { H, res, W } from '../art/core.ts';
import { mark } from '../prof.ts';
import {
  bakeCommonCached,
  bakeEssentials,
  loadFonts,
  resolveSession,
} from './bake.ts';

export const TODAY_KEY = 'today';
/** Set once the server's answer for today is in (null when offline). */
export const TODAY_READY = 'today-ready';

export class Boot extends Scene {
  constructor() {
    super('Boot');
  }

  create() {
    mark('boot scene');
    this.cameras.main.setZoom(res()).centerOn(W / 2, H / 2);
    this.cameras.main.setBackgroundColor('#4e2e18');
    let settled = false;
    let today: TodayResponse | null = null;
    // If the server is unreachable we still play, offline, without streaks.
    void todayOnce().then((r) => {
      today = r.ok ? r.data : null;
      settled = true;
      mark('today');
      this.registry.set(TODAY_KEY, today);
      this.registry.set(TODAY_READY, true);
    });
    const fonts = loadFonts();
    // let the "today" request go out first, then paint what does not depend on the day
    window.setTimeout(() => {
      void Promise.all([bakeCommonCached(this), fonts]).then(() => {
        mark('common art + fonts');
        // The day and classroom are known locally (the server agrees except at a clock
        // edge); Play checks the server's answer when it lands and repaints if it differs.
        bakeEssentials(this, resolveSession(settled ? today : null));
        this.scene.start('Play');
      });
    }, 0);
  }
}
