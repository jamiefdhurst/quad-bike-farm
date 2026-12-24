// The toolbox's adjustments as jobs (#1470): each setting the toolbox panel had (tuneUp.js) is a job done by hand on its part. The setting
// itself moves on a `turn` step: hold E and it goes a click at a time (benchJobs.js BenchJob), the guide reading it out. Since #2186 a turn
// step waits for you: let go and the job stays on, so the idle can be listened to; hold E with Shift and it goes the other way; a tap of E
// says it is done. Held on against the end of its travel it is forced: a screw's slot or thread strips, the limiter's dial snaps its stop,
// a tyre is overfilled. "Back to stock" is a job of its own with a step for each setting off stock, each put back on its part. Kept apart
// from benchJobs.ts so JOBS can take it with nothing imported.

import type { JobDef, StepDef } from './jobShapes.ts';

/** A tuning job's setting and the way a click moves it. */
export interface TuneWay { key: string; dir: number }

/** Each job's setting (tuneUp.js's key) and the way a click moves it. */
export const TUNE_WAYS: Record<string, TuneWay | undefined> = {
  idleUp: { key: 'idle', dir: 1 },
  idleDown: { key: 'idle', dir: -1 },
  leaner: { key: 'mixture', dir: -1 },
  richer: { key: 'mixture', dir: 1 },
  jetBigger: { key: 'jet', dir: 1 },
  jetSmaller: { key: 'jet', dir: -1 },
  stopOut: { key: 'limiter', dir: 1 },
  stopIn: { key: 'limiter', dir: -1 },
  revsUp: { key: 'revs', dir: 1 },
  revsDown: { key: 'revs', dir: -1 },
  clutchStiffer: { key: 'clutch', dir: 1 },
  clutchSofter: { key: 'clutch', dir: -1 },
  pulleyStiffer: { key: 'clutch', dir: 1 }, // a CVT's: the springs on its drive pulley, under the belt cover, on the socket set
  pulleySofter: { key: 'clutch', dir: -1 },
  tyresUp: { key: 'tyres', dir: 1 },
  tyresDown: { key: 'tyres', dir: -1 },
};

/** The job that puts every setting back as the vehicle was found. */
export const STOCK_KIND = 'stock';

/** Every tuning job, each way in, in the order the bench menu lists them. */
export const TUNE_KINDS = [...Object.keys(TUNE_WAYS), STOCK_KIND];

/**
 * Each way in and the other way of its setting (#2186): `idleUp` and `idleDown` are the one job, "Set the idle", started turning their own
 * way. The bench's menu and the toolbox's wheel offer the first of each pair; the second is still a way in (the console, a scene).
 */
export const OTHER_WAY: Record<string, string | undefined> = {
  idleUp: 'idleDown', leaner: 'richer', jetBigger: 'jetSmaller', stopOut: 'stopIn', revsUp: 'revsDown', clutchStiffer: 'clutchSofter',
  pulleyStiffer: 'pulleySofter', tyresUp: 'tyresDown',
};
for (const [a, b] of Object.entries(OTHER_WAY)) if (b) OTHER_WAY[b] = a;

/** The one job for each setting, and back to stock: what the bench's menu, the toolbox's wheel and the manual offer (#2186). */
export const TUNE_JOB_KINDS = [...Object.keys(TUNE_WAYS).filter((k, i, all) => all.indexOf(String(OTHER_WAY[k])) < 0 || all.indexOf(String(OTHER_WAY[k])) > i), STOCK_KIND];

/** The one job a way in belongs to: the first of its pair (`idleDown` is `idleUp`'s job). */
export function settingJob(kind: string): string {
  const other = OTHER_WAY[kind];
  return other && TUNE_JOB_KINDS.includes(other) ? other : kind;
}

