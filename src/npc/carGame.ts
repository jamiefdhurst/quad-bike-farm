// What the cars' and riding features (#1890, from game.js) read of the girls, the cars and the game: the morning's arrival, going home, the girls'
// cars and yours, the L plates, Amy's driving test, a push start, sitting on the back and the girls teaching each other and you. One set of
// shapes for them all, each only what those features read, so the stand-in games in tests/carFeatures.test.js need no more.

import type { Point } from './rideGame.ts';

export type { Point };

/** An engine, as these features see it. */
export interface CarEngine {
  isRunning: boolean;
  events: { type: string }[];
  caughtBy?: string | null;
  setIgnition(on: boolean): void;
}

/** A quad or a car, as these features see it. */
export interface CarQuad {
  position: Point;
  speed: number;
  engine: CarEngine;
}

/** A vehicle the game runs: its quad, and its id. */
export interface CarUnit<Q = CarQuad> { id?: string; quad: Q }

/** A girl, as these features see her. */
export interface CarGirl {
  character: { id: string };
  name?: string;
  fsm: { is(...states: string[]): boolean; data?: { leaving?: boolean } | null };
  root: { position: Point; visible?: boolean };
  voice: { say(key: string, o?: object): unknown };
  availability(o?: object): { free: boolean, settled?: boolean };
  quad?: unknown;
  onHayRide?: boolean;
  trailer?: unknown;
  traSlot?: { name?: string } | null;
  leaveTrailer(): void;
  release(why: string): void;
}

/** One of the big vehicles' entries (vehicle/bigVehicles.js): a cab or a car, its seats and who is asked to ride in it. */
export interface CarEntry<Q = CarQuad> {
  unit?: CarUnit<Q> | null;
  spec: { owner?: string | null };
  mount?: unknown;
  ride?: { dismiss(id: string): void } | null;
}

/** The big vehicles (game.bigs), as these features ask them. */
export interface Bigs<Q = CarQuad> {
  first(kind: string): CarEntry<Q> | undefined;
  cabs(): CarEntry<Q>[];
  unitOf(kind: string): CarUnit<Q> | null | undefined;
  mountOf(kind: string): unknown;
}

/** The one of `girls` with this id. */
export const girlById = <G extends { character: { id: string } }>(girls: G[], id: string): G | undefined => girls.find((c) => c.character.id === id);
