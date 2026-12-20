// The seat and the frozen cable as the weather finds them (#1890, from game.ts): a split seat soaks up the rain, a throttle cable freezes in a
// frost (quirks.js, frozenCable.js), and getting on a frosted or soaked seat gets a toast and a word from a girl near. Tested on a stand-in game in
// tests/faultFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { createRandom } from '../core/random.ts';

interface Point { x: number; z: number; distanceTo(p: Point): number }
interface QuirkUnit {
  quad: {
    position: Point;
    seatFrost: number;
    quirks: { seatStep(dt: number, o: { raining: boolean, covered: boolean }): void, sitOn(): boolean };
    iceCable: { update(dt: number, o: object): void };
  };
  engine: { isRunning: boolean, temperature: number };
}
interface QuirksGame {
  units: QuirkUnit[];
  weather: { rain: number, frost: number, temperature: number, warmth: number };
  world: { covered?: (x: number, z: number) => unknown };
  companions: { quad: { position: Point }, voice: { say(line: string, o?: object): unknown } }[];
  hud: { toast(text: string, seconds: number): void };
  seed: number;
}
const isQuirksGame = (g: object): g is QuirksGame => ['units', 'weather', 'world', 'companions', 'hud', 'seed'].every((n) => n in g);

export class SeatWatch {
  game: QuirksGame;
  /** the unit you were on last frame, so getting on is seen once */
  lastRidden: QuirkUnit | null = null;
  random: () => number;

  constructor(game: QuirksGame) {
    this.game = game;
    this.random = createRandom(game.seed ^ 0x5ea7); // which girl near says it, from the day's seed (it was Math.random in game.ts)
  }

  update(dt: number, riding: object | null): void {
    const { weather, world, units, companions, hud } = this.game;
    const raining = weather.rain > 0.25;
    let ridden: QuirkUnit | null = null;
    for (const u of units) {
      const q = u.quad;
      if (u === riding) ridden = u;
      const covered = !!world.covered?.(q.position.x, q.position.z);
      q.quirks.seatStep(dt, { raining, covered });
      // The weather as it is now: the frost and the temperature move over the day.
      q.iceCable.update(dt, { running: u.engine.isRunning, engineTemp: u.engine.temperature, covered, frost: weather.frost, temperature: weather.temperature, sun: weather.warmth });
    }
    if (ridden === this.lastRidden) return;
    this.lastRidden = ridden;
    if (!ridden) return;
    const at = ridden.quad.position;
    const remark = (situation: string) => {
      const near = companions.filter((c) => c.quad.position.distanceTo(at) < 10);
      near[Math.floor(this.random() * near.length)]?.voice.say(situation, { force: true });
    };
    if (ridden.quad.seatFrost > 0.3) {
      hud.toast('The seat is frosted over', 2.5);
      remark('seatFrosty');
    }
    if (ridden.quad.quirks.sitOn()) {
      hud.toast('The seat is split and soaked: your trousers are wet through', 3);
      remark('seatSoaked');
    }
  }
}

// On the feature list (src/features.ts): the quirks the weather works on.
export const quirksFeature = defineFeature({
  name: 'updateQuirks',
  stage: 'farm features: faults',
  tier: 'tenth',
  why: 'notices',
  needs: ['companions', 'hud', 'seed', 'units', 'weather', 'world'],
  setup: (game) => {
    if (!isQuirksGame(game)) throw new Error('updateQuirks needs the units, the weather, the world, the girls and the HUD');
    return new SeatWatch(game);
  },
  update: (host, frame) => host.update(frame.dt, frame.ridden),
});
