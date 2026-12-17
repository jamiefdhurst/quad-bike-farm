// What talking to the girls (#1890, from game.js) reads of them, the vehicles and the game: the wheels, asking, recalling and sending them.
// One set of shapes for src/npc/askingHer.ts, src/npc/callingBack.ts and src/interaction/girlWheel.ts, each only what those read, so the
// stand-in games in tests/menusLoadParts.test.js need no more.

import type * as THREE from 'three';
import { createRandom } from '../core/random.ts';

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

/** A quad, a car or a big vehicle, as the menus see it. */
export interface MenuQuad {
  position: Vec;
  speed: number;
  forwardSpeed: number;
  engine: MenuEngine;
  rider?: unknown;
  driver?: unknown;
  passenger?: unknown;
  isTipped?: boolean;
  hasBench?: boolean;
  hasPillion?: boolean;
  tractor?: unknown;
  hornHeld?: boolean;
  airborne?: boolean;
  bog: { stuck: boolean };
  seatSlams: { kind: string }[];
  model?: { visible: boolean };
  unit: MenuUnit;
  placeAt(x: number, z: number, yaw: number): void;
}

/** A vehicle the game runs. */
export interface MenuUnit {
  id: string;
  name: string;
  quad: MenuQuad;
  engine: MenuEngine;
  spec: { bodyColor: number, name?: string, owner?: string | null, car?: boolean };
  mud: { state: { body: number, wheels: number } };
  ride?: { gridShare?: number } | null;
}

/** A girl's drive (npc/herDriving.js), as the menus reach into it. */
export interface MenuDrive {
  phase?: string;
  done?: boolean;
  race?: unknown;
  cruiseScale: number;
  canWaveStop?(): boolean;
  waveStop(waits: number): boolean;
  pullUp(): void;
  resume(): void;
  setCruiseScale(scale: number): void;
  coachable(): string[];
}

/** Something she could do that the wheel offers (companion.js getActions). */
export interface MenuAction {
  kind: string;
  label: string;
  short?: string;
  quad?: MenuQuad | null;
  run(): void;
}

/** A girl, as the menus see her. */
export interface MenuGirl {
  character: { id: string };
  name: string;
  fsm: { name: string, data?: { goal?: string } | null, is(...states: string[]): boolean };
  root: { position: Vec, parent: unknown, visible: boolean, getWorldPosition(target: Vec): Vec };
  tmpV: Vec;
  voice: {
    say(key: string, o?: object): unknown;
    onRequest(kind: string): void;
    whichOf(id: string, ids: string[]): void;
    favourite?: unknown;
    chatter: { speakingUntil: number, time: number };
  };
  params: { ownMind: boolean, height: number, needTalkEase: number, needSlightBump: number, askChance: number, askGoesAnyway: number };
  needs: { company: number, noticed(ease: number): void, slighted(bump: number): void };
  nap: { asleep: boolean, wake(how: string): void };
  quad: MenuQuad;
  drive?: MenuDrive | null;
  trailer?: unknown;
  onHayRide?: boolean;
  isSeated: boolean;
  isResting: boolean;
  isDozing: boolean;
  seatKind?: string;
  selfEvents: string[];
  outfit?: { style?: { kind?: string } | null } | null;
  outfitRemarkedOn?: number;
  warmingAt?: unknown;
  seatedByChoice?: boolean;
  availability(o?: object): { free: boolean, why?: string, canRemark?: boolean };
  others(): MenuGirl[];
  getActions(quads: MenuQuad[]): MenuAction[];
  interrupt(): void;
  answerAsked(): void;
  hold(why: string, words: string): void;
  release(why: string): void;
  attend(at: { x: number, y: number, z: number }, o: { weight: number, seconds: number }): void;
  notice(n: { kind: string, key: string, x: number, y: number, z: number, strength: number }): void;
  react(kind: string, o: object): boolean;
  wakeUp(how: string): void;
  leaveRest(then: () => void): boolean;
  leaveTrailer(): void;
  canDrive(q: MenuQuad): boolean;
  mayRide(q: MenuQuad): boolean;
  takenByOther(q: MenuQuad): boolean;
  ownsQuad(q: MenuQuad): boolean;
  jumpPlan(): unknown;
  requestStart(q: MenuQuad, o?: { settleAt: number, then(ran: boolean): void }): void;
  requestMount(q: MenuQuad): void;
  requestDrive(q: MenuQuad, o?: object): unknown;
  requestComeHere(at: Vec): void;
  requestStop(): void;
  requestStandBeside(): void;
  stopDriving(why: string, then: () => void): void;
  recall(point: Vec, facing: number): void;
  settle(): void;
  chose(): void;
  pace?: unknown;
}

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
}

export interface Hud { toast(text: string, seconds?: number): void }
export interface Later { add(seconds: number, fn: () => void): void }

/** The one of `girls` with this id. */
export const girlOf = <G extends { character: { id: string } }>(girls: G[], id: string): G | undefined => girls.find((c) => c.character.id === id);

const streams = new WeakMap<object, Map<number, () => number>>();
/**
 * A stream of the game's seed for one kind of chance (`salt`), made the first time it is asked for and kept with the game: these were
 * Math.random in game.js, which a new file may not use.
 */
export function streamOf(game: { seed: number }, salt: number): () => number {
  let all = streams.get(game);
  if (!all) streams.set(game, (all = new Map()));
  let s = all.get(salt);
  if (!s) all.set(salt, (s = createRandom(game.seed ^ salt)));
  return s;
}
