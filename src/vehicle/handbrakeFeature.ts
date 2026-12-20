// An empty quad rolling off with its brake off (#1890, from game.ts): the girls near it say whose fault it was, from a real tally of who last
// got off it and whether they set the brake (handbrake.js). Tested on a stand-in game in tests/faultFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { RollWatch, rollReactions, DEFAULT_HANDBRAKE_PARAMS, HANDBRAKE_PARAM_RANGES } from './handbrake.ts';

interface Point { x: number; z: number; distanceTo(p: Point): number }
interface RollingQuad {
  input?: unknown; ghost?: unknown; driver?: unknown; creeping?: unknown; towed?: unknown; passenger?: unknown; pushLeft?: number;
  parkBrake: boolean; lastLeft: { who: string, braked: boolean } | null; velocity: Point; position: Point;
}
interface HandbrakeGame {
  units: { id: string, spec: { tractor?: unknown }, quad: RollingQuad }[];
  companions: { character: { id: string }, root: { position: Point }, fsm: { is(...states: string[]): boolean }, voice: { say(line: string, o?: object): unknown } }[];
}
const isHandbrakeGame = (g: object): g is HandbrakeGame => 'units' in g && 'companions' in g;

export class HandbrakeWatch {
  game: HandbrakeGame;
  params = { ...DEFAULT_HANDBRAKE_PARAMS };
  rollWatch: RollWatch;

  constructor(game: HandbrakeGame) {
    this.game = game;
    this.rollWatch = new RollWatch(this.params);
  }

  update(dt: number): void {
    const { units, companions } = this.game;
    const quads = units
      .filter((u) => !u.spec.tractor)
      .map((u) => {
        const q = u.quad;
        return { id: u.id, attended: !!(q.input || q.ghost || q.driver || q.creeping || q.towed || q.passenger || (q.pushLeft ?? 0) > 0), braked: q.parkBrake, speed: Math.hypot(q.velocity.x, q.velocity.z), left: q.lastLeft };
      });
    for (const e of this.rollWatch.update(dt, quads)) {
      const at = units.find((u) => u.id === e.id)?.quad.position;
      if (!at) continue;
      const girls = companions.map((c) => ({ id: c.character.id, near: c.root.position.distanceTo(at) < this.params.hearRange && !c.fsm.is('driving') }));
      for (const r of rollReactions(e, girls)) companions.find((c) => c.character.id === r.girl)?.voice.say(r.situation, { force: true });
    }
  }
}

// On the feature list (src/features.ts): the quads rolling away with nobody on them and the brake off.
export const handbrakeFeature = defineFeature({
  name: 'updateHandbrake',
  stage: 'farm features: faults',
  tier: 'tenth',
  why: 'notices',
  needs: ['companions', 'units'],
  setup: (game) => {
    if (!isHandbrakeGame(game)) throw new Error('updateHandbrake needs the units and the girls');
    return new HandbrakeWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.driving, 'Handbrake', host.params, HANDBRAKE_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
