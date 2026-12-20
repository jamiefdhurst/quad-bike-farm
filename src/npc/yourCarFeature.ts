// Your car (#1890, from game.ts's updateYourCar, #229): a girl sat in it while you drive it has a view on it now and then, the bottles, the smell
// of diesel, the CDs. When she first says so, and how long after, now come from a stream of the game's seed rather than Math.random, which a new
// file may not use. Tested on a stand-in game in tests/carFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { createRandom } from '../core/random.ts';
import type { Bigs, CarGirl } from './carGame.ts';

interface YourCarGame {
  bigs: Bigs;
  companions: CarGirl[];
  riddenUnit: unknown;
  seed: number;
}
const isYourCarGame = (g: object): g is YourCarGame => ['bigs', 'companions', 'riddenUnit', 'seed'].every((n) => n in g);

export class YourCar {
  game: YourCarGame;
  /** seconds until the next remark, while a girl rides in it with you; null until a drive with her starts */
  remarkIn: number | null = null;
  random: () => number;

  constructor(game: YourCarGame) {
    this.game = game;
    this.random = createRandom(game.seed ^ 0x7c4f);
  }

  update(dt: number): void {
    const { bigs, companions } = this.game;
    const l = bigs.first('vauclair');
    if (!l?.unit || this.game.riddenUnit !== l.unit || Math.abs(l.unit.quad.speed) < 3) return;
    const aboard = companions.filter((c) => c.onHayRide && c.trailer === l.mount && c.fsm.is('onTrailer'));
    if (!aboard.length) {
      this.remarkIn = null;
      return;
    }
    this.remarkIn = (this.remarkIn ?? 20 + this.random() * 40) - dt; // a while into the drive, then the line's own cooldown spaces them
    if (this.remarkIn > 0) return;
    this.remarkIn = 60 + this.random() * 90;
    aboard[Math.floor(this.random() * aboard.length)].voice.say('yourCarRide', { chance: 0.8 });
  }
}

// On the feature list (src/features.ts): every frame.
export const yourCarFeature = defineFeature({
  name: 'updateYourCar',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'talk',
  needs: ['bigs', 'companions', 'riddenUnit', 'seed'],
  setup: (game) => {
    if (!isYourCarGame(game)) throw new Error('updateYourCar needs your car, the girls and the seed');
    return new YourCar(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
