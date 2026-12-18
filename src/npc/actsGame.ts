// What the girls' acts (#1890, from game.ts) read of the girls and the quads: falling out and making up, the two as a pair, the romance,
// Jess's dares, warming hands, a head start, sitting on it while it warms and practising. Each act is a function of the game, which keeps a
// one-line method for it, as the chooser, the wheel, the panel and the console call them there. One set of shapes for them all, each only
// what those acts read, so the stand-in games in tests/girlsActs.test.js need no more.

import type * as THREE from 'three';
import type { CompanionParams } from './companionParams.ts';
import type { GirlDrive } from './companionDriving.ts';
import type { Companion } from './companion.ts';
import type { GirlQuad } from './girlState.ts';

/** A quad (or any vehicle she gets on), as the acts read it: the real one the game hands them (#1891), as each act reads several girls' and the
 * vehicles' fields and passes it on to her. */
export type ActQuad = GirlQuad;

/** A vehicle the farm keeps: its id, its model's spec and its quad. */
export interface ActUnit { id: string, quad: ActQuad }

/** What she is asked to do when she gets there, or when it starts. */
export interface StartWay { settleAt?: number, then?: (ran: boolean) => unknown }

/** A girl, as the acts see her and ask her to do things. */
export interface ActGirl {
  character: { id: string };
  name: string;
  fsm: { is(...states: string[]): boolean, data?: { goal?: string, friend?: { name: string } } | null };
  root: THREE.Object3D;
  voice: { say(key: string, o?: object): unknown, favourite?: string | null };
  params: CompanionParams;
  intent: { current?: { key: string } | null };
  heading: number;
  quad: ActQuad;
  seatKind?: string;
  pairFacing?: number | null;
  warmingAt?: { unit: { id: string } } | null;
  claimedSpec?: string | null;
  seatedByChoice?: boolean;
  drive?: GirlDrive | null;
  availability(o?: object): { free: boolean, canRemark?: boolean, why?: string };
  others(): ActGirl[];
  standWith(friend: ActGirl, p: Parameters<Companion['standWith']>[1]): void;
  tagAlong(friend: ActGirl, side: number, p: Parameters<Companion['tagAlong']>[2]): void;
  hold(why: string, words: string): void;
  release(why: string): void;
  startCarry(kind: string, thing: THREE.Object3D, weight: number, o: object): boolean;
  endCarry(): void;
  putDownCarry(at: THREE.Vector3, y: number, done: () => void): void;
  sneakTo(at: { x: number, z: number }, arrived: () => void, stay?: number): boolean;
  canDrive(q: GirlQuad): boolean;
  takenByOther(q: GirlQuad, role?: string): boolean;
  mayRide(q: GirlQuad): boolean;
  canRidePillion(q: GirlQuad): boolean;
  requestDrive(q: GirlQuad): void;
  requestMount(q: GirlQuad): void;
  requestStart(q: GirlQuad, o?: StartWay): void;
  startFromSeat(q: GirlQuad, o: StartWay): void;
  requestStandBeside(): void;
  interrupt(): void;
  leaveTrailer(): void;
  goWarm(q: GirlQuad): boolean;
  stopWarming(): void;
}

/** A wheel's slice: its words and what it does. */
export interface WheelOption { label: string, run: () => void }

/** The game's clock for a moment later (core/later.ts). */
export interface Later { add(seconds: number, fn: () => void): void }

/** A text field of an entry in a table keyed by name (COACHING's skill, DRILLS' and DARE_KINDS' label), checked rather than assumed. */
export function fieldOf(table: object, key: string, field: string): string | undefined {
  const entry: unknown = Reflect.get(table, key);
  if (typeof entry !== 'object' || entry === null) return undefined;
  const value: unknown = Reflect.get(entry, field);
  return typeof value === 'string' ? value : undefined;
}

/** The girl of `girls` with this id. */
export const girlOf = <G extends ActGirl>(girls: G[], id: string): G | undefined => girls.find((c) => c.character.id === id);
