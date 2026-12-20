// The sticky starter as the girls meet it (#1890, from game.ts): a girl starting a vehicle whose starter is stuck says what is wrong, and Jess,
// once she has learnt it, taps it free after a moment (stickyStarter.js). Tapping it is also the toolbox's and the bench's job, by `tap`, and a
// girl watching you do it learns it. Which vehicle has it, and what Jess knows, are dealt and kept by the load (game.stickyParams, game.trick).
// Tested on a stand-in game in tests/faultFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { StuckHelp, DEFAULT_STICKY_PARAMS } from './stickyStarter.ts';

interface Point { x: number; y: number; z: number; distanceTo(p: Point): number }
interface StickyQuad {
  sticky: { stuck: boolean, tap(): boolean } | null;
  stuckHelp?: StuckHelp;
  position: Point;
  luck(name: string): () => number; // its own streams of the day's chances (Quad)
}
interface StickyUnit { quad: StickyQuad }
interface StickyGirl {
  character: { id: string };
  fsm: { is(...states: string[]): boolean };
  attempt?: { done: boolean, quad: unknown } | null;
  drive?: { attempt?: { done: boolean, quad: unknown } | null };
  root: { position: Point };
  availability(): { canRemark: boolean };
  voice: { say(line: string, o?: object): unknown };
  startEvents: string[];
}
interface StickyGame {
  units: StickyUnit[];
  companions: StickyGirl[];
  stickyParams: typeof DEFAULT_STICKY_PARAMS;
  trick: { watch(id: string, distance: number, looking: boolean): boolean, knows(id: string): boolean };
  audioHub: { useCue(cue: string): void };
}
const isStickyGame = (g: object): g is StickyGame => ['units', 'companions', 'stickyParams', 'trick', 'audioHub'].every((n) => n in g);

export class StickyStarterWatch {
  game: StickyGame;

  constructor(game: StickyGame) {
    this.game = game;
  }

  /**
   * Taps a vehicle's sticky starter with the spanner, `by` you (from the toolbox or the bench) or a girl who has learnt how. Returns whether it
   * was stuck. A girl watching you do it, near enough, learns it (twice, and Jess has it).
   */
  tap(unit: StickyUnit, by = 'you'): boolean {
    const q = unit.quad;
    this.game.audioHub.useCue('tap');
    const was = !!q.sticky?.tap();
    if (by !== 'you') return was;
    for (const c of this.game.companions) {
      if (!this.game.trick.watch(c.character.id, c.root.position.distanceTo(q.position), c.availability().canRemark || c.fsm.is('idle', 'walking'))) continue;
      c.voice.say('learnedTap', { urgent: true, force: true });
    }
    return was;
  }

  update(dt: number): void {
    const { units, companions, stickyParams, trick } = this.game;
    for (const u of units) {
      const q = u.quad;
      if (!q.sticky) continue;
      const c = companions.find((o) => {
        const a = o.attempt ?? o.drive?.attempt;
        return a && !a.done && a.quad === q && (o.fsm.is('starting') || o.fsm.is('driving'));
      });
      q.stuckHelp ??= new StuckHelp(stickyParams, q.luck('stuckHelp')); // whether she thinks to tap it, this time
      const act = q.stuckHelp.step(dt, q.sticky.stuck, c ? trick.knows(c.character.id) : null);
      if (!c) continue;
      if (act === 'tap') {
        this.tap(u, c.character.id);
        c.startEvents.push('tapStarter');
      } else if (act === 'stuck') c.startEvents.push('stuckStarter');
    }
  }
}

// On the feature list (src/features.ts): the girls and a stuck starter. Kept as game.stickyStarter for the toolbox and the bench to tap with.
export const stickyStarterFeature = defineFeature({
  name: 'updateStickyStarter',
  stage: 'farm features: faults',
  tier: 'tenth',
  why: 'timer',
  needs: ['audioHub', 'companions', 'stickyParams', 'trick', 'units'],
  field: 'stickyStarter',
  setup: (game) => {
    if (!isStickyGame(game)) throw new Error('updateStickyStarter needs the units, the girls and the sticky starter\'s deal');
    return new StickyStarterWatch(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
