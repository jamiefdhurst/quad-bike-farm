// Rev-offs (#1890, from game.ts's updateRevOff): blip the throttle near a girl sat on a running quad and she may blip back, louder each round,
// until Amy complains or Jess stalls it (revOff.js). The rev-off itself stays on the game (game.revOff, revOffQuad), as the rock prank and Jess
// drowning Amy out read it too. Tested on a stand-in game in tests/talkFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { girlOf, isUnit, type TalkGirl, type TalkQuad, type TalkUnit } from './talkGame.ts';

interface RevOffGame {
  companions: TalkGirl[];
  menu: { isOpen: boolean };
  player: { position: { x: number, z: number } };
  revOff: {
    update(dt: number, ctx: object): { type: string, girl: string, round?: number, by?: string }[];
    throttleFor(id: string): number;
    stalls(engine: object): boolean;
  };
  /** the quad a girl is blipping to rock her friend's, set once she first could */
  rockPrank?: { quad: TalkQuad | null };
  revOffQuad(c: TalkGirl): TalkQuad | null;
}
const isRevOffGame = (g: object): g is RevOffGame => ['companions', 'menu', 'player', 'revOff', 'revOffQuad'].every((n) => n in g);

export function updateRevOff(game: RevOffGame, dt: number, ridden: TalkUnit | null): void {
  const q = ridden?.quad;
  const girls = game.companions.map((c) => ({ id: c.character.id, canBlip: !!game.revOffQuad(c) && !c.holdingIdle, x: c.root.position.x, z: c.root.position.z }));
  const you = { riding: !!q && !game.menu.isOpen, running: !!q?.engine.isRunning, speed: Math.abs(q?.speed ?? 0), throttle: q?.throttle ?? 0, x: game.player.position.x, z: game.player.position.z };
  const events = game.revOff.update(dt, { you, girls });
  for (const c of game.companions) {
    const quad = game.revOffQuad(c);
    if (quad && quad !== game.rockPrank?.quad && !c.holdingIdle) quad.helperThrottle = game.revOff.throttleFor(c.character.id);
  }
  for (const e of events) {
    const girl = girlOf(game.companions, e.girl);
    if (!girl) continue;
    if (e.type === 'done') {
      if (girl.quad.helperThrottle > 0 && !girl.holdingIdle) girl.quad.helperThrottle = 0;
    } else if (e.type === 'answer') {
      girl.voice.say((e.round ?? 0) > 1 ? 'revAnswerMore' : 'revAnswer', { force: true });
    } else if (e.type === 'complain') {
      if (e.by === 'amy') girlOf(game.companions, 'amy')?.voice.say('revComplain', { force: true });
      else if (game.revOff.stalls(girl.quad.engine)) {
        girl.quad.engine.stall('revOff');
        girl.voice.say('revStall', { force: true });
      }
    }
  }
}

// On the feature list (src/features.ts): while the girls act on their own.
export const revOffFeature = defineFeature({
  name: 'updateRevOff',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'sound',
  when: (_game, frame) => frame.auto,
  needs: ['companions', 'menu', 'player', 'revOff', 'revOffQuad', 'rockPrank'],
  setup: (game) => {
    if (!isRevOffGame(game)) throw new Error('updateRevOff needs the girls, you and the rev-off');
    return game;
  },
  update: (game, frame) => updateRevOff(game, frame.dt, isUnit(frame.ridden) ? frame.ridden : null),
});
