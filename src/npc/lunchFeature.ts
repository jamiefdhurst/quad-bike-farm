// Lunch from the car and a biscuit from the tin, each frame (#1890, from game.ts; npc/lunch.ts): the tin's lid, a girl sat down with her bag
// starting to eat, and the module's own events by the hour, the day, how far you are and how hungry each is. Starting lunch and acting on it stay
// on the game (game.lunch, lunchWhere, eatLunch, handleLunchEvent), as the girls' chooser and the panel start it too. Tested on a stand-in game
// in tests/foodFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { LUNCH_PARAM_RANGES } from './lunch.ts';
import { hasAll, type FoodGirl, type Point } from './foodGame.ts';

interface LunchGirl extends FoodGirl { needs: { hunger: number } }
interface LunchGame {
  biscuitTin: { update(dt: number): void };
  companions: LunchGirl[];
  lunchWhere: Record<string, { spot?: unknown } | undefined>;
  lunch: { p: object, phase(id: string): string | null | undefined, update(dt: number, ctx: object): object[] };
  camera: { position: Point };
  daylight: { hour: number } | null | undefined;
  farm: { day: number };
  eatLunch(id: string): void;
  handleLunchEvent(e: object): void;
}
const isLunchGame = (g: object): g is LunchGame =>
  hasAll(g, ['biscuitTin', 'companions', 'lunchWhere', 'lunch', 'camera', 'daylight', 'farm', 'eatLunch', 'handleLunchEvent']);

// On the feature list (src/features.ts): every frame.
export const lunchFeature = defineFeature({
  name: 'updateLunch',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'moves',
  needs: ['biscuitTin', 'camera', 'companions', 'daylight', 'eatLunch', 'farm', 'handleLunchEvent', 'lunch', 'lunchWhere'],
  setup: (game) => {
    if (!isLunchGame(game)) throw new Error('updateLunch needs lunch, the tin of biscuits and the girls');
    return game;
  },
  tuning: (game) => [tuningGroup(TUNE.girlsMoving, 'Lunch and biscuits', game.lunch.p, LUNCH_PARAM_RANGES)],
  update: (game, frame) => {
    game.biscuitTin.update(frame.dt);
    // Sat on her seat with her bag beside her: now she eats.
    for (const c of game.companions) {
      const id = c.character.id;
      const w = game.lunchWhere[id];
      if (w?.spot && game.lunch.phase(id) === 'go' && c.isResting && c.restPhase === 'sat' && c.restSpot === w.spot) game.eatLunch(id);
    }
    const youDistance: Record<string, number> = {};
    const hungers: Record<string, number> = {};
    const cam = game.camera.position;
    for (const c of game.companions) {
      youDistance[c.character.id] = Math.hypot(cam.x - c.root.position.x, cam.z - c.root.position.z);
      hungers[c.character.id] = c.needs.hunger;
    }
    for (const e of game.lunch.update(frame.dt, { hour: game.daylight?.hour ?? 12, day: game.farm.day, youDistance, girls: hungers })) game.handleLunchEvent(e);
  },
});
