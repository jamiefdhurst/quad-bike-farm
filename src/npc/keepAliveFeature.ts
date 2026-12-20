// Keeping a sick one alive (#1890, from game.ts): the girl who last had a sick, running quad with nobody on it may go and sit on it to keep it
// going, and a running quad with a weak battery wants its revs kept up by whoever is free (keepAlive.js). Sending her stays on the game
// (sendToKeepAlive), as the panel does it too, and so do the shared numbers (game.keepParams), which each girl holds. Tested on a stand-in game
// in tests/habitFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { KEEPALIVE_PARAM_RANGES } from './keepAlive.ts';
import type { HabitGirl, Point } from './habitGame.ts';

interface KeepUnit {
  id: string;
  engine: { isRunning: boolean; battery: number };
  quad: { position: Point; startTrouble: number };
}
interface KeepGirl extends HabitGirl {
  keepAlive: { cool(dt: number): void };
}
interface KeepGame {
  companions: KeepGirl[];
  girlUnits: KeepUnit[];
  menu: { isOpen: boolean };
  keepParams: { goChance: number; chargeGoJess: number; weakBatteryBelow: number; goRange: number };
  wearWatch: { left: { lastWho: Map<string, string> } };
  seed: number;
  sendToKeepAlive(c: KeepGirl, unit: KeepUnit): boolean;
}
const isKeepGame = (g: object): g is KeepGame =>
  ['companions', 'girlUnits', 'menu', 'keepParams', 'wearWatch', 'seed', 'sendToKeepAlive'].every((n) => n in g);

export class KeepAliveWatch {
  game: KeepGame;
  /** whether she goes, and whether Jess goes to a weak battery, from the game's seed (it was Math.random in game.ts) */
  random: () => number;

  constructor(game: KeepGame) {
    this.game = game;
    this.random = createRandom(game.seed ^ 0x6ee9);
  }

  update(dt: number): void {
    const { companions, girlUnits, menu, keepParams: p, wearWatch } = this.game;
    for (const unit of girlUnits) {
      const q = unit.quad;
      const starting = companions.some((c) => c.fsm.is('starting') && c.quad === q);
      if (!unit.engine.isRunning && !starting) q.startTrouble = 0; // a hard start only counts while it is still running from it
    }
    if (menu.isOpen) return;
    for (const c of companions) {
      c.keepAlive.cool(dt);
      if (!c.fsm.is('idle') || this.random() >= p.goChance * dt) continue;
      const unit = girlUnits.find((u) => wearWatch.left.lastWho.get(u.id) === c.character.id);
      if (unit) this.game.sendToKeepAlive(c, unit);
      else if (this.random() < (c.character.id === 'jess' ? p.chargeGoJess : 1)) {
        // A running quad with a weak battery and nobody on it wants its revs kept up by whoever is free: Amy mostly.
        const weak = girlUnits.find((u) => u.engine.isRunning && u.engine.battery < p.weakBatteryBelow && c.root.position.distanceTo(u.quad.position) <= p.goRange);
        if (weak) this.game.sendToKeepAlive(c, weak);
      }
    }
  }
}

// On the feature list (src/features.ts): while the girls act on their own.
export const keepAliveFeature = defineFeature({
  name: 'updateKeepAlive',
  stage: 'farm features: practising',
  tier: 'half',
  why: 'timer',
  when: (_game, frame) => frame.auto,
  needs: ['companions', 'girlUnits', 'keepParams', 'menu', 'seed', 'sendToKeepAlive', 'wearWatch'],
  setup: (game) => {
    if (!isKeepGame(game)) throw new Error('updateKeepAlive needs the girls, their quads and the ledger of who left one running');
    return new KeepAliveWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsDo, 'Keeping it alive', host.game.keepParams, KEEPALIVE_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
