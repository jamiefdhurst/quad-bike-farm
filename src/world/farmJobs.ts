// Farm jobs: the day's list on the chalkboard on the barn, and the muck job (fork muck from the heap into the tipping trailer, then spread
// it on the stubble from the raised tub as you drive slowly). Pure logic, no Three.js: the game feeds it where the trailer is and what the
// tub is doing, and draws what it says (world/muckView.ts, world/jobBoard.ts). Tested in tests/farmJobs.test.js.

import { SPRAY_JOB } from './spraying.ts';
import { HARROW_JOB } from './harrowing.ts';
import { jobFieldLabel } from './jobFields.ts';

export const DEFAULT_MUCK_PARAMS = {
  forkSeconds: 12, // holding E at the heap fills an empty tub in this long
  forkReach: 5, // metres from the heap's edge to the trailer that you can still fork it in
  spreadTipTo: 0.4, // how far T tilts the tub when there is muck in it: past spreadTipAt, short of the slide, and it holds there
  spreadTipAt: 0.3, // how far up the tub must be before muck starts to run out of the back (it all comes out in a heap at the slide)
  spreadMinSpeed: 0.4, // m/s: slower than this it is just piling up behind you
  spreadMaxSpeed: 2.2, // m/s: faster than this the tub lowers itself, so muck stops
  patchSpacing: 1.8, // metres of travel between one patch of muck and the next
  patchesPerLoad: 22, // patches a full tub makes: about forty metres of strip
  patchesNeeded: 14, // patches laid on stubble for the job to count as done
  towWeight: 3, // a full tub drags like this many things in it (npc/towLoad)
};

export const MUCK_PARAM_RANGES = {
  forkSeconds: [2, 40, 0.5],
  forkReach: [1, 12, 0.5],
  spreadTipTo: [0.1, 0.49, 0.01],
  spreadTipAt: [0.05, 0.6, 0.01],
  spreadMinSpeed: [0.05, 2, 0.05],
  spreadMaxSpeed: [0.5, 5, 0.1],
  patchSpacing: [0.5, 5, 0.1],
  patchesPerLoad: [4, 60, 1],
  patchesNeeded: [2, 40, 1],
  towWeight: [0, 8, 0.5],
};

/** Metres from (x, z) to the heap's rectangle (0 on it). */
/** The muck heap: its middle and half-sizes. */
export interface Heap { x: number; z: number; halfX: number; halfZ: number }

export function distanceToHeap(heap: Heap, x: number, z: number): number {
  const dx = Math.max(Math.abs(x - heap.x) - heap.halfX, 0);
  const dz = Math.max(Math.abs(z - heap.z) - heap.halfZ, 0);
  return Math.hypot(dx, dz);
}

export type MuckParams = typeof DEFAULT_MUCK_PARAMS;

/** What the muck did: the first forkful, the tub full, a patch laid or dropped where it shouldn't be, the lot slid out, or the job done. */
export type MuckEvent = { type: 'start' | 'full' | 'done' } | { type: 'patch' | 'pile' | 'wrong', x: number, z: number };

/**
 * The muck in the tub and the strip it lays. `load` is 0..1. `laid` counts patches dropped on stubble this job, `piled` the ones tipped
 * in a heap. Both are reset when a new job starts (the tub is empty again and a load is forked in).
 */
export class MuckLoad {
  declare p: MuckParams;
  declare load: number;
  declare laid: number;
  declare done: boolean;
  declare travel: number;
  declare last: { x: number, z: number } | null;
  declare started: boolean;

  constructor(params: MuckParams = { ...DEFAULT_MUCK_PARAMS }) {
    this.p = params;
    this.load = 0;
    this.laid = 0;
    this.done = false;
    this.travel = 0; // metres since the last patch
    this.last = null; // { x, z } where the trailer was
    this.started = false; // the job has begun (some muck forked in)
  }

  get full(): boolean {
    return this.load >= 0.999;
  }

  get empty(): boolean {
    return this.load <= 0.001;
  }

  /** Whether the trailer is near enough the heap, and the tub down, to fork muck in. */
  canFork(heap: Heap | null | undefined, x: number, z: number, tip: number): boolean {
    return !!heap && tip <= 0.02 && !this.full && distanceToHeap(heap, x, z) <= this.p.forkReach;
  }

