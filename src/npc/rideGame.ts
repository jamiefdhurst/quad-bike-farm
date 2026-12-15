// What the big vehicles' features (#1890, from game.js) read of the girls, the vehicles and the keys: the girls riding on the bale trailer, the
// tractor's wheel arch, the tipping trailer and the seats of a UTV, a Tor, a Crag or a car, and the lines they say a moment later. One set of
// shapes for them all, each only what those features read, so the stand-in games in tests/bigVehicleFeatures.test.js need no more.

import type * as THREE from 'three';

export interface Point { x: number; y: number; z: number; distanceTo(p: Point): number }

/** A seat she can be in, on a trailer, an arch or a bench. */
export interface Slot { name?: string; side: number; rear?: boolean; girl?: unknown }

/** A girl, as the rides see her. */
export interface RideGirl {
  character: { id: string };
  fsm: { is(...states: string[]): boolean; transition(state: string, data?: object): void; data?: { goal?: string, leaving?: boolean, fromWorld?: boolean } };
  root: { position: Point };
  voice: { say(key: string, o?: object): unknown };
  availability(o?: object): { free: boolean };
  others(): this[];
  quad: unknown;
  onHayRide?: boolean;
  trailer?: unknown;
  traSlot?: Slot | null;
  boardTrailer(trailer: object, slot: object, o?: { chase?: boolean }): boolean;
  leaveTrailer(): void;
  abortBoarding(): void;
  slideOffTrailer(side?: number, out?: THREE.Vector3 | null): boolean;
}

/** A line to say in a moment (game.hayLater, which the hay ride's feature says when its time comes). */
export interface LaterLine { left: number; girl: RideGirl | undefined; key: string }

/** The game's keys and mouse. */
export interface Keys { wasPressed(code: string): boolean; isDown(code: string): boolean }
export const isKeys = (x: object): x is Keys => 'wasPressed' in x && 'isDown' in x;

/** The one of `girls` with this id. */
export const girlOf = <G extends RideGirl>(girls: G[], id: string): G | undefined => girls.find((c) => c.character.id === id);

/** She says it now, as everything on a ride is said. */
export const sayNow = (c: RideGirl | undefined, key: string): void => {
  c?.voice.say(key, { urgent: true });
};

/** She climbs down off it and stops on her way to it. */
export const getOff = (c: RideGirl): void => {
  c.leaveTrailer();
  c.abortBoarding();
};

/** The nearest of the girls to `at` within `range` metres, or undefined. */
export const nearestGirl = (girls: RideGirl[], at: Point, range: number): RideGirl | undefined =>
  girls.filter((c) => c.root.position.distanceTo(at) < range).sort((a, b) => a.root.position.distanceTo(at) - b.root.position.distanceTo(at))[0];
