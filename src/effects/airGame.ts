// What the weather's features (#1890, from game.ts) read of the girls and the vehicles: the weather on you and the girls, the air in the yard,
// the barn and the hollow, the glass and the lens, and the places' sounds. One set of shapes for them all, each only what those features read,
// so the stand-in games in tests/weatherFeatures.test.js need no more. Here, the lowest folder of those features, so each can import it.

import type * as THREE from 'three';

export interface Point { x: number; y: number; z: number; distanceTo(p: Point): number }

/** A girl, as the weather's features see her. */
export interface AirGirl {
  character: { id: string };
  fsm: { is(...states: string[]): boolean };
  root: { position: Point };
  voice: { say(key: string, o?: object): unknown };
  availability(): { free: boolean, canRemark: boolean };
  quad?: unknown;
  isSeated?: boolean;
}

/** A girl who coughs in smoke: she turns away from it if she can, else waves it off. */
export interface CoughingGirl extends AirGirl {
  react(name: string, o?: object): boolean;
  waveOff(seconds: number): void;
}

/** An engine, as the air round it sees it. */
export interface AirEngine {
  isRunning: boolean;
  throttle: number;
  temperature: number;
  params: { strokes: number, runsOnDiesel?: boolean };
}

/** A vehicle, as the weather's features see it. */
export interface AirQuad {
  position: Point;
  yaw: number;
  speed: number;
  forwardSpeed: number;
  dust: number;
  dustIn: number;
  engine: AirEngine;
  physics: { wheelInfo: { puddle?: number }[], wheelMud: number[] };
}

/** A unit on the farm: its vehicle and what is drawn about it. */
export interface AirUnit {
  id: string;
  quad: AirQuad;
  model?: unknown;
}

/** The smoke's wind on the girls' first quad, which the layers of air drift with. */
export interface SmokeWind { smoke: { params: { windX: number, windZ: number } } }

/** The scene, as a layer of air is added to it. */
export type Scene = THREE.Object3D;

/** The drawn ground's height, for a layer of air to sit on. */
export type Ground = (x: number, z: number) => number;