  /** One step of forking while E is held. Returns the events: 'start' the first time, 'full' when the tub fills. */
  fork(dt: number): MuckEvent[] {
    const events: MuckEvent[] = [];
    if (this.full) return events;
    if (!this.started) {
      this.started = true;
      this.laid = 0;
      this.done = false;
      events.push({ type: 'start' });
    }
    this.load = Math.min(1, this.load + dt / this.p.forkSeconds);
    if (this.full) events.push({ type: 'full' });
    return events;
  }

  /**
   * One step as the trailer moves. `s`: x, z, speed (m/s along the trailer), tip (the tub, 0..1), onStubble. Returns events:
   * { type: 'patch', x, z } for each patch of muck dropped, { type: 'pile', x, z } if the tub went right up and slid the lot out, 'wrong'
   * once when it is dropping muck on something that isn't stubble, and 'done' when enough has been laid.
   */
  update(dt: number, s: { x: number, z: number, speed: number, tip: number, slideAt: number, onStubble: unknown }): MuckEvent[] {
    const p = this.p;
    const events: MuckEvent[] = [];
    const last = this.last;
    this.last = { x: s.x, z: s.z };
    if (this.empty) {
      this.travel = 0;
      return events;
    }
    if (s.tip >= s.slideAt && s.speed < p.spreadMinSpeed) {
      // Tipped right up while standing about: it all slides out in one heap.
      this.load = 0;
      this.started = false;
      events.push({ type: 'pile', x: s.x, z: s.z });
      return events;
    }
    const flowing = s.tip >= p.spreadTipAt && s.speed >= p.spreadMinSpeed && s.speed <= p.spreadMaxSpeed;
    if (!flowing || !last) {
      if (!flowing) this.travel = 0;
      return events;
    }
    this.travel += Math.hypot(s.x - last.x, s.z - last.z);
    while (this.travel >= p.patchSpacing && !this.empty) {
      this.travel -= p.patchSpacing;
      this.load = Math.max(0, this.load - 1 / p.patchesPerLoad);
      if (s.onStubble) {
        this.laid += 1;
        events.push({ type: 'patch', x: s.x, z: s.z });
      } else events.push({ type: 'wrong', x: s.x, z: s.z });
    }
    if (!this.done && this.laid >= p.patchesNeeded) {
      this.done = true;
      events.push({ type: 'done' });
    }
    if (this.empty) this.started = false; // that load is spent: forking again is a new go
    return events;
  }

  /** Clears everything for a new go (the debug panel's reset). */
  reset(): void {
    this.load = 0;
    this.laid = 0;
    this.done = false;
    this.travel = 0;
    this.last = null;
    this.started = false;
  }
}

/** A job as the board words it: its name, the line on the chalkboard, the hint, and the layout key it can't happen without. */
export interface JobDef { label?: string; chalk: string; hint?: string; needs?: string }

/** The jobs by id. */
export type JobDefs = Record<string, JobDef | undefined>;

// The jobs there are. `needs` is a layout key the job can't happen without (so a farm without a muck heap leaves it off the board).
export const FARM_JOBS: JobDefs = {
  muck: {
    label: 'Muck out',
    chalk: 'Muck from the heap onto the stubble',
    hint: 'Fork it into the little trailer, tip the tub a bit and drive slowly over the stubble',
    needs: 'muckHeap',
  },
  silage: {
    label: 'Silage to the Dutch barn',
    chalk: 'Three silage bales into the Dutch barn',
    hint: 'Spike them with the tractor, carry them east and leave them on the floor of the open bay',
    needs: 'dutchBarn',
  },
  hay: {
    label: 'Make hay',
    chalk: 'Cut the hay patch, bale it and stack it in the Dutch barn',
    hint: 'Mow and bale the hay meadow south of the yard with the tractor, load the bales on the trailer and take them to the Dutch barn',
    needs: 'hayMeadow',
  },
  logs: {
    label: 'Split and stack logs',
    chalk: 'Split some logs and stack them at the wood',
    hint: 'Fit the log splitter on the tractor, put a round on the beam and hold [E] to push it through, then carry the logs to the stack by the hedge',
    needs: 'logYard',
  },
  feed: {
    label: 'Feed the animals',
    chalk: 'Feed the hens and the pig',
    hint: 'Fill the bucket from the feed bin by the barn, then hold [E] at the hens\' run and again at the pig\'s sty',
    needs: 'farmAnimals',
  },
  mow: {
    label: 'Mow the lawns',
    chalk: 'Mow the yard lawn and the paddock with the mower',
    hint: 'Start the mower, push the blade lever forward ([T]) and mow both lawns in stripes. Blade off on the gravel and the road',
    needs: 'lawns',
  },
  clearSnow: {
    label: 'Clear the snow',
    chalk: 'Clear the snow off the yard and the drive',
    hint: 'Fit the snow blade on the RB300 at the workbench, let it down with [T] and push the snow off the yard and along the drive',
    needs: 'road',
  }, // only on a morning under snow (snowJobWanted), on top of the day's jobs like feeding
  spray: SPRAY_JOB, // only on the board while the field wants it (the game leaves it off for the days a spray lasts)
  harrow: HARROW_JOB, // likewise: off the board for the days a harrowing lasts
};

