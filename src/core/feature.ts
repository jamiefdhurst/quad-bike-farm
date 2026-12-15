// A feature is a part of the game that runs each frame, written as one module the game loops over rather than lines in Game.load and Game.frame
// (#1885). It says its name, where in the frame it runs, when it runs, what it reads from the game, its tuning, how it is set up and how it
// updates. src/features.js lists them in the order the frame runs them; Game.load sets each up in turn and Game.frame runs them through the frame
// guard. Pure: no Three.js or DOM, tested in tests/featureList.test.js.

/**
 * @typedef {object} FrameState  One object, filled in again each frame and handed to every feature, so nothing is made for each feature each frame.
 * @property {number} dt  the frame's step, seconds
 * @property {object | null} ridden  the unit you are on, or null
 * @property {object} input  the keys and mouse
 * @property {boolean} auto  whether the girls act on their own
 */

/**
 * @typedef {object} TuningGroup  One group in the Tune tab, as registerTuning takes it (core/tuning.js).
 * @property {string} category  one of TUNE
 * @property {string} name
 * @property {object} params
 * @property {object} ranges
 * @property {{ onChange?: () => void }} [options]
 */

/**
 * @typedef {object} Feature
 * @property {string} name  what the frame guard times it under and names an error by
 * @property {string} stage  the point in Game.frame where it runs, `'<breakdown stage>: <point>'`: a stage of the frame breakdown, then which point
 *   of it while there are still lines in frame() between its features (src/features.js, FRAME_POINTS)
 * @property {((game: object, frame: FrameState) => boolean) | null} when  the condition its line in frame() had, or null to run every frame
 * @property {string[]} needs  the names it reads from the game, held by the stand-in game in its tests (tests/helpers/standInGame.js)
 * @property {string | null} field  the game's field its setup's result is kept in, for the rest of the game to reach, or null
 * @property {(host: any) => TuningGroup[]} tuning  its groups for the Tune tab, from what setup made
 * @property {(game: object) => any} setup  builds it while the game loads; what it returns is handed to update
 * @property {(host: any, frame: FrameState) => void} update  one frame of it
 */

/** A tuning group for a feature's `tuning`: the same arguments as registerTuning, so tests/tuneCategories.test.js finds its name. */
export function tuningGroup(category, name, params, ranges, options) {
  return { category, name, params, ranges, options };
}

const NO_TUNING = () => [];

/**
 * Checks a feature's definition and fills in what it left out.
 * @param {Partial<Feature> & { name: string, stage: string, update: Feature['update'] }} spec
 * @returns {Feature}
 */
export function defineFeature(spec) {
  const { name, stage, when = null, needs = [], field = null, tuning = NO_TUNING, setup = () => null, update } = spec;
  if (typeof name !== 'string' || !name) throw new Error('A feature needs a name');
  if (typeof stage !== 'string' || !stage.includes(': ')) throw new Error(`${name}: its stage is '<breakdown stage>: <point>'`);
  if (typeof update !== 'function') throw new Error(`${name}: a feature needs an update`);
  if (!Array.isArray(needs)) throw new Error(`${name}: needs is a list of the game's names it reads`);
  return Object.freeze({ name, stage, when, needs: Object.freeze([...needs]), field, tuning, setup, update });
}

/** The stage of the frame breakdown a point is in: 'farm features: lane' is in 'farm features'. */
export const breakdownStage = (point) => point.slice(0, point.indexOf(': '));

/**
 * The features in frame order, and running them. Set up once with `setUp`, then `run(point, frame)` at each point in Game.frame.
 */
export class FeatureList {
  /**
   * @param {Feature[]} features  in the order the frame runs them
   * @param {string[]} points  every point in Game.frame, in the order the frame reaches them
   */
  constructor(features, points) {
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
    /** @type {Map<string, { feature: Feature, host: any }[]>} point -> its features, each with what its setup made */
    this.byPoint = new Map(points.map((p) => [p, []]));
    this.ready = false;
  }

  /**
   * Sets each feature up in turn: its setup, its field on the game, and its tuning.
   * @param {object} game
   * @param {(category: string, name: string, params: object, ranges: object, options?: object) => void} register  registerTuning
   */
  setUp(game, register) {
    for (const feature of this.features) {
      const host = feature.setup(game);
      if (feature.field) game[feature.field] = host;
      for (const t of feature.tuning(host)) register(t.category, t.name, t.params, t.ranges, t.options);
      this.byPoint.get(feature.stage).push({ feature, host });
    }
    this.ready = true;
  }

  /**
   * Runs the features at one point, each through the guard, those whose `when` is false left out.
   * @param {string} point
   * @param {FrameState} frame
   * @param {{ run: (name: string, fn: Function, a?: any, b?: any) => boolean }} guard  the frame guard (core/featureGuard.js)
   * @param {object} game  for `when`
   */
  run(point, frame, guard, game) {
    const list = this.byPoint.get(point);
    if (!list) throw new Error(`${point} is not a point in the frame`);
    for (let i = 0; i < list.length; i++) {
      const { feature, host } = list[i];
      if (feature.when && !feature.when(game, frame)) continue;
      guard.run(feature.name, feature.update, host, frame);
    }
  }
}
