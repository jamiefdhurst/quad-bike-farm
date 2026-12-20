// The girls at the jump (#1890, from game.ts): each landing said by the girl who made it and rated by the other a moment later, and turns at the
// ramp taken (jumps.js). Tested on a stand-in game in tests/contestFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { byIdOf, type ContestGirl } from './contestGame.ts';

interface JumpGirl extends ContestGirl {
  /** how many of her run's landings have been said */
  jumpSeen?: number;
}
interface JumpGame {
  world: { layout: { jumpRamp?: { x: number, z: number } | null } };
  companions: JumpGirl[];
  jumpWatch: {
    landed(girl: string, rating: string): void;
    update(dt: number, ctx: object): { type: string, girl: string, rating?: string }[];
  };
  sendToRamp(c: JumpGirl, line: string): boolean;
}
const isJumpGame = (g: object): g is JumpGame => ['world', 'companions', 'jumpWatch', 'sendToRamp'].every((n) => n in g);

export class JumpTurns {
  game: JumpGame;

  constructor(game: JumpGame) {
    this.game = game;
  }

  update(dt: number): void {
    const { world, companions, jumpWatch } = this.game;
    const ramp = world.layout.jumpRamp;
    if (!ramp) return;
    const byId = byIdOf(companions);
    const jumper = companions.find((c) => c.fsm.is('driving') && c.drive?.jump);
    // New landings: the jumper has her own thing to say, the other girl rates it a moment later.
    for (const c of companions) {
      const run = c.fsm.is('driving') ? c.drive?.jump?.run : null;
      if (!run) {
        c.jumpSeen = 0;
        continue;
      }
      for (; (c.jumpSeen ?? 0) < run.results.length; c.jumpSeen = (c.jumpSeen ?? 0) + 1) {
        const r = run.results[c.jumpSeen ?? 0];
        jumpWatch.landed(c.character.id, r.rating);
        c.voice.say(`jumpLand_${r.rating}`, { urgent: true, force: r.rating === 'bail' });
      }
    }
    const girls = companions.map((c) => ({
      id: c.character.id,
      free: c.availability().free,
      distance: Math.hypot(c.root.position.x - ramp.x, c.root.position.z - ramp.z),
    }));
    for (const e of jumpWatch.update(dt, { jumper: jumper?.character.id ?? null, girls })) {
      const c = byId[e.girl];
      if (!c) continue;
      if (e.type === 'rate') c.voice.say(`jumpRate_${e.rating}`, { urgent: true });
      else if (e.type === 'turn') this.game.sendToRamp(c, 'jumpTurn');
    }
  }
}

// On the feature list (src/features.ts): every frame, while the farm has a jump.
export const jumpsFeature = defineFeature({
  name: 'updateJumps',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'talk',
  needs: ['companions', 'jumpWatch', 'sendToRamp', 'world'],
  setup: (game) => {
    if (!isJumpGame(game)) throw new Error('updateJumps needs the girls, the jump watch and the ramp');
    return new JumpTurns(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
