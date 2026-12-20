// A feature is a part of the game that runs each frame, written as one module the game loops over rather than lines in Game.load and Game.frame
// (#1885). It says its name, where in the frame it runs, when it runs, what it reads from the game, its tuning, how it is set up and how it
// updates. src/features.ts lists them in the order the frame runs them; Game.load sets each up in turn and Game.frame runs them through the frame
// guard. Each says how often it needs to run (its tier, core/featureSchedule.ts, #1892): every frame, or a slower tier run inside a slice of the
// frame and handed the time since it last ran. Pure: no Three.js or DOM, tested in tests/featureList.test.js.

import type { TuningParams, TuningRange } from './tuning.ts';
import type { FeatureGuard } from './featureGuard.ts';
import { FeatureSchedule, TIERS } from './featureSchedule.ts';
import type { Tier } from './featureSchedule.ts';

/** One object, filled in again each frame and handed to every feature, so nothing is made for each feature each frame. */
export interface FrameState {
  /** the frame's step, seconds; for a feature of a slower tier, the time since it last ran */
  dt: number;
  /** the unit you are on, or null */
  ridden: object | null;
  /** the keys and mouse */
  input: object;
  /** whether the girls act on their own */
  auto: boolean;
  /** whether the wear bake ran this frame (behind the card, what is built ahead waits for it) */
  baked: boolean;
}

/** One group in the Tune tab, as registerTuning takes it (core/tuning.ts). */
export interface TuningGroup {
  /** one of TUNE */
  category: string;
  name: string;
  params: TuningParams;
  ranges: Record<string, TuningRange>;
  options?: { onChange?: () => void };
}

/** The game, as a feature is handed it: what it reads is named in `needs` and held by its tests (tests/featureList.test.js). */
export type FeatureGame = object;

/** A feature, its host the type of what its setup makes. Its functions are written as methods so a feature of any host fits on one list. */
export interface Feature<H = unknown> {
  /** what the frame guard times it under and names an error by */
  readonly name: string;
  /** how often it runs (core/featureSchedule.ts): `every` frame, about ten times a second (`tenth`) or about twice (`half`) */
  readonly tier: Tier;
  /** why it needs that tier, in a word: what it does that can't wait (`key`, `moves`) or can (`talk`, `mood`) */
  readonly why: string;
  /** the point in Game.frame where it runs, `'<breakdown stage>: <point>'`: a stage of the frame breakdown, then which point of it while there
   * are still lines in frame() between its features (src/features.ts, FRAME_POINTS) */
  readonly stage: string;
  /** the condition its line in frame() had, or null to run every frame */
  readonly when: ((game: FeatureGame, frame: FrameState) => boolean) | null;
  /** the names it reads from the game, held by the stand-in game in its tests (tests/helpers/standInGame.js) */
  readonly needs: readonly string[];
  /** the game's field its setup's result is kept in, for the rest of the game to reach, or null */
  readonly field: string | null;
  /** its groups for the Tune tab, from what setup made */
  tuning(host: H): TuningGroup[];
  /** builds it while the game loads; what it returns is handed to update */
  setup(game: FeatureGame): H;
  /** one frame of it */
  update(host: H, frame: FrameState): void;
}

/** What a feature's module gives `defineFeature`: its name, stage and update, and any of the rest. */
export type FeatureSpec<H> = Partial<Feature<H>> & Pick<Feature<H>, 'name' | 'stage' | 'tier' | 'why' | 'update'>;

/** A tuning group for a feature's `tuning`: the same arguments as registerTuning, so tests/tuneCategories.test.js finds its name. */
export function tuningGroup(
  category: string, name: string, params: TuningParams, ranges: Record<string, TuningRange>, options?: { onChange?: () => void },
): TuningGroup {
  return { category, name, params, ranges, options };
}

const NO_TUNING = (): TuningGroup[] => [];
// A feature with no setup: its host is null.
const noSetup = (): null => null;

/** Checks a feature's definition and fills in what it left out. A feature with no setup has null for its host. */
export function defineFeature<H>(spec: FeatureSpec<H> & Pick<Feature<H>, 'setup'>): Feature<H>;
export function defineFeature(spec: FeatureSpec<null>): Feature<null>;
export function defineFeature<H>(spec: FeatureSpec<H | null>): Feature<H | null> {
  const { name, stage, tier, why, when = null, needs = [], field = null, tuning = NO_TUNING, update } = spec;
  const setup = spec.setup ?? noSetup;
  if (typeof name !== 'string' || !name) throw new Error('A feature needs a name');
  if (typeof stage !== 'string' || !stage.includes(': ')) throw new Error(`${name}: its stage is '<breakdown stage>: <point>'`);
  if (typeof update !== 'function') throw new Error(`${name}: a feature needs an update`);
  if (!(tier in TIERS)) throw new Error(`${name}: its tier is every, tenth or half`);
  if (typeof why !== 'string' || !/^[a-z]+$/.test(why)) throw new Error(`${name}: why it runs ${tier === 'every' ? 'every frame' : 'when it does'} is one word`);
  if (!Array.isArray(needs)) throw new Error(`${name}: needs is a list of the game's names it reads`);
  return Object.freeze({ name, stage, tier, why, when, needs: Object.freeze([...needs]), field, tuning, setup, update });
}

