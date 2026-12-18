// What talking to the girls (#1890, from game.ts) reads of them, the vehicles and the game: the wheels, asking, recalling and sending them.
// One set of shapes for src/npc/askingHer.ts, src/npc/callingBack.ts and src/interaction/girlWheel.ts, each only what those read, so the
// stand-in games in tests/menusLoadParts.test.js need no more.

import type * as THREE from 'three';
import { createRandom } from '../core/random.ts';
import type { GirlQuad } from './girlState.ts';
import type { Companion } from './companion.ts';
import type { QuadUnit } from '../vehicle/quadUnit.ts';

export type Vec = THREE.Vector3;

/** An engine, as the menus see it. */
export interface MenuEngine {
  isRunning: boolean;
  rpm: number;
  throttle: number;
  params: { idleRpmWarm: number, maxRpm: number };
  events: { type: string }[];
  setIgnition(on: boolean): void;
}

/** A quad, a car or a big vehicle, as the menus see it: the real one the game hands them (#1891), as the menus pass it on to her. */
export type MenuQuad = GirlQuad;

/** A vehicle the farm keeps, as the menus see it: the real one the game hands them (#1891). */
export type MenuUnit = QuadUnit;

/** Something she could do that the wheel offers (companion.js getActions). */
export interface MenuAction {
  kind: string;
  label: string;
  short?: string;
  quad?: MenuQuad | null;
  run(): void;
}

/** A girl, as the menus see her: the real one the game hands them (#1891), as the menus pass her on to the tool board, the seats and the asks. */
export type MenuGirl = Companion;

/** You, as the menus see you. */
export interface MenuPlayer {
  position: Vec;
  yaw: number;
  pitch: number;
  isRiding: boolean;
  seat?: string | null;
  lookEnabled: boolean;
  moveEnabled: boolean;
  params: { mountSpeed: number, interactRange: number };
  getViewRay(ray: THREE.Ray): unknown; // what you're looking at, as the wheel hands you on to the interaction (interaction/interaction.ts)
}

export interface Hud { toast(text: string, seconds?: number): void }
export interface Later { add(seconds: number, fn: () => void): void }

/** The one of `girls` with this id. */
export const girlOf = <G extends { character: { id: string } }>(girls: G[], id: string): G | undefined => girls.find((c) => c.character.id === id);

const streams = new WeakMap<object, Map<number, () => number>>();
/**
 * A stream of the game's seed for one kind of chance (`salt`), made the first time it is asked for and kept with the game: these were
 * Math.random in game.ts, which a new file may not use.
 */
export function streamOf(game: { seed: number }, salt: number): () => number {
  let all = streams.get(game);
  if (!all) streams.set(game, (all = new Map()));
  let s = all.get(salt);
  if (!s) all.set(salt, (s = createRandom(game.seed ^ salt)));
  return s;
}
