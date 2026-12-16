import { STOCK_KIND } from './tuneSteps.ts';

/**
 * Every job the toolbox panel offered, now started on the vehicle's own parts with the box standing open beside it (#1616). Pure: the game
 * (workshop/yardPick.ts) finds each one's part on the model and runs it through the toolbox's own methods (workshop.js `yardRun`), so a job
 * done by hand is the same job it was from the panel, and one with no job by hand on that vehicle is the panel's old quick way.
 *
 * An entry: `id`; `label`, what the prompt and the wheel say; `kinds`, the jobs by hand it starts (its part is the first step's of whichever
 * the vehicle has a spec for); `quickAt`, the nodes to put it on, first the model has, where the vehicle has no job by hand for it; a row's
 * `row` and `dir` (the panel's ← and →, one click a press where there is no job by hand), the rest `run` (a Workshop method) with `kind`.
 */

/** A job the toolbox offers on the vehicle: a row's step one way, or a Workshop method to run. */
export interface YardJob {
  id: string;
  label: string;
  kinds: string[];
  quickAt: string[];
  row?: string;
  dir?: number;
  run?: string;
  kind?: string;
  args?: string[];
}

/** The panel's rows, each way, as their jobs by hand (#1470) name them. A CVT's springs are on its pulley, a manual's under the clutch cover. */
const ROW_WAYS: [string, number, string[], string][] = [
  ['idle', 1, ['idleUp'], 'Wind the idle up'],
  ['idle', -1, ['idleDown'], 'Wind the idle down'],
  ['mixture', -1, ['leaner'], 'Set the mixture leaner'],
  ['mixture', 1, ['richer'], 'Set the mixture richer'],
  ['jet', 1, ['jetBigger'], 'Fit a bigger main jet'],
  ['jet', -1, ['jetSmaller'], 'Fit a smaller main jet'],
  ['limiter', 1, ['stopOut'], 'Wind the throttle stop out'],
  ['limiter', -1, ['stopIn'], 'Wind the throttle stop in'],
  ['revs', 1, ['revsUp'], 'Raise the rev limiter'],
  ['revs', -1, ['revsDown'], 'Lower the rev limiter'],
  ['clutch', 1, ['clutchStiffer', 'pulleyStiffer'], 'Fit stiffer clutch springs'],
  ['clutch', -1, ['clutchSofter', 'pulleySofter'], 'Fit softer clutch springs'],
  ['tyres', 1, ['tyresUp'], 'Pump the tyres up'],
  ['tyres', -1, ['tyresDown'], 'Let the tyres down'],
];

// Where a job goes on a vehicle with no job by hand for it (the rusty quad's engine jobs; a car's, the tractor's and the Yak's clutch bite,
// which have no springs to get at): the first of these its model names.
const ENGINE = ['plugCap', 'cylinder', 'engineMounts', 'sump'];
const AIR = ['airBoxClips', 'airBox', 'airCleaner', 'carb', 'cylinder', 'engineMounts'];
const THROTTLE = ['throttleCable', 'thumbThrottle', 'handlebars', 'carb', 'cylinder', 'engineMounts'];
const CLUTCH = ['clutchCover', 'beltCover', 'engineMounts', 'sump'];
const ROW_AT: Record<string, string[]> = { idle: ['carb', ...THROTTLE], mixture: ['carb', ...ENGINE], jet: ['carb', ...ENGINE], limiter: THROTTLE, revs: ENGINE, clutch: CLUTCH, tyres: ['wheel_fl'] };

