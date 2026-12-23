// The toolbox's adjustments as jobs (#1470): each setting the toolbox panel had (tuneUp.js) is a job done by hand on its part, one job
// for each way it goes. The setting itself moves on a `turn` step: hold E and it goes a click at a time (benchJobs.js BenchJob), the guide
// reading it out, and let go where you want it; a tap leaves it as it is. Held on against the end of its travel it is forced: a screw's
// slot or thread strips, the limiter's dial snaps its stop, a tyre is overfilled. "Back to stock" is a job of its own with a step for
// each setting off stock, each put back on its part. Kept apart from benchJobs.ts so JOBS can take it with nothing imported.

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

/** Every tuning job, in the order the bench menu lists them. */
export const TUNE_KINDS = [...Object.keys(TUNE_WAYS), STOCK_KIND];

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

const turn = (text: string, tool?: string): StepDef => ({ id: 'turn', text, kind: 'turn', each: 0.35, ...(tool ? { tool } : {}) });

const jet = (way: string): JobDef => ({
  name: `Fit a ${way} main jet`,
  steps: [
    { id: 'bowl', text: 'Undo the float bowl', kind: 'hold', need: 1, tool: 'screwdriver' },
    { id: 'out', text: 'Unscrew the main jet', kind: 'hold', need: 0.6, tool: 'screwdriver' },
    { id: 'turn', text: `Pick a ${way} jet from the jet kit: let go at the one you want`, kind: 'turn', each: 0.5 },
    { id: 'in', text: 'Screw the jet in: snug, not tight', kind: 'hold', need: 0.4, limit: 1, tool: 'screwdriver' },
    { id: 'refit', text: 'Put the bowl back', kind: 'press' },
    { id: 'tight', text: 'Do the bowl screws up: snug, not tight', kind: 'hold', need: 0.6, limit: 1.3, tool: 'screwdriver' },
  ],
});

// `running` (#2122): set with the engine running, as nothing is opened and no electrics touched: the idle and mixture screws, the throttle
// stop and the tyres, each way, and nothing else (tests/benchHand.test.js holds the list). The rev limiter's plug is in the ignition loom.
const stop = (way: string): JobDef => ({
  name: `Wind the throttle stop ${way}`,
  running: true,
  steps: [
    { id: 'nut', text: 'Undo the locknut on the throttle stop', kind: 'hold', need: 0.6, tool: 'spanner' },
    turn(`Wind the stop screw ${way} a turn at a time: let go where you want it`, 'screwdriver'),
    { id: 'lock', text: 'Do the locknut up: snug, not tight', kind: 'hold', need: 0.5, limit: 1.2, tool: 'spanner' },
  ],
});

const revs = (way: string): JobDef => ({
  name: `${way === 'up' ? 'Raise' : 'Lower'} the rev limiter`,
  steps: [
    { id: 'unplug', text: "Pull the rev limiter's plug apart", kind: 'press' },
    turn(`Turn its dial ${way} a click at a time: let go where you want it`, 'screwdriver'),
    { id: 'plug', text: 'Push the plug back together', kind: 'press' },
  ],
});

const clutch = (way: string, tool = 'spanner', cover = 'clutch cover'): JobDef => ({
  name: `Fit ${way} clutch springs`,
  steps: [
    { id: 'cover', text: `Undo the ${cover} and take it off`, kind: 'hold', need: 1, tool },
    { id: 'bolts', text: 'Undo the spring bolts', kind: 'hold', need: 0.8, tool },
    { id: 'turn', text: `Swap them for ${way} ones from the set: let go at the ones you want`, kind: 'turn', each: 0.5 },
    { id: 'tight', text: 'Do the spring bolts up: snug, not tight', kind: 'hold', need: 0.5, limit: 1.2, tool },
    { id: 'back', text: `Put the ${cover} back on and do it up`, kind: 'hold', need: 1, tool },
  ],
});

const tyres = (up: boolean): JobDef => ({
  name: up ? 'Pump the tyres up' : 'Let the tyres down',
  running: true,
  // One step for each wheel's valve, the compressor's line on it and its gauge read as it goes; a wheel the vehicle hasn't got is skipped.
  steps: VALVE_WHEELS.map((w) => ({
    id: w,
    text: `${up ? 'Air' : 'Let air out of'} the ${WHEEL_SAID[w]} tyre with the compressor's line: let go at the pressure you want`,
    kind: 'turn',
    each: 0.3,
    tool: 'compressor',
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

/** The BenchJob definitions (benchJobs.ts JOBS takes them). */
export const TUNE_JOBS: Record<string, JobDef> = {
  idleUp: { name: 'Wind the idle up', running: true, steps: [turn('Wind the idle screw in a click at a time: let go at the tickover you want', 'screwdriver')] },
  idleDown: { name: 'Wind the idle down', running: true, steps: [turn('Back the idle screw out a click at a time: let go at the tickover you want', 'screwdriver')] },
  leaner: { name: 'Set the mixture leaner', running: true, steps: [turn('Wind the mixture screw in a click at a time: let go where you want it', 'screwdriver')] },
  richer: { name: 'Set the mixture richer', running: true, steps: [turn('Back the mixture screw out a click at a time: let go where you want it', 'screwdriver')] },
  jetBigger: jet('bigger'),
  jetSmaller: jet('smaller'),
  stopOut: stop('out'),
  stopIn: stop('in'),
  revsUp: revs('up'),
  revsDown: revs('down'),
  clutchStiffer: clutch('stiffer'),
  clutchSofter: clutch('softer'),
  pulleyStiffer: clutch('stiffer', 'socket set', 'belt cover'),
  pulleySofter: clutch('softer', 'socket set', 'belt cover'),
  tyresUp: tyres(true),
  tyresDown: tyres(false),
  stock: { name: 'Put it back to stock', steps: STOCK_STEPS.map((k) => STOCK_STEP[k]) },
};

/** Whether `kind` is one of the tuning jobs. */
export function isTuneKind(kind: string): boolean {
  return TUNE_KINDS.includes(kind);
}