/** The settings in the order "Back to stock" puts them back, and its step for each (a CVT's clutch springs are its `pulley` step). */
export const STOCK_ORDER = ['idle', 'mixture', 'jet', 'limiter', 'revs', 'clutch', 'tyres'];
const STOCK_STEPS = ['idle', 'mixture', 'jet', 'limiter', 'revs', 'clutch', 'pulley', 'tyres'];

/** The setting a step of back to stock puts back. */
export function stockKey(step: string): string {
  return step === 'pulley' ? 'clutch' : step;
}

/** The wheels a tyre job goes round, by their names on every model, front left first. */
export const VALVE_WHEELS = ['fl', 'fr', 'rl', 'rr'];
/** Each wheel in words, by its valve's name. */
export const WHEEL_SAID: Record<string, string | undefined> = { fl: 'front left', fr: 'front right', rl: 'rear left', rr: 'rear right' };

/**
 * A turn step: `text` in general (the menu, the manual), `up` and `down` the way it goes now, by its setting's direction, for the guide and
 * the prompt. It waits until you say it is done (#2186).
 */
const turn = (text: string, up: string, down: string, tool?: string, each = 0.35): StepDef => ({ id: 'turn', text, up, down, kind: 'turn', each, untilDone: true, ...(tool ? { tool } : {}) });

const jet = (): JobDef => ({
  name: 'Change the main jet',
  steps: [
    { id: 'bowl', text: 'Undo the float bowl', kind: 'hold', need: 1, tool: 'screwdriver' },
    { id: 'out', text: 'Unscrew the main jet', kind: 'hold', need: 0.6, tool: 'screwdriver' },
    turn('Pick the jet you want, a size at a time: a new one off stock comes from the shelf', 'Pick a bigger jet, a size at a time: a new one off stock comes from the shelf', 'Pick a smaller jet, a size at a time: a new one off stock comes from the shelf', undefined, 0.5),
    { id: 'in', text: 'Screw the jet in: snug, not tight', kind: 'hold', need: 0.4, limit: 1, tool: 'screwdriver' },
    { id: 'refit', text: 'Put the bowl back', kind: 'press' },
    { id: 'tight', text: 'Do the bowl screws up: snug, not tight', kind: 'hold', need: 0.6, limit: 1.3, tool: 'screwdriver' },
  ],
});

// `running` (#2122): set with the engine running, as nothing is opened and no electrics touched: the idle and mixture screws, the throttle
// stop and the tyres, each way, and nothing else (tests/benchHand.test.js holds the list). The rev limiter's plug is in the ignition loom.
const stop = (): JobDef => ({
  name: 'Set the throttle stop',
  running: true,
  steps: [
    { id: 'nut', text: 'Undo the locknut on the throttle stop', kind: 'hold', need: 0.6, tool: 'spanner' },
    turn('Set the stop screw a turn at a time: out to free the throttle, in to hold it back', 'Wind the stop screw out a turn at a time', 'Wind the stop screw in a turn at a time', 'screwdriver'),
    { id: 'lock', text: 'Do the locknut up: snug, not tight', kind: 'hold', need: 0.5, limit: 1.2, tool: 'spanner' },
  ],
});

const revs = (): JobDef => ({
  name: 'Set the rev limiter',
  steps: [
    { id: 'unplug', text: "Pull the rev limiter's plug apart", kind: 'press' },
    turn('Set its dial a click at a time', 'Turn its dial up a click at a time', 'Turn its dial down a click at a time', 'screwdriver'),
    { id: 'plug', text: 'Push the plug back together', kind: 'press' },
  ],
});

const clutch = (tool = 'spanner', cover = 'clutch cover'): JobDef => ({
  name: 'Change the clutch springs',
  steps: [
    { id: 'cover', text: `Undo the ${cover} and take it off`, kind: 'hold', need: 1, tool },
    { id: 'bolts', text: 'Undo the spring bolts', kind: 'hold', need: 0.8, tool },
    turn('Swap them for the ones you want from the set, a step at a time', 'Swap them for stiffer ones from the set, a step at a time', 'Swap them for softer ones from the set, a step at a time', undefined, 0.5),
    { id: 'tight', text: 'Do the spring bolts up: snug, not tight', kind: 'hold', need: 0.5, limit: 1.2, tool },
    { id: 'back', text: `Put the ${cover} back on and do it up`, kind: 'hold', need: 1, tool },
  ],
});

