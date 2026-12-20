// Asking you along (#1890, from game.ts's updateAskAlong): her ask running out, a girl who sulked going alone after all, and an ask dropped when
// someone gave her something else to do while she waited for your answer (askAlong.js). Asking and answering stay on the game (askBeforeGoing,
// answerAsk, startAsked, game.askGo), as the girls' chooser and the wheel start them. Tested on a stand-in game in tests/carFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { AskAlong, ASK_ALONG_PARAM_RANGES } from './askAlong.ts';
import { girlById, type CarGirl } from './carGame.ts';

interface AskGo { alone: () => void }
interface AskAlongGame {
  askAlong: AskAlong;
  companions: CarGirl[];
  /** girl id -> how to carry out what she asked about */
  askGo: Record<string, AskGo | undefined>;
  answerAsk(c: CarGirl | undefined, yes: boolean): void;
  startAsked(c: CarGirl, go: AskGo, run: () => void): void;
}
const isAskAlongGame = (g: object): g is AskAlongGame => ['askAlong', 'companions', 'askGo', 'answerAsk', 'startAsked'].every((n) => n in g);

export function updateAskAlong(game: AskAlongGame, dt: number): void {
  const { askAlong, companions, askGo } = game;
  for (const e of askAlong.update(dt)) {
    const c = girlById(companions, e.girl);
    if (e.type === 'lapsed') game.answerAsk(c, false);
    else if (e.type === 'later') {
      const go = askGo[e.girl];
      delete askGo[e.girl];
      if (go && c?.availability().free) {
        c.voice.say('askLater', { force: true });
        game.startAsked(c, go, go.alone);
      }
    }
  }
  // Someone gave her something else to do while she was waiting for your answer.
  for (const c of companions) {
    const id = c.character.id;
    if (askAlong.pendingFor(id) && !c.fsm.is('idle')) {
      askAlong.cancel(id);
      c.release('askAlong');
      delete askGo[id];
    }
  }
}

// On the feature list (src/features.ts): every frame, after the physics.
export const askAlongFeature = defineFeature({
  name: 'updateAskAlong',
  stage: 'vehicles: passenger',
  tier: 'tenth',
  why: 'talk',
  needs: ['answerAsk', 'askAlong', 'askGo', 'companions', 'startAsked'],
  setup: (game) => {
    if (!isAskAlongGame(game)) throw new Error('updateAskAlong needs the girls, their asks and how to carry them out');
    return game;
  },
  tuning: (game) => [tuningGroup(TUNE.girlsMoving, 'Asking you along', game.askAlong.p, ASK_ALONG_PARAM_RANGES)],
  update: (game, frame) => updateAskAlong(game, frame.dt),
});
