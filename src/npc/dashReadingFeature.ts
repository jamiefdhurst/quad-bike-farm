// Reading the dash out (#1890, from game.ts): the girl on your back reads out a lamp, the fuel or the temperature (dashReading.js). Tested on a
// stand-in game in tests/habitFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { DashReader, READING_PARAM_RANGES } from './dashReading.ts';
import { girlOf, isRiddenUnit, type HabitGirl } from './habitGame.ts';

interface DashQuad {
  lamps?: { fuel?: boolean, temp?: boolean } | null;
  fuel: { level: number };
  engine: { isRunning: boolean; temperature: number };
  forwardSpeed: number;
  throttle: number;
}
interface DashGame {
  companions: HabitGirl[];
  menu: { isOpen: boolean };
}
const isDashGame = (g: object): g is DashGame => ['companions', 'menu'].every((n) => n in g);

export class DashReading {
  game: DashGame;
  reader = new DashReader();

  constructor(game: DashGame) {
    this.game = game;
  }

  update(dt: number, ridden: { quad: DashQuad } | null): void {
    const { companions, menu } = this.game;
    const q = ridden?.quad;
    const girls = companions.map((c) => ({ id: c.character.id, onBack: !!q && c.quad === q && c.fsm.is('seated') && c.seatKind === 'pillion' }));
    const dash = q ? { fuelLamp: !!q.lamps?.fuel, tempLamp: !!q.lamps?.temp, fuelLevel: q.fuel.level, temperature: q.engine.temperature } : {};
    const events = this.reader.update(dt, { riding: !!q && q.engine.isRunning && !menu.isOpen, girls, dash, speed: Math.abs(q?.forwardSpeed ?? 0), throttle: q?.throttle ?? 0 });
    for (const e of events) girlOf(companions, e.girl)?.voice.say(`read${e.what[0].toUpperCase()}${e.what.slice(1)}`, { force: true });
  }
}

// On the feature list (src/features.ts): every frame.
export const dashReadingFeature = defineFeature({
  name: 'updateDashReading',
  stage: 'farm features: lane',
  tier: 'tenth',
  why: 'talk',
  needs: ['companions', 'menu'],
  setup: (game) => {
    if (!isDashGame(game)) throw new Error('updateDashReading needs the girls and the menu');
    return new DashReading(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsAndYou, 'Reading the dash', host.reader.p, READING_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt, isRiddenUnit<DashQuad>(frame.ridden) ? frame.ridden : null),
});
