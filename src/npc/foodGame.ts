// What the features of food, drink, the fire and what the girls wear (#1890, from game.ts) read of the girls and the quads: tea on the rack, the
// flask, lunch, the bonfire, the bench, the phone, helmets and the red diesel. One set of shapes for them all, each only what those features
// read, so the stand-in games in tests/foodFeatures.test.js need no more.

import type { Point } from './rideGame.ts';

export type { Point };

/** A girl, as these features see her. */
export interface FoodGirl {
  character: { id: string };
  root: { position: Point };
  fsm: { is(...states: string[]): boolean };
  voice: { say(key: string, o?: object): unknown };
  availability(o?: object): { free: boolean, canRemark?: boolean };
  isResting?: boolean;
  restPhase?: string | null;
  restSpot?: unknown;
}

/** Something to act on, from a module's update or a girl's chosen offer: the game's handler for it stays on the game, as the chooser calls it too. */
export type Handler = (e: object) => void;

/** Whether `g` has each of `names`: the check a feature's guard makes of the game. */
export const hasAll = (g: object, names: readonly string[]): boolean => names.every((n) => n in g);

/** The one of `girls` with this id. */
export const girlById = <G extends FoodGirl>(girls: G[], id: string | null | undefined): G | undefined =>
  id ? girls.find((c) => c.character.id === id) : undefined;
