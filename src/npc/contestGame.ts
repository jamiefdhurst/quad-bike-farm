// What the contests' features (#1890, from game.ts) read of the girls, the quads and the game: the race, the drag race, follow the leader, the
// hill climb, the cone course, the jump and the doughnuts. One set of shapes for them all, each only what those features read, so the stand-in
// games in tests/contestFeatures.test.js need no more.

import type { Point } from './rideGame.ts';

export type { Point };

/** A quad, as a contest sees it. */
export interface ContestQuad {
  position: Point;
  forwardSpeed: number;
  yaw: number;
  engine: { isRunning: boolean };
  rider?: unknown;
}

/** A girl's drive (npc/herDriving.ts), as the contests reach into it. */
export interface ContestDrive {
  race?: unknown;
  done?: boolean;
  phase?: string;
  follow?: (() => unknown) | null;
  pass?: { phase?: string } | null;
  waypoints?: unknown[];
  index?: number;
  driveFor?: number;
  doughnut?: { spinning?: boolean } | null;
  jump?: { run?: { results: { rating: string }[] } | null } | null;
  startPass?(): boolean;
  endActivity?(): void;
  stop?(why: string): void;
  reroute?(race: object): void;
}

/** A girl, as the contests see her. */
export interface ContestGirl {
  character: { id: string };
  fsm: { is(...states: string[]): boolean };
  root: { position: Point };
  voice: { say(key: string, o?: object): unknown };
  availability(o?: object): { free: boolean, canRemark?: boolean };
  drive?: ContestDrive | null;
  quad: unknown;
}

/** A quad and its id, as `game.girlUnits` holds them. */
export interface ContestUnit<Q = ContestQuad> { id: string; quad: Q }

export interface Hud { toast(text: string, seconds?: number): void }
export interface Later { add(seconds: number, fn: () => void): void }

/** The girls by id. */
export const byIdOf = <G extends ContestGirl>(girls: G[]): Record<string, G | undefined> => Object.fromEntries(girls.map((c) => [c.character.id, c]));

/** Whether she is still doing something about her run: on her way, on the quad or getting on or off it. Four seconds of nothing and she's out. */
export const aboutIt = (c: ContestGirl): boolean =>
  c.fsm.is('walking', 'mounting', 'driving', 'shuffling', 'dismounting', 'resting', 'seated', 'starting', 'cranking') || !!c.drive?.race;

/** Where a timed run sees you: on the quad you ride, or on foot once you have a run going. */
export function youAt(ridden: { quad: ContestQuad } | null, player: { position: Point }, running: boolean): { x: number, z: number, riding: boolean, running: boolean } | null {
  const q = ridden?.quad;
  if (q) return { x: q.position.x, z: q.position.z, riding: true, running: q.engine.isRunning };
  if (running) return { x: player.position.x, z: player.position.z, riding: false, running: false };
  return null;
}

/** The nearest of the girls who could remark, within `range` metres of `at` on the ground, or undefined: whoever has timed you. */
export function nearestRemarking<G extends ContestGirl>(girls: G[], at: { x: number, z: number }, range: number): G | undefined {
  const d = (c: G): number => Math.hypot(c.root.position.x - at.x, c.root.position.z - at.z);
  return girls.filter((c) => c.availability().canRemark && d(c) < range).sort((a, b) => d(a) - d(b))[0];
}
