// A change of clothes put on her a few pieces a frame (#1642). With her garments fitted in a worker (#1641, fitter.js), what is left on the
// page is making each new mesh from the worker's arrays, getting its shaders ready and the swap itself. Each is a turn in one queue that both
// girls share, run once a frame within a budget of milliseconds, so a change of several garments, or both girls putting jumpers on in the same
// second, is spread over frames rather than added up in one. No Three.js; the clock is given. docs/decisions/performance.md, "#1642".

import { registerTuning, TUNE } from '../core/tuning.ts';

export const DEFAULT_SWAP_PARAMS = {
  budgetMs: 4, // milliseconds a frame for making the meshes of the girls' changes of clothes and swapping them in, both girls together
};

export const SWAP_PARAM_RANGES = {
  budgetMs: [0.5, 16, 0.5],
};

/** A turn waiting in the queue: `go` runs it and answers whoever asked for it with what it returned, or its error. */
interface Turn { first: boolean, go: () => void }

/**
 * Turns run in the order they were asked for, as many a frame as fit the budget (always at least one, so a turn longer than the budget
 * still runs, alone in its frame). `add(turn, { first })` answers with what the turn returns once it has run (or its error); a `first` turn
 * (a girl's swap, which can't be split) runs only as the first of a frame, so two girls' swaps never land in the same one.
 */
export class SwapQueue {
  declare params: typeof DEFAULT_SWAP_PARAMS;
  declare now: () => number;
  declare turns: Turn[];
  declare lastRun: { turns: number, ms: number };

  constructor({ params = { ...DEFAULT_SWAP_PARAMS }, now = () => performance.now() }: { params?: typeof DEFAULT_SWAP_PARAMS, now?: () => number } = {}) {
    this.params = params;
    this.now = now;
    this.turns = [];
    this.lastRun = { turns: 0, ms: 0 }; // the last frame's, for the panel
  }

  get length(): number {
    return this.turns.length;
  }

  add<T>(turn: () => T, { first = false }: { first?: boolean } = {}): Promise<T> {
    return new Promise<T>((done, failed) => this.turns.push({
      first,
      go: () => {
        try {
          done(turn());
        } catch (err) {
          failed(err);
        }
      },
    }));
  }

  /** Runs this frame's turns: one, then more while the budget lasts. Returns how many ran. */
  run(): number {
    const start = this.now();
    let n = 0;
    while (this.turns.length) {
      if (n > 0 && (this.turns[0].first || this.now() - start >= this.params.budgetMs)) break;
      const next = this.turns[0];
      this.turns.shift();
      n++;
      next.go();
    }
    if (n) this.lastRun = { turns: n, ms: this.now() - start };
    return n;
  }
}

let shared: SwapQueue | null = null;

/** The one queue both girls' changes of clothes share (companion.js gives it to each girl's fitter; game.js runs it once a frame). */
export function sharedSwapQueue(): SwapQueue {
  if (shared) return shared;
  shared = new SwapQueue();
  registerTuning(TUNE.girlsThemselves, 'Changes of clothes', shared.params, SWAP_PARAM_RANGES);
  return shared;
}

/** This frame's turns of the shared queue, if anything has made it. */
export function runSwaps(): number {
  return shared ? shared.run() : 0;
}
