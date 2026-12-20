// One feature's error must not stop the rest of the frame (#262). The main update runs each feature's update through `run`: an error is caught,
// logged once with the feature's name, and counted after that, so the girls and the rest of the farm carry on. Nothing is hidden: the counts show
// in the console's `errors` and on the debug panel, and the smoke test (tools/smoke.mjs) fails on any logged one.
// It also times each feature (#364), so the "farm features" stage of the frame can be split by feature: `endFrame` folds a frame's times into
// smoothed figures, and `slowest` lists them.

/** A field of something thrown, which may be an Error, from another realm or not an object at all. */
function fieldOf(e: unknown, key: string): unknown {
  return typeof e === 'object' && e !== null ? Reflect.get(e, key) : undefined;
}

/** A feature's failures: how many, and the first and last message. */
export interface Failure {
  count: number;
  first: string;
  last: string;
}

export class FeatureGuard {
  log: (line: string) => void;
  clock: () => number;
  smoothing: number;
  which: () => string;
  frame: Map<string, number>;
  ms: Map<string, number>;
  stageOf: Map<string, string>;
  unstaged: Set<string>;
  failures: Map<string, Failure>;

  /**
   * @param {(line: string) => void} [log] where the first error from each feature is written
   * @param {() => number} [clock] milliseconds, `performance.now` by default (a test passes its own)
   * @param {number} [smoothing] how much of the old figure is kept each frame, as in FrameBreakdown
   * @param {() => string} [which] which game this is, for the line logged (core/gameSeeds.ts, #1893)
   */
  constructor(log = (line: string) => console.error(line), clock = () => performance.now(), smoothing = 0.9, which = () => '') {
    this.log = log;
    this.clock = clock;
    this.smoothing = smoothing;
    this.which = which;
    this.frame = new Map(); // feature -> ms so far this frame (a feature run twice in a frame, like each Tor's or Crag's, adds up)
    this.ms = new Map(); // feature -> smoothed ms a frame
    this.stageOf = new Map(); // feature -> the frame stage it last ran in (core/frameBreakdown.ts), so a long frame can name it in any stage (#1783)
    this.unstaged = new Set(); // features run since the last stage ended
    this.failures = new Map();
  }

  /**
   * Run `fn`; if it throws, record it under `name` and carry on. Returns whether it ran clean. `a` and `b` are passed to it, so a feature on the
   * list (core/feature.ts) runs its own update with what it needs and no function is made for it each frame.
   */
  run<A, B>(name: string, fn: (a: A, b: B) => void, a: A, b: B): boolean;
  run<A>(name: string, fn: (a: A) => void, a: A): boolean;
  run(name: string, fn: () => void): boolean;
  run(name: string, fn: (a?: unknown, b?: unknown) => void, a?: unknown, b?: unknown): boolean {
    const t0 = this.clock();
    try {
      fn(a, b);
      return true;
    } catch (e) {
      this.record(name, e);
      return false;
    } finally {
      this.frame.set(name, (this.frame.get(name) ?? 0) + (this.clock() - t0));
      this.unstaged.add(name);
    }
  }

  /** The frame stage `stage` has ended: every feature run since the last one ran in it. */
  stageEnded(stage: string): void {
    for (const name of this.unstaged) this.stageOf.set(name, stage);
    this.unstaged.clear();
  }

  /** Forgets this frame's times without folding them in: a paused frame, which the breakdown does not time either. */
  dropFrame(): void {
    this.frame.clear();
    this.unstaged.clear();
  }

  /** The frame is over: fold this frame's times into the smoothed figures. A feature that did not run this frame decays towards nothing. */
  endFrame(): void {
    const k = this.smoothing;
    for (const [name, v] of this.frame) {
      const old = this.ms.get(name);
      this.ms.set(name, old !== undefined ? old * k + v * (1 - k) : v);
    }
    for (const [name, v] of this.ms) if (!this.frame.has(name)) this.ms.set(name, v * k);
    this.frame.clear();
  }

  /** The `n` features that take the most: [{ name, ms }], slowest first. */
  slowest(n = 5): { name: string, ms: number }[] {
    return [...this.ms].map(([name, ms]) => ({ name, ms })).sort((a, b) => b.ms - a.ms).slice(0, n);
  }

  /** The time all the guarded features take together, in smoothed ms. */
  get totalMs(): number {
    let t = 0;
    for (const v of this.ms.values()) t += v;
    return t;
  }

  record(name: string, e: unknown): void {
    const message = fieldOf(e, 'message');
    const text = message != null ? String(message) : String(e);
    const f = this.failures.get(name);
    if (f) {
      f.count++;
      f.last = text;
      return;
    }
    this.failures.set(name, { count: 1, first: text, last: text });
    const game = this.which();
    this.log(`${name} threw (logged once, counted after${game && `; ${game}`}): ${fieldOf(e, 'stack') ?? text}`);
  }

  get total(): number {
    let n = 0;
    for (const f of this.failures.values()) n += f.count;
    return n;
  }

  /** Worst first: [{ name, count, message }] */
  summary(): { name: string, count: number, message: string }[] {
    return [...this.failures].map(([name, f]) => ({ name, count: f.count, message: f.last })).sort((a, b) => b.count - a.count);
  }

  clear(): void {
    this.failures.clear();
  }
}
