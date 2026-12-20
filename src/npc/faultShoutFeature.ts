// Shouting a fault (#1890, from game.ts): a girl behind or beside you sees smoke, steam, a soft tyre or a loose silencer on your quad and shouts
// it (shoutFault.js). Tested on a stand-in game in tests/habitFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { FaultShout, SHOUT_PARAM_RANGES } from './shoutFault.ts';
import { girlOf, type HabitGirl, type Point } from './habitGame.ts';

interface ShoutQuad {
  position: Point;
  yaw: number;
  forwardSpeed: number;
  faults: { levels: { puncture: number } };
  engine: { isRunning: boolean; oilRich: number; steam: number; dieselSoak: number; silencerBlown: boolean };
}
interface ShoutGirl extends HabitGirl {
  isSeated?: boolean;
}
interface ShoutGame {
  riddenUnit?: { quad: ShoutQuad } | null;
  companions: ShoutGirl[];
  menu: { isOpen: boolean };
}
const isShoutGame = (g: object): g is ShoutGame => ['companions', 'menu'].every((n) => n in g);

export class FaultShouts {
  game: ShoutGame;
  shout = new FaultShout();

  constructor(game: ShoutGame) {
    this.game = game;
  }

  update(dt: number): void {
    const { riddenUnit, companions, menu } = this.game;
    const q = riddenUnit?.quad;
    const e = q?.engine;
    const girls = companions.map((c) => ({
      id: c.character.id,
      x: c.root.position.x,
      z: c.root.position.z,
      // Not on your quad, and not busy at the menu or climbing on or off something.
      watching: !menu.isOpen && !(c.quad === q && (c.isSeated || c.fsm.is('mounting'))) && c.fsm.is('idle', 'walking', 'driving', 'seated', 'resting'),
    }));
    const running = !!q && !!e?.isRunning;
    const signs = q && e && running ? { oil: e.oilRich, steam: e.steam, diesel: e.dieselSoak, tyre: q.faults.levels.puncture, hanging: e.silencerBlown } : {};
    const ctx = { quad: q && running ? { x: q.position.x, z: q.position.z, yaw: q.yaw, speed: q.forwardSpeed } : null, signs, girls };
    for (const ev of this.shout.update(dt, ctx)) {
      girlOf(companions, ev.girl)?.voice.say(`shout${ev.what[0].toUpperCase()}${ev.what.slice(1)}`, { urgent: true });
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const faultShoutFeature = defineFeature({
  name: 'updateFaultShout',
  stage: 'farm features: air',
  tier: 'tenth',
  why: 'talk',
  needs: ['companions', 'menu', 'riddenUnit'],
  setup: (game) => {
    if (!isShoutGame(game)) throw new Error('updateFaultShout needs the girls and the menu');
    return new FaultShouts(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsAndYou, 'Shouting a fault', host.shout.p, SHOUT_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
