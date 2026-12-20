// The shed's arrivals (#1890, from game.ts): ten seconds into a morning when a piece of the shed kit has turned up overnight, a girl nearby
// remarks on it, once (shed.ts, npc/shedLines.ts). Who says it stays on the game (saySomethingAboutShed), as buying a piece says it too. Tested
// on a stand-in game in tests/habitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface ShedGame {
  shed: { arrivals(day: number): unknown[] };
  farm: { day: number };
  saySomethingAboutShed(situation: string, o: { within: number, chance: number }): unknown;
}
const isShedGame = (g: object): g is ShedGame => ['shed', 'farm', 'saySomethingAboutShed'].every((n) => n in g);

export class ShedTalk {
  game: ShedGame;
  /** seconds into the day */
  clock = 0;
  /** whether it has been said, or there was nothing to say */
  said = false;

  constructor(game: ShedGame) {
    this.game = game;
  }

  update(dt: number): void {
    const { shed, farm } = this.game;
    this.clock += dt;
    if (this.said || this.clock < 10) return;
    if (!shed.arrivals(farm.day).length) {
      this.said = true;
      return;
    }
    if (this.game.saySomethingAboutShed('shedArrived', { within: 25, chance: 0.5 })) this.said = true;
  }
}

// On the feature list (src/features.ts): every frame.
export const shedTalkFeature = defineFeature({
  name: 'updateShedTalk',
  stage: 'girls: village',
  tier: 'half',
  why: 'talk',
  needs: ['farm', 'saySomethingAboutShed', 'shed'],
  setup: (game) => {
    if (!isShedGame(game)) throw new Error('updateShedTalk needs the shed and the day');
    return new ShedTalk(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
