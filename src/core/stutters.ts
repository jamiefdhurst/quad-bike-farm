// What made a long frame long (#373). The game hands each long frame to `StutterLog.note` with where its time went and what the browser did
// meanwhile; this names the likeliest cause and keeps the last few for the console's `perf` and the Tune tab's "Frame time" folder.
// Pure (the clock, the heap and the shader count are passed in), tested in tests/stutters.test.js.

import { LONG_FRAME_MS } from './frameStats.ts';

/** Heap use, where the browser offers it (Chrome's `performance.memory`): how fast the game is allocating, and whether the heap just dropped (a clean-up). */
export class HeapWatch {
  window: number;
  dropBytes: number;
  last: number | null;
  rises: { at: number, bytes: number }[];
  used: number;

  constructor(window = 5, dropBytes = 1.5 * 1024 * 1024) {
    this.window = window; // seconds the allocation rate is over
    this.dropBytes = dropBytes; // a fall at least this big in one frame is a clean-up
    this.last = null;
    this.rises = []; // { at, bytes } growth between frames
    this.used = 0;
  }

  /** The heap is `bytes` at `at` (seconds). Returns the bytes it fell by since the last sample, 0 if it did not fall. */
  sample(at: number, bytes: number): number {
    this.used = bytes;
    const d = this.last === null ? 0 : bytes - this.last;
    this.last = bytes;
    if (d > 0) this.rises.push({ at, bytes: d });
    while (this.rises.length && this.rises[0].at <= at - this.window) this.rises.shift();
    return d < 0 ? -d : 0;
  }

  /** Megabytes a second the heap has grown by, falls not taken off (the clean-ups would hide the rate). */
  get allocMbPerSecond(): number {
    return this.rises.reduce((s, r) => s + r.bytes, 0) / (1024 * 1024) / this.window;
  }

  /** Did a fall of this size just happen? */
  isCleanUp(fell: number): boolean {
    return fell >= this.dropBytes;
  }
}

/** What a long frame's cause is worked out from. `features` this frame's guarded features' ms, `stageOf` the stage each ran in (FeatureGuard);
 * without it every feature counts as "farm features". */
export interface LongFrame {
  ms?: number;
  stages: Map<string, number>;
  features: Map<string, number>;
  stageOf?: Map<string, string>;
  shadersAdded: number;
  heapFell: boolean;
}

/** A frame as the game hands it to `StutterWatch.frame`. */
export interface FrameReport {
  at: number;
  ms: number;
  stages: Map<string, number>;
  features: Map<string, number>;
  stageOf?: Map<string, string>;
  shaders: number;
  heapBytes?: number;
}

/**
 * The cause of a long frame, in plain words. A guarded feature that took at least half of the stage it ran in is named, whichever stage
 * that was (#1783: the lane's traffic, built before the first stage, was blamed on "input and prompts").
 */
export function causeOfLongFrame({ stages, features, stageOf, shadersAdded, heapFell }: LongFrame): string {
  if (shadersAdded > 0) return `a shader was prepared (${shadersAdded} new)`;
  if (heapFell) return 'memory clean-up';
  let total = 0;
  let top: [string, number] | null = null;
  for (const [name, v] of stages) {
    total += v;
    if (!top || v > top[1]) top = [name, v];
  }
  if (!top || top[1] < total * 0.4) return 'spread across the frame, no one part';
  let feature: [string, number] | null = null;
  for (const [name, ms] of features) {
    const stage = stageOf ? stageOf.get(name) : 'farm features';
    if (stage === top[0] && (!feature || ms > feature[1])) feature = [name, ms];
  }
  if (feature && feature[1] >= top[1] * 0.5) return `${top[0]}: ${feature[0]} (${feature[1].toFixed(0)} ms)`;
  return `${top[0]} (${top[1].toFixed(0)} ms)`;
}

export class StutterLog {
  keep: number;
  items: { at: number, ms: number, cause: string }[];

  constructor(keep = 5) {
    this.keep = keep;
    this.items = []; // { at, ms, cause }, newest last
  }

  note(at: number, ms: number, cause: string): void {
    this.items.push({ at, ms, cause });
    if (this.items.length > this.keep) this.items.shift();
  }

  /** The last few as lines, newest first: "41 ms, memory clean-up". */
  lines(): string[] {
    return [...this.items].reverse().map((x) => `${Math.round(x.ms)} ms, ${x.cause}`);
  }
}

/** The game's one place for it: told about every frame, it keeps the heap's figures and names the cause of each long frame. */
export class StutterWatch {
  heap: HeapWatch;
  log: StutterLog;
  shaders: number | null;

  constructor() {
    this.heap = new HeapWatch();
    this.log = new StutterLog();
    this.shaders = null; // how many shader programs the renderer held after the last frame
  }

  /**
   * A frame has ended: `at` seconds, `ms` the frame's own work, `shaders` the renderer's program count, `heapBytes` where the browser reports it.
   * Returns a long frame's cause, for the play log (#1786); null for a frame that was not long.
   */
  frame({ at, ms, stages, features, stageOf, shaders, heapBytes }: FrameReport): string | null {
    const fell = heapBytes === undefined ? 0 : this.heap.sample(at, heapBytes);
    const added = this.shaders === null ? 0 : Math.max(0, shaders - this.shaders);
    this.shaders = shaders;
    if (!(ms > LONG_FRAME_MS)) return null;
    const cause = causeOfLongFrame({ stages, features, stageOf, shadersAdded: added, heapFell: this.heap.isCleanUp(fell) });
    this.log.note(at, ms, cause);
    return cause;
  }

  /** A frame behind the start or pause card, not timed: the renderer holds `shaders` programs now. What was prepared behind the card (every
   * shader, #372) is not blamed on the first frame of play, which it was, as "185 new" (#1817). */
  paused(shaders: number): void {
    this.shaders = shaders;
  }
}
