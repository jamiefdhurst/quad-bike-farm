// The tarmac (#1890, from game.ts): Jess egging you on and Amy telling you off for squealing the tyres while you ride the farm road (tarmac.js).
// The girls' own faster riding on it reads the same numbers, which each girl is handed here. Tested on a stand-in game in
// tests/habitFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { TarmacWatch, TARMAC_PARAM_RANGES, onTarmac } from './tarmac.ts';
import { squealLevel, slipAngle, type DEFAULT_SQUEAL_PARAMS } from '../vehicle/tyreSqueal.ts';
import { girlOf, type HabitGirl, type Point } from './habitGame.ts';

interface TarmacQuad {
  position: Point;
  yaw: number;
  speed: number;
  brake?: number;
  physics: { body: { linvel(): { x: number, z: number } }, traction?: { spin?: number } | null };
}
interface TarmacGirl extends HabitGirl {
  tarmacParams?: object;
}
interface TarmacGame {
  world: { roads: { road(id: string): unknown, onRoad(name: string, x: number, z: number): boolean }, squealParams: typeof DEFAULT_SQUEAL_PARAMS };
  riddenUnit?: { quad: TarmacQuad } | null;
  companions: TarmacGirl[];
}
const isTarmacGame = (g: object): g is TarmacGame => ['world', 'companions'].every((n) => n in g);

export class TarmacTalk {
  game: TarmacGame;
  watch = new TarmacWatch();

  constructor(game: TarmacGame) {
    this.game = game;
    for (const c of game.companions) c.tarmacParams = this.watch.p; // the girls ride faster on the farm road
  }

  update(dt: number): void {
    const { world, riddenUnit, companions } = this.game;
    const road = world.roads.road('farm') ? world.roads : null;
    const q = riddenUnit?.quad;
    let you = null;
    if (q && road) {
      const v = q.physics.body.linvel();
      const forward = v.x * Math.sin(q.yaw) + v.z * Math.cos(q.yaw);
      const sideways = v.x * Math.cos(q.yaw) - v.z * Math.sin(q.yaw);
      const on = onTarmac(road, q.position.x, q.position.z);
      const speed = Math.abs(q.speed);
      const slip = slipAngle(forward, sideways);
      you = { onRoad: on, speed, squeal: on ? squealLevel(world.squealParams, { tarmac: 1, slip, speed, brake: q.brake ?? 0, spin: q.physics.traction?.spin ?? 0 }) : 0 };
    }
    const girls = companions.map((c) => ({
      id: c.character.id,
      free: c.availability().free,
      role: c.fsm.is('driving') ? 'driving' : q && c.fsm.is('seated') && c.seatKind === 'pillion' && c.quad === q ? 'pillion' : null,
      onRoad: onTarmac(road, c.root.position.x, c.root.position.z),
      distance: q ? Math.hypot(c.root.position.x - q.position.x, c.root.position.z - q.position.z) : Infinity,
    }));
    for (const e of this.watch.update(dt, { you, girls })) girlOf(companions, e.girl)?.voice.say(e.type === 'egg' ? 'roadEgg' : 'roadScold', { urgent: true });
  }
}

// On the feature list (src/features.ts): every frame.
export const tarmacFeature = defineFeature({
  name: 'updateTarmac',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'notices',
  needs: ['companions', 'riddenUnit', 'world'],
  setup: (game) => {
    if (!isTarmacGame(game)) throw new Error('updateTarmac needs the girls and the farm road');
    return new TarmacTalk(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsDo, 'Tarmac', host.watch.p, TARMAC_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
