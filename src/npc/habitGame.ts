// What the girls' habits and the day's talk (#1890, from game.ts) read of the girls: practising the clutch, minding a fix, a seat slamming,
// keeping a sick one alive, the head start, the tarmac, the bell's recall, reading the dash, shouting a fault, the money, the show, the briefing
// and the shed. One shape for them all, each feature adding only what it reads, so the stand-in games in tests/habitFeatures.test.js need no more.

import type { Point } from './rideGame.ts';

export type { Point };

/** A girl, as the habits see her. */
export interface HabitGirl {
  character: { id: string };
  fsm: { is(...states: string[]): boolean };
  root: { position: Point };
  voice: { say(key: string, o?: object): unknown };
  availability(o?: object): { free: boolean, canRemark?: boolean };
  quad: unknown;
  seatKind?: string;
}

/** The one of `girls` with this id. */
export const girlOf = <G extends HabitGirl>(girls: G[], id: string): G | undefined => girls.find((c) => c.character.id === id);

/** What a feature is handed as the vehicle you ride: anything with a quad. */
export const isRiddenUnit = <Q extends object>(r: object | null): r is { id: string, quad: Q } => !!r && 'quad' in r && 'id' in r;