/**
 * The jobs as this farm's chalkboard words them. On the new farm each job happens on a field of its own (jobFields.js) and the board names it by its
 * dealt name ("Spray Lane Field"); the girls never say it, a recorded line can't carry a name dealt per farm (fieldNames.js `fieldPhrase`). Today's
 * farm has no such fields and keeps the words above.
 */
export function jobsFor(layout: Parameters<typeof jobFieldLabel>[0], jobs: JobDefs = FARM_JOBS): JobDefs {
  const on = (id: string): string | null | undefined => jobFieldLabel(layout, id);
  if (!on('muck')) return jobs;
  const word = (id: string, chalk: string, hint?: string): JobDef => ({ ...jobs[id], chalk, ...(hint && { hint }) });
  return {
    ...jobs,
    muck: word('muck', `Spread muck on ${on('muck')}`, `Fork it from the heap into the little trailer, tip the tub a bit and drive slowly over the stubble in ${on('muck')}`),
    silage: word('silage', `Three silage bales from ${on('silage')} into the Dutch barn`, `Spike them with the tractor in ${on('silage')}, carry them to the stackyard and leave them on the floor of the open bay`),
    hay: word('hay', `Cut ${on('hay')}, bale it and stack it in the Dutch barn`, `Mow and bale ${on('hay')} with the tractor, load the bales on the trailer and take them to the Dutch barn`),
    spray: word('spray', `Spray ${on('spray')}`),
    harrow: word('harrow', `Harrow ${on('harrow')}`),
    logs: word('logs', `Split some logs and stack them at ${on('logs')}`),
  };
}

export const DEFAULT_JOB_BOARD_PARAMS = {
  jobsPerDay: 2, // how many of the jobs that exist go on the board (all of them, while there are fewer)
  feedChance: 0.35, // the chance on any day that feeding the animals is a job (they get hungry whether or not it is)
  snowJobFrom: 0.3, // snow cover (0..1) a day must start under for clearing the yard and the drive to go on the board (a snowy day starts at 0.45)
  snowJobShare: 0.5, // the share of the yard and the drive cleared (the mean over their cells) that ticks the snow job off
};

export const JOB_BOARD_PARAM_RANGES = { jobsPerDay: [1, 6, 1], feedChance: [0, 1, 0.05], snowJobFrom: [0.01, 1, 0.01], snowJobShare: [0.05, 1, 0.05] };

/** Seconds between reads of the cleared grid for the snow job: the share moves slowly, and the yard and the drive are some 3,000 cells. */
export const SNOW_JOB_EVERY = 1;

/** Whether a day that starts under `cover` of snow puts clearing the yard and the drive on the board. */
export type JobBoardParams = typeof DEFAULT_JOB_BOARD_PARAMS;

export function snowJobWanted(cover: number, p: Pick<JobBoardParams, 'snowJobFrom'> = DEFAULT_JOB_BOARD_PARAMS): boolean {
  return cover >= p.snowJobFrom;
}

/**
 * The cells of the snow job (#1346): the yard's circle and the drive's tarmac, once each. `grid` is a SnowClear (snowClear.ts), `yard`
 * { x, z, radius } and `road` the layout's drive { fromX, toX, z, halfWidth }.
 */
export function snowJobCells(
  grid: { cellsInCircle(x: number, z: number, r: number): Iterable<number>, cellsInRect(minX: number, maxX: number, minZ: number, maxZ: number): Iterable<number> },
  yard: { x: number, z: number, radius: number }, road: { fromX: number, toX: number, z: number, halfWidth: number },
): number[] {
  const cells = new Set(grid.cellsInCircle(yard.x, yard.z, yard.radius));
  for (const i of grid.cellsInRect(Math.min(road.fromX, road.toX), Math.max(road.fromX, road.toX), road.z - road.halfWidth, road.z + road.halfWidth)) cells.add(i);
  return [...cells];
}

