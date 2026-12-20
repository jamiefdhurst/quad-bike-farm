// Every vehicle's body ages (bodyAge.js, #123; moved from game.ts in #1890): with the hours its engine runs, and rain and sun on it out in the
// open; the wear layer draws what it has come to. Barn finds keep the look their restoration gives them. Once a second is plenty for a change
// that takes days. The tuning, game.bodyAgeParams, stays where the load makes it, as the farm's overnight wear reads it before this is set up.

import { defineFeature } from '../core/feature.ts';
import { dashClock } from './dashState.ts';

interface AgeingUnit {
  bodyAge?: { update(o: object, p: object): void, wear: number };
  barnFind?: unknown;
  mud?: { coat?: { look: { wear: number } } };
  quad: { usage: { hours: number }, position: { x: number, z: number } };
}
interface BodyWearGame {
  units: AgeingUnit[];
  weather: { rain: number, warmth: number };
  world: { covered(x: number, z: number): unknown };
  bodyAgeParams: object;
}
const isBodyWearGame = (g: object): g is BodyWearGame => 'units' in g && 'weather' in g && 'world' in g && 'bodyAgeParams' in g;

export class BodyWear {
  game: BodyWearGame;
  /** seconds since the bodies last aged */
  since = 0;

  constructor(game: BodyWearGame) {
    this.game = game;
  }

  update(dt: number): void {
    this.since += dt;
    if (this.since < 1) return;
    const { weather: w, world, units, bodyAgeParams } = this.game;
    const gameHours = (this.since * dashClock().rate()) / 3600;
    this.since = 0;
    for (const unit of units) {
      if (!unit.bodyAge || unit.barnFind) continue;
      const q = unit.quad;
      unit.bodyAge.update({ hours: q.usage.hours, gameHours, rain: w.rain, sun: w.warmth, covered: !!world.covered(q.position.x, q.position.z) }, bodyAgeParams);
      if (unit.mud?.coat) unit.mud.coat.look.wear = unit.bodyAge.wear;
    }
  }
}

// On the feature list (src/features.ts): the bodies' wear, after the weather.
export const bodyWearFeature = defineFeature({
  name: 'updateBodyWear',
  stage: 'world, weather and effects: weather',
  tier: 'half',
  why: 'wear',
  needs: ['bodyAgeParams', 'units', 'weather', 'world'],
  setup: (game) => {
    if (!isBodyWearGame(game)) throw new Error('updateBodyWear needs the units, the weather and the world');
    return new BodyWear(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
