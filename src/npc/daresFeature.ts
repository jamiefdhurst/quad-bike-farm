// Jess's dares (#1890, from game.ts's updateDares): what you are doing on the quad you sit on (how fast, in the air, tipped, near the ramp's
// lip, at the ford) is handed to the dares each frame, and what they say is acted on by the game (dares.js, handleDare), which the wheel and
// the chooser start them through too. Every frame. Tested on a stand-in game in tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { atFord } from '../world/hill.ts';
import type { FordLayout } from '../world/hill.ts';
import type { Point } from './feelingsGame.ts';

interface DareQuad { speed: number; airborne: boolean; isTipped: boolean; position: Point }
interface Ramp { x: number; z: number; yaw: number; length: number }
interface DaresGame {
  dares: { update(dt: number, you: object | null): object[] };
  boardUnit: { model: string, quad: DareQuad } | null | undefined;
  player: { seat: string | null };
  world: { layout: { jumpRamp?: Ramp | null } & FordLayout };
  handleDare(e: object): void;
}
const isDaresGame = (g: object): g is DaresGame => ['dares', 'boardUnit', 'player', 'world', 'handleDare'].every((n) => n in g);

export class DareWatch {
  game: DaresGame;

  constructor(game: DaresGame) {
    this.game = game;
  }

  update(dt: number): void {
    const g = this.game;
    const board = g.boardUnit;
    let you = null;
    if (board && g.player.seat === 'rider') {
      const q = board.quad;
      const ramp = g.world.layout.jumpRamp;
      const lip = ramp ? { x: ramp.x + Math.sin(ramp.yaw) * ramp.length, z: ramp.z + Math.cos(ramp.yaw) * ramp.length } : null;
      you = {
        rider: true,
        moto: board.model === 'tz65',
        speed: Math.abs(q.speed),
        airborne: q.airborne,
        tipped: q.isTipped,
        nearRamp: lip ? Math.hypot(q.position.x - lip.x, q.position.z - lip.z) : Infinity,
        atFord: atFord(q.position, g.world.layout),
        x: q.position.x,
        y: q.position.y,
        z: q.position.z,
      };
    }
    for (const e of g.dares.update(dt, you)) g.handleDare(e);
  }
}

// On the feature list (src/features.ts): every frame.
export const daresFeature = defineFeature({
  name: 'updateDares',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'event',
  needs: ['boardUnit', 'dares', 'handleDare', 'player', 'world'],
  setup: (game) => {
    if (!isDaresGame(game)) throw new Error('updateDares needs the dares, you and the jump');
    return new DareWatch(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