export const YARD_JOBS: YardJob[] = [
  ...ROW_WAYS.map(([row, dir, kinds, label]) => ({ id: `row:${row}:${dir > 0 ? 'up' : 'down'}`, label, row, dir, kinds, quickAt: ROW_AT[row] })),
  { id: 'service', label: 'Service it', run: 'service', kinds: ['yardService'], quickAt: ENGINE },
  { id: 'plugChange', label: 'Change the spark plug', run: 'changePlug', kinds: ['plug'], quickAt: ENGINE },
  { id: 'bleed', label: 'Bleed the fuel at the lift pump', run: 'quickBleed', kinds: ['bleed'], quickAt: ['engineMounts', 'sump'] },
  { id: 'filter', label: 'Clean the air filter', run: 'quickFilter', kinds: ['filter'], quickAt: AIR },
  { id: 'puncture', label: 'Pump and patch the tyres', run: 'repair', kind: 'puncture', kinds: ['plugTyre', 'tyre'], quickAt: ['wheel_fl'] },
  { id: 'belt', label: 'Check the drive belt', run: 'repair', kind: 'belt', kinds: ['newBelt'], quickAt: CLUTCH },
  { id: 'cable', label: 'Oil the throttle cable', run: 'repair', kind: 'cable', kinds: ['cable'], quickAt: THROTTLE },
  { id: 'carb', label: 'Clean the carb', run: 'repair', kind: 'carb', kinds: ['carb'], quickAt: ['carb', ...AIR] },
  { id: 'mounts', label: 'Nip up the engine mounts', run: 'repair', kind: 'mounts', kinds: ['nipMounts'], quickAt: ['engineMounts', 'sump'] },
  { id: 'battery', label: 'Take the battery out, or put it back in', run: 'repair', kind: 'battery', kinds: ['chargeOff', 'chargeOn'], quickAt: ['battery', 'seat', 'bonnet', 'engineMounts'] },
  { id: 'terminals', label: 'Clean the battery terminals', run: 'repair', kind: 'terminals', kinds: ['cleanTerminals'], quickAt: ['battery', 'seat', 'bonnet', 'engineMounts'] },
  { id: 'chain', label: 'Put the chain back and oil it', run: 'repair', kind: 'chain', kinds: ['chain'], quickAt: ['chainGuard', 'engineMounts'] },
  { id: 'tap', label: 'Tap the starter with the spanner', run: 'repair', kind: 'tap', kinds: ['tapStarter'], quickAt: ['starterMotor', 'engineMounts', 'sump', 'cylinder'] },
  { id: 'drain', label: 'Pump out the tank and carb', run: 'drainFuel', kinds: ['pumpOut'], quickAt: ['tankCap', 'tankFiller', 'fuelTap', 'engineMounts'] },
  { id: 'water', label: 'Drain the water at the tap', run: 'drainWater', kinds: ['water'], quickAt: ['sedimentBowl', 'fuelTap', 'engineMounts'] },
  { id: 'strip', label: 'Strip it down', run: 'stripDown', kinds: ['stripDown'], quickAt: ['headNuts', ...ENGINE] },
  { id: 'silencer', label: 'Take the silencer off, or put it back on', run: 'toggleSilencer', kinds: ['silencerOff', 'silencerOn'], quickAt: ['silencer', 'exhaust', 'engineMounts'] },
  { id: 'reset', label: 'Put it back to stock', run: 'backToStock', kinds: [STOCK_KIND], quickAt: ['carb', ...THROTTLE] },
  { id: 'podAnalogue', label: 'Fit the analogue pod', run: 'startPod', args: ['fit', 'analogue'], kinds: ['podAnalogue'], quickAt: ['podMount', 'handlebars'] },
  { id: 'podDigital', label: 'Fit the digital pod', run: 'startPod', args: ['fit', 'digital'], kinds: ['podDigital'], quickAt: ['podMount', 'handlebars'] },
  { id: 'podOff', label: 'Take the pod off', run: 'startPod', args: ['off'], kinds: ['podOff'], quickAt: ['podMount', 'handlebars'] },
];

export const YARD_JOB_BY_ID: Record<string, YardJob | undefined> = Object.fromEntries(YARD_JOBS.map((j) => [j.id, j]));

/** The first of `names` that `has(name)` says the model names, or null. */
export function firstNode(names: readonly string[] | null | undefined, has: (name: string) => boolean): string | null {
  return (names ?? []).find((n) => has(n)) ?? null;
}

/**
 * The offers grouped by the part each starts on, in the table's order: [{ part, jobs }] from [{ part, job }], `part` a key the caller
 * understands (a job by hand's part key, or `quick:<node>`). Several jobs on one part (the idle screw's in and out) make one group, which
 * the game shows as a wheel.
 */
export function groupByPart<J>(offers: readonly { part: string, job: J }[]): { part: string, jobs: J[] }[] {
  const groups = new Map<string, { part: string, jobs: J[] }>();
  for (const o of offers) {
    let group = groups.get(o.part);
    if (!group) {
      group = { part: o.part, jobs: [] };
      groups.set(o.part, group);
    }
    group.jobs.push(o.job);
  }
  return [...groups.values()];
}
