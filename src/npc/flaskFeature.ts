// Tea from the flask at the top of the hill, each frame (#1890, from game.ts; npc/flask.ts): whether she is free and sat on the rock, how far you
// are, and whether she is sweet on you. Asking, offering and acting on the flask stay on the game (game.flask, flaskSpot, flaskWeather,
// handleFlaskEvent), as the rock's prompt and the girls' chooser start it too. Tested on a stand-in game in tests/foodFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { FLASK_PARAM_RANGES } from './flask.ts';
import { girlById, hasAll, type FoodGirl, type Point } from './foodGame.ts';

interface FlaskGame {
  flask: { active: boolean, girl: string | null, p: object, update(dt: number, ctx: object): object[] };
  flaskSpot: { x: number, z: number } | null | undefined;
  companions: FoodGirl[];
  player: { position: Point };
  favour: { mood(id: string): string };
  flaskWeather(): object;
  handleFlaskEvent(e: object): void;
}
const isFlaskGame = (g: object): g is FlaskGame => hasAll(g, ['flask', 'flaskSpot', 'companions', 'player', 'favour', 'flaskWeather', 'handleFlaskEvent']);

// On the feature list (src/features.ts): while the girls act on their own, or while a flask is on.
export const flaskFeature = defineFeature({
  name: 'updateFlask',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'notices',
  when: (game, frame) => frame.auto || (isFlaskGame(game) && game.flask.active),
  needs: ['companions', 'favour', 'flask', 'flaskSpot', 'flaskWeather', 'handleFlaskEvent', 'player'],
  setup: (game) => {
    if (!isFlaskGame(game)) throw new Error('updateFlask needs the flask, the girls and you');
    return game;
  },
  tuning: (game) => [tuningGroup(TUNE.girlsMoving, 'Flask at the top of the hill', game.flask.p, FLASK_PARAM_RANGES)],
  update: (game, frame) => {
    const v = game.flaskSpot;
    const id = game.flask.girl;
    const c = girlById(game.companions, id);
    const you = game.player.position;
    const ctx = {
      girl: c ? { free: c.availability({ asked: true, mine: 'flask' }).free, seated: c.isResting && c.restPhase === 'sat' && c.restSpot === v, x: c.root.position.x, z: c.root.position.z } : null,
      youDistance: v ? Math.hypot(you.x - v.x, you.z - v.z) : Infinity,
      favoured: !!id && game.favour.mood(id) === 'favoured',
      weather: game.flaskWeather(),
    };
    for (const e of game.flask.update(frame.dt, ctx)) game.handleFlaskEvent(e);
  },
});
