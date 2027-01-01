// What the talk's features (#1890, from game.ts) read of the girls, the quads and the game: the favours she asks, the places she goes, the
// conkers, rev-offs and horns, the river's and the gravel pit's remarks, the radios, watching you, the quads' names and keeping, warming her
// hands, and sitting on a quad for you. One set of shapes for them all, each only what those features read, so the stand-in games in
// tests/talkFeatures.test.js need no more.

import type { Point } from './rideGame.ts';
import type { Chances } from '../core/random.ts';
import type { HeldBack } from './riverWatch.ts';

export type { Point };

/** A girl's voice, as the talk reaches it. */
export interface TalkVoice {
  say(key: string, o?: object): unknown;
  sayQuad(kind: string, spec: string, o?: object): unknown;
  favourite?: string | null;
  slipped?: boolean;
  /** why `say` just refused an urgent line, and the seconds left of it (npc/companionVoice.ts) */
  whyQuiet?(situation: string): HeldBack;
  chatter?: { ready(situation: string): void };
}

/** A girl, as the talk sees her. */
export interface TalkGirl {
  chance: Chances;
  character: { id: string };
  fsm: { is(...states: string[]): boolean; transition(state: string): void };
  root: { position: Point };
  voice: TalkVoice;
  availability(o?: object): { free: boolean, canRemark?: boolean };
  quad: TalkQuad;
  params: Record<string, number>;
  seatKind?: string;
  onHayRide?: boolean;
  trailer?: unknown;
  holdingIdle?: boolean;
  readyHolding?: boolean;
  requestMount(q: unknown): void;
  requestStart(q: unknown): void;
  leaveTrailer(): void;
}

/** A quad's engine, as the talk reads it. */
export interface TalkEngine {
  isRunning: boolean;
  temperature: number;
  wear: number;
  rpm: number;
  water: number;
  params: { redlineRpm: number, warmLightThreshold: number, waterStallAt: number };
  events: { type: string, reason?: string }[];
  caughtBy?: string | null;
  setIgnition(on: boolean): void;
  stall(why: string): void;
}

/** A quad, as the talk reads it. */
export interface TalkQuad {
  position: Point;
  yaw: number;
  speed: number;
  throttle: number;
  choke?: number;
  helperThrottle: number;
  engine: TalkEngine;
  fuel: { litres: number, params: { tankCapacity: number } };
}

/** A quad and its id, as `game.girlUnits` and `game.riddenUnit` hold them. */
export interface TalkUnit { id: string; quad: TalkQuad }

export interface Later { add(seconds: number, fn: () => void): void }

/** Whether the frame's `ridden` is a unit: it is typed as any object on the frame. */
export const isUnit = (x: unknown): x is TalkUnit => typeof x === 'object' && x !== null && 'quad' in x && 'id' in x;

/** The one of `girls` with this id. */
export const girlOf = <G extends TalkGirl>(girls: G[], id: string): G | undefined => girls.find((c) => c.character.id === id);
