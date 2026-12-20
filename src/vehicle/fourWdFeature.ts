// A girl taking the wheel of a quad with a 2WD / 4WD switch (#1890, from game.ts): she may remember to put it in 4WD (a chance of her own); if she
// doesn't and it bogs her down in 2WD, she works out why, flips it, and her friend (if near) says so (driveMode.js). Getting off one she put in
// 4WD, she may put it back to 2WD as she'd want to find it. Tested on a stand-in game in tests/faultFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { DEFAULT_DRIVE_PARAMS, DRIVE_PARAM_RANGES, StuckWatch, forgotReaction } from './driveMode.ts';
import { DEFAULT_HANDBRAKE_PARAMS } from './handbrake.ts';

interface Point { x: number; z: number; distanceTo(p: Point): number }
interface SwitchedQuad {
  drive: { mode: string, frontDriven: boolean, toggle(): void, engage4wd(): void } | null;
  drivetrain?: { range?: string };
  driver?: unknown;
  position: Point;
  velocity: Point;
  throttle: number;
}
interface FourWdGirl {
  character: { id: string };
  fsm: { is(...states: string[]): boolean };
  quad: SwitchedQuad;
  params: { puts2wdBack: number, remembers4wd: number };
  root: { position: Point };
  voice: { say(line: string, o?: object): unknown };
}
interface FourWdGame {
  companions: FourWdGirl[];
  world: { mudAt(x: number, z: number): number, bogAt?: (x: number, z: number) => number };
  seed: number;
}
const isFourWdGame = (g: object): g is FourWdGame => 'companions' in g && 'world' in g && 'seed' in g;

export class FourWdHabit {
  game: FourWdGame;
  /** each girl: the switched quad she's driving or null, and her watch for being stuck in 2WD */
  state = new Map<FourWdGirl, { quad: SwitchedQuad | null, watch: StuckWatch }>();
  random: () => number;

  constructor(game: FourWdGame) {
    this.game = game;
    this.random = createRandom(game.seed ^ 0x4d4d); // whether she remembers, from the day's seed (it was Math.random in game.ts)
  }

  update(dt: number): void {
    const { companions, world } = this.game;
    for (const c of companions) {
      let st = this.state.get(c);
      if (!st) this.state.set(c, (st = { quad: null, watch: new StuckWatch(DEFAULT_DRIVE_PARAMS) }));
      const q = c.fsm.is('driving') && c.quad.drive ? c.quad : null;
      if (q !== st.quad) {
        // Getting off a quad she put in 4WD (or left there), she puts it back to 2WD as she'd want to find it; not in low range, which needs 4WD (#918).
        const left = st.quad;
        if (left?.drive && left.drive.mode === '4wd' && left.drivetrain?.range !== 'low' && !left.driver && this.random() < c.params.puts2wdBack) left.drive.toggle();
        st.quad = q;
        st.watch.reset();
        if (q?.drive && this.random() < c.params.remembers4wd) q.drive.engage4wd();
      }
      if (!q?.drive) continue;
      const mud = Math.max(world.mudAt(q.position.x, q.position.z), world.bogAt?.(q.position.x, q.position.z) ?? 0);
      const speed = Math.hypot(q.velocity.x, q.velocity.z);
      if (!st.watch.update(dt, { is2wd: !q.drive.frontDriven, throttle: q.throttle, mud, speed })) continue;
      q.drive.engage4wd();
      const near = companions.filter((o) => o === c || o.root.position.distanceTo(q.position) < DEFAULT_HANDBRAKE_PARAMS.hearRange).map((o) => o.character.id);
      for (const r of forgotReaction(c.character.id, near)) companions.find((o) => o.character.id === r.girl)?.voice.say(r.situation, { force: true });
    }
  }
}

// On the feature list (src/features.ts): the girls and the 2WD / 4WD switch.
export const fourWdFeature = defineFeature({
  name: 'updateFourWd',
  stage: 'farm features: faults',
  tier: 'tenth',
  why: 'notices',
  needs: ['companions', 'seed', 'world'],
  setup: (game) => {
    if (!isFourWdGame(game)) throw new Error('updateFourWd needs the girls, the world and the seed');
    return new FourWdHabit(game);
  },
  tuning: () => [tuningGroup(TUNE.driving, '2WD and 4WD', DEFAULT_DRIVE_PARAMS, DRIVE_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
