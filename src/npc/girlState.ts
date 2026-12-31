// What one of the girls' states is started with and keeps as it goes (the `data` of her state machine, stateMachine.ts), and the shape of
// her states: shared by companion.ts and the files whose states and methods are mixed into her, none of which can import her.

import type * as THREE from 'three';
import type { Quad } from '../vehicle/quad.ts';
import type { State } from './stateMachine.ts';
import type { FrontGirl, PillionRider } from './pillionPose.ts';

/** A point on the ground. */
interface Flat { x: number, z: number }

/** The farm's unit a vehicle belongs to (src/farm), as the girls read it off the vehicle: its id, and what kind of thing it is. */
export interface GirlUnit {
  id: string;
  spec: { miniMoto?: boolean, mower?: boolean, owner?: string, strength?: string, strengthAmount?: number };
  /** the mover has taken it away (#1348) */
  collecting?: unknown;
}

/**
 * A vehicle as the girls ride and drive it: the one class for them all (vehicle/quad.ts), the farm's unit it belongs to if any, and what
 * they keep on it: the girl at its driver's door (utvMount.ts driverBusy) and its grips, found once; and you on its front seat, as she reads you
 * from behind (pillionPose.ts); the girl sat driving it, for her friend behind to hold; and, on the UTV and the cabs, what she sits in (utvMount.ts), whose driver's door she waits for.
 */
export type GirlQuad = Quad & {
  unit: GirlUnit | null, driverGirl?: unknown, grips?: Record<string, THREE.Object3D | undefined>, rider?: PillionRider | null,
  mount?: RideMount | null, frontGirl?: FrontGirl | null,
};

/** A seat on something she rides on the back of: the bale trailer, the tipping trailer, the tractor's mudguards, the UTV's seats. */
export interface RideSlot { side: number, anchor?: THREE.Object3D, girl: unknown, move?: string, lift?: number, name?: string, door?: string, rear?: boolean }

/** A seat as a door is opened for it: its name, and the door it is behind (doorSwing.ts DRIVER is the driver's). */
export type DoorSlot = Pick<RideSlot, 'name' | 'door'>;

/** Where she stands to get on or off, and the way she faces there. */
export interface StandAt { position: THREE.Vector3, facing: number }

/** What she rides on the back of, or in, as her climbing on, sitting and climbing down read it (the trailers, the UTV and the cabs). */
export interface RideMount {
  model: THREE.Object3D;
  motion?: { jolt: number, omega?: number, speed?: number };
  standPoint(side: number, slot: RideSlot): StandAt;
  doorReady?(slot: DoorSlot | null | undefined): boolean;
}

/** Where a walk is taking her: the point, which way she'll face once there, and the side of a vehicle it is on. */
export interface WalkTarget { position: THREE.Vector3, facing: number | undefined, side?: number }

/** A place she can sit or lean (sitSpots.ts), with the way up to a raised seat if it has one (the hut's steps and door). */
export interface GirlRestSpot {
  id?: string;
  kind?: string;
  x: number;
  y?: number;
  z: number;
  yaw?: number;
  seat?: number;
  surface?: string;
  via?: { x: number, z: number, rise: number }[];
  climbSeconds?: number;
  /** where she stands to climb up, if not behind the seat (the foot of the hut's steps) */
  stand?: Flat;
  /** a point outside the way in to a spot inside a building, walked to first */
  door?: Flat;
}

/** What a state was started with, and what it keeps on it as it goes: each state reads the fields it gave itself. */
export interface GirlData {
  /** walking: what for ('mount', 'drive', 'stand', 'prank', 'rest' and the rest), and where to, worked out afresh each frame */
  goal?: string;
  target?: () => WalkTarget;
  /** which way to face (idle, starting, pranking, cranking) */
  facing?: number;
  /** the side of a vehicle (+1 its left), or which way she is thrown */
  side?: number;
  /** getting on: 'rider' for the front seat */
  seat?: string;
  /** walking to warm her hands: the quad */
  quad?: Quad;
  /** a prank: what she does there, how long she stays and where she walks to after */
  act?: () => void;
  stay?: number;
  out?: Flat | null;
  /** carrying: what she does when she gets there */
  arrive?: () => void;
  /** resting: the spot, whether she dozes off, and what she does once she's up again */
  spot?: GirlRestSpot;
  doze?: boolean;
  woken?: boolean;
  then?: (() => void) | null;
  /** tagging along: her friend, and whether her friend is still walking */
  friend?: { name: string };
  going?: () => boolean;
  /** walking to you: she stops and calls past the walking limit (farWalk.ts) */
  callAfter?: boolean;
  /** off at once, without a look first */
  hurry?: boolean;
  /** shuffling between seats: to the front ('rider') or the back ('pillion') */
  to?: string;
  /** thrown: falling, lying and getting up */
  phase?: string;
  lieFor?: number;
  riseAt?: number;
  /** getting on: whether it is the front seat, and whether she got all the way on */
  front?: boolean;
  done?: boolean;
  /** down by a wheel on her walk-round before she drives (companionLowLook.ts) */
  lowWait?: number;
  walkedRound?: boolean;
  /** waiting for a door to swing open (doorSwing.ts) */
  doorWait?: number;
  /** on the trailer or in a cab: leaving it, lying back, how far back she leans, and whether she got on from the ground */
  leaving?: boolean;
  lie?: boolean;
  leanK?: number;
  fromWorld?: boolean;
}

/** What a state says she looks at: a focus, 'own' (another poser has her head), 'free' (whatever catches her eye) or nothing. */
export type GirlLook = { x: number, y: number, z: number, weight?: number, intent?: boolean } | 'own' | 'free' | null;

/** One of her states: its hooks, and what she looks at in it, fixed or worked out from its data. */
export interface GirlState<G> extends State<G, GirlData> {
  look?: GirlLook | ((this: G, data: GirlData) => GirlLook);
}

/** The data a state starts with when it is given none: a fresh object each time. */
export const blankData = (): GirlData => ({});