/**
 * Clearing the yard and the drive after snow: reads how much of their cells the grid has cleared every SNOW_JOB_EVERY seconds, and says
 * 'done' once, the first read past `snowJobShare`. Whatever clears the grid counts.
 */
export class SnowJob {
  declare grid: { shareOf(cells: number[]): number };
  declare cells: number[];
  declare p: Pick<JobBoardParams, 'snowJobShare'>;
  declare share: number;
  declare done: boolean;
  declare since: number;

  constructor({ grid, cells, params = DEFAULT_JOB_BOARD_PARAMS }: { grid: SnowJob['grid'], cells: number[], params?: SnowJob['p'] }) {
    this.grid = grid;
    this.cells = cells;
    this.p = params;
    this.share = 0;
    this.done = false;
    this.since = SNOW_JOB_EVERY; // read on the first update
  }

  /** Reads the grid now: the share cleared, 0 to 1. */
  read(): number {
    return (this.share = this.grid.shareOf(this.cells));
  }

  /** Time passes. Returns 'done' the once the share passes the line, else null. */
  update(dt: number): 'done' | null {
    if (this.done) return null;
    if ((this.since += dt) < SNOW_JOB_EVERY) return null;
    this.since = 0;
    if (this.read() < this.p.snowJobShare) return null;
    this.done = true;
    return 'done';
  }
}

/** Whether today is a day for feeding the animals: `random` is a stream dealt from the farm's seed and the day, so it differs by day and repeats on a reload. */
export function feedWanted(random: () => number, chance: number): boolean {
  return random() < chance;
}

/** A job of `jobs`, or the TypeError the JavaScript threw reading one that isn't there. */
function jobOf(jobs: JobDefs, id: string): JobDef {
  const job = jobs[id];
  if (!job) throw new TypeError(`no job "${id}"`);
  return job;
}

/** The ids of the jobs this farm can do (its layout has what they need). */
export function availableJobs(layout: object, jobs: JobDefs = FARM_JOBS): string[] {
  return Object.keys(jobs).filter((id) => {
    const needs = jobOf(jobs, id).needs;
    return !needs || Reflect.get(layout, needs);
  });
}

/** Picks `count` of `ids` with `random` (a function returning 0..1), in a repeatable order. */
export function pickJobs(ids: string[], count: number, random: () => number): string[] {
  const pool = [...ids];
  const out: string[] = [];
  while (out.length < count && pool.length) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  return out;
}

/** Today's list: what is on the chalkboard and what has been ticked off. */
export class JobBoard {
  declare p: JobBoardParams;
  declare jobs: JobDefs;
  declare today: string[];
  declare finished: Set<string>;
  declare onComplete?: (id: string) => void;

  constructor({ ids, random, params = { ...DEFAULT_JOB_BOARD_PARAMS }, jobs = FARM_JOBS }: { ids: string[], random: () => number, params?: JobBoardParams, jobs?: JobDefs }) {
    this.p = params;
    this.jobs = jobs;
    this.today = pickJobs(ids, params.jobsPerDay, random);
    this.finished = new Set();
  }

  has(id: string): boolean {
    return this.today.includes(id);
  }

  /** Adds a job of the day that isn't one of the fixed ones (a service for a quad that needs it): `def` is { chalk, hint }. It goes on top of `jobsPerDay`. */
  add(id: string, def: JobDef | undefined): void {
    if (this.today.includes(id)) return;
    this.jobs = { ...this.jobs, [id]: def };
    this.today.push(id);
  }

  /** Ticks a job off. Returns true the first time, and whether that cleared the board is `cleared`. */
  complete(id: string): boolean {
    if (!this.has(id) || this.finished.has(id)) return false;
    this.finished.add(id);
    this.onComplete?.(id); // the game pays for it (farm/classifieds.ts)
    return true;
  }

  get cleared(): boolean {
    return this.today.length > 0 && this.today.every((id) => this.finished.has(id));
  }

  /** The board's lines: { id, text, done }. */
  lines(): Array<{ id: string, text: string, hint: string | undefined, done: boolean }> {
    return this.today.map((id) => ({ id, text: jobOf(this.jobs, id).chalk, hint: jobOf(this.jobs, id).hint, done: this.finished.has(id) }));
  }
}
