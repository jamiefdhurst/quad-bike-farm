// What the features of how the girls feel (#1890, from game.ts) read of the girls and the quads: favour, sulking, falling out, the romance,
// the pranks, the dares, the banter, the two stood together and the girls on the back. One set of shapes for them all, each only what those
// features read, so the stand-in games in tests/feelingsFeatures.test.js need no more.

import type { Point } from './rideGame.ts';

export type { Point };

/** A girl, as these features see her. */
export interface FeelGirl {
  character: { id: string };
  fsm: { is(...states: string[]): boolean };
  root: { position: Point };
  voice: { say(key: string, o?: object): unknown };
  availability(o?: object): { free: boolean, canRemark?: boolean };
  quad: unknown;
}

/** The wheel, as these features ask whether it is open. */
export interface Menu { isOpen: boolean }

/** The quad you are on, as the frame hands it: `frame.ridden`. */
export interface Ridden<Q> { quad: Q }
export const isRidden = <Q>(r: object | null): r is Ridden<Q> => !!r && 'quad' in r;

/** The one of `girls` with this id. */
export const girlOf = <G extends FeelGirl>(girls: G[], id: string): G | undefined => girls.find((c) => c.character.id === id);