/** The stage of the frame breakdown a point is in: 'farm features: lane' is in 'farm features'. */
export const breakdownStage = (point: string): string => point.slice(0, point.indexOf(': '));

/**
 * The features in frame order, and running them. Set up once with `setUp`, then `run(point, frame)` at each point in Game.frame.
 */
export class FeatureList {
  features: readonly Feature[];
  points: readonly string[];
  /** point -> its features, each with what its setup made and its place on the list */
  byPoint: Map<string, { feature: Feature, host: unknown, index: number }[]>;
  ready: boolean;
  /** which of the slower tiers run in a frame (core/featureSchedule.ts) */
  schedule: FeatureSchedule;
  /** the slice the slower tiers have this frame, and the ms they have spent of it */
  sliceMs: number;
  spentMs: number;
  /** what a feature of a slower tier is handed: the frame's state with the time since it last ran as its step, filled in before each */
  slowFrame: FrameState;

  /** `features` in the order the frame runs them; `points` every point in Game.frame, in the order the frame reaches them. */
  constructor(features: readonly Feature[], points: readonly string[]) {
    this.features = features;
    this.points = points;
    const names = new Set();
    for (const f of features) {
      if (names.has(f.name)) throw new Error(`Two features are called ${f.name}`);
      names.add(f.name);
      if (!points.includes(f.stage)) throw new Error(`${f.name} runs at ${f.stage}, which is not a point in the frame`);
    }
    // The list is in frame order, so a feature never sits before one of an earlier point.
    for (let i = 1; i < features.length; i++) {
      if (points.indexOf(features[i].stage) < points.indexOf(features[i - 1].stage)) {
        throw new Error(`${features[i].name} is listed after ${features[i - 1].name} but runs before it`);
      }
    }
    this.byPoint = new Map(points.map((p) => [p, []]));
    this.ready = false;
    this.schedule = new FeatureSchedule(features.map((f) => f.tier));
    this.sliceMs = 0;
    this.spentMs = 0;
    this.slowFrame = { dt: 0, ridden: null, input: {}, auto: false, baked: false };
  }

  /** Sets each feature up in turn: its setup, its field on the game, and its tuning. `register` is registerTuning. */
  setUp(game: FeatureGame, register: (category: string, name: string, params: TuningParams, ranges: Record<string, TuningRange>, options?: { onChange?: () => void }) => void): void {
    this.features.forEach((feature, index) => {
      const host = feature.setup(game);
      if (feature.field) Reflect.set(game, feature.field, host);
      for (const t of feature.tuning(host)) register(t.category, t.name, t.params, t.ranges, t.options);
      this.byPoint.get(feature.stage)?.push({ feature, host, index });
    });
    this.ready = true;
  }

  /**
   * A frame of play begins, `dt` seconds after the last: chooses which features of the slower tiers run in it, held to `sliceMs` between them.
   * Not called on a paused frame, where no time passes, so none of them runs behind the card.
   */
  beginFrame(dt: number, sliceMs: number): void {
    this.schedule.plan(dt, sliceMs);
    this.sliceMs = sliceMs;
    this.spentMs = 0;
  }

  /**
   * Runs the features at one point, each through the frame guard (core/featureGuard.ts), those whose `when` is false (given `game`) left out.
   * One of a slower tier runs only if this frame's plan chose it and the slice is not yet spent, handed the time since it last ran.
   */
  run(point: string, frame: FrameState, guard: Pick<FeatureGuard, 'run' | 'clock'>, game: FeatureGame): void {
    const list = this.byPoint.get(point);
    if (!list) throw new Error(`${point} is not a point in the frame`);
    const s = this.schedule;
    for (let i = 0; i < list.length; i++) {
      const { feature, host, index } = list[i];
      if (s.everyFrame(index)) {
        if (feature.when && !feature.when(game, frame)) continue;
        guard.run(feature.name, feature.update, host, frame);
        continue;
      }
      if (!s.chosen[index]) continue;
      // The plan goes by what each has cost a run; if they took more, the rest wait a frame and go first in the next.
      if (this.spentMs >= this.sliceMs && this.spentMs > 0) {
        s.held(index);
        continue;
      }
      if (feature.when && !feature.when(game, frame)) {
        s.passed(index);
        continue;
      }
      const slow = this.slowFrame;
      slow.dt = s.waited[index];
      slow.ridden = frame.ridden;
      slow.input = frame.input;
      slow.auto = frame.auto;
      slow.baked = frame.baked;
      const t0 = guard.clock();
      guard.run(feature.name, feature.update, host, slow);
      const ms = guard.clock() - t0;
      this.spentMs += ms;
      s.ran(index, ms);
    }
  }
}