const tyres = (): JobDef => ({
  name: 'Set the tyre pressures',
  running: true,
  // One step for each wheel's valve, the compressor's line on it and its gauge read as it goes; a wheel the vehicle hasn't got is skipped.
  steps: VALVE_WHEELS.map((w) => ({
    ...turn(`Set the ${WHEEL_SAID[w]} tyre on the compressor's line, reading the gauge`, `Air the ${WHEEL_SAID[w]} tyre with the compressor's line`, `Let air out of the ${WHEEL_SAID[w]} tyre with the compressor's line`, 'compressor', 0.3),
    id: w,
  })),
});

const STOCK_STEP: Record<string, StepDef> = {
  idle: { id: 'idle', text: 'Wind the idle screw back to where it was', kind: 'hold', need: 0.8, tool: 'screwdriver' },
  mixture: { id: 'mixture', text: 'Wind the mixture screw back to its middle', kind: 'hold', need: 0.8, tool: 'screwdriver' },
  jet: { id: 'jet', text: 'Screw the jet it came with back in', kind: 'hold', need: 1, tool: 'screwdriver' },
  limiter: { id: 'limiter', text: 'Wind the throttle stop back in to where it was', kind: 'hold', need: 1, tool: 'screwdriver' },
  revs: { id: 'revs', text: "Turn the rev limiter's dial back to its mark", kind: 'hold', need: 0.6, tool: 'screwdriver' },
  clutch: { id: 'clutch', text: 'Put the clutch springs it came with back in', kind: 'hold', need: 1.2, tool: 'spanner' },
  pulley: { id: 'pulley', text: 'Put the clutch springs it came with back on the drive pulley', kind: 'hold', need: 1.2, tool: 'socket set' },
  tyres: { id: 'tyres', text: "Bring every tyre to the pressure it came with, on the compressor's line", kind: 'hold', need: 1.2, tool: 'compressor' },
};

const IDLE: JobDef = { name: 'Set the idle', running: true, steps: [turn('Set the idle screw a click at a time: in for a faster tickover, out for a slower one', 'Wind the idle screw in a click at a time', 'Back the idle screw out a click at a time', 'screwdriver')] };
// The mixture's setting goes up richer, the screw backed out.
const MIXTURE: JobDef = { name: 'Set the mixture', running: true, steps: [turn('Set the mixture screw a click at a time: in for leaner, out for richer', 'Back the mixture screw out a click at a time', 'Wind the mixture screw in a click at a time', 'screwdriver')] };

/** The BenchJob definitions (benchJobs.ts JOBS takes them): each pair of ways in shares its setting's one job (#2186). */
export const TUNE_JOBS: Record<string, JobDef> = {
  idleUp: IDLE,
  idleDown: IDLE,
  leaner: MIXTURE,
  richer: MIXTURE,
  jetBigger: jet(),
  jetSmaller: jet(),
  stopOut: stop(),
  stopIn: stop(),
  revsUp: revs(),
  revsDown: revs(),
  clutchStiffer: clutch(),
  clutchSofter: clutch(),
  pulleyStiffer: clutch('socket set', 'belt cover'),
  pulleySofter: clutch('socket set', 'belt cover'),
  tyresUp: tyres(),
  tyresDown: tyres(),
  stock: { name: 'Put it back to stock', steps: STOCK_STEPS.map((k) => STOCK_STEP[k]) },
};

/** Whether `kind` is one of the tuning jobs. */
export function isTuneKind(kind: string): boolean {
  return TUNE_KINDS.includes(kind);
}
