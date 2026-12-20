// A push start (#1890, from game.ts's updatePushStart): what a girl says as she pushes your vehicle for a bump-start (pushStart.js,
// pushLines.js), and one that catches noted for the bucket list and the discoveries. Tested on a stand-in game in tests/carFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import type { CarGirl, CarQuad } from './carGame.ts';

interface PushGirl extends CarGirl { pushEvents: string[] }
interface PushStartGame {
  riddenUnit: { quad: CarQuad } | null;
  achievements: { note(what: string): void };
  discoveries: { learn(what: string): void };
  companions: PushGirl[];
}
const isPushStartGame = (g: object): g is PushStartGame => ['riddenUnit', 'achievements', 'discoveries', 'companions'].every((n) => n in g);

export function updatePushStart(game: PushStartGame): void {
  const mine = game.riddenUnit?.quad.engine;
  if (mine?.caughtBy === 'roll' && mine.events.some((ev) => ev.type === 'caught')) {
    game.achievements.note('bumpStart');
    game.discoveries.learn('bumpStart');
  }
  for (const c of game.companions) {
    for (const e of c.pushEvents.splice(0)) {
      if (e === 'start') c.voice.say('pushStart', { urgent: true });
      else if (e === 'now') c.voice.say('pushNow', { urgent: true, force: true });
      else if (e === 'caught') c.voice.say('pushCaught', { urgent: true });
      else if (e === 'tired') c.voice.say('pushTired', { urgent: true });
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const pushStartFeature = defineFeature({
  name: 'updatePushStart',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'event',
  needs: ['achievements', 'companions', 'discoveries', 'riddenUnit'],
  setup: (game) => {
    if (!isPushStartGame(game)) throw new Error('updatePushStart needs the girls, your vehicle and the bucket list');
    return game;
  },
  update: (game) => updatePushStart(game),
});
