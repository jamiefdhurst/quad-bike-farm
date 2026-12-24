// The toolbox's engine jobs as jobs by hand (#1614): a service (the plug, the oil and the checks, a diesel's oil change), the engine mounts
// nipped up with a washer under the worst, the battery terminals scrubbed and greased, the starter motor tapped with a spanner and a
// nipped-up two-stroke stripped down and freed. Each is a bench job (benchJobs.js JOBS takes them) with its steps done by hand on the
// vehicle (handJob.js withEngineYard), started from the toolbox where the vehicle stands; the bench has its own fuller job for each (the
// full service, new mounts, the top end), so these are never on its menu. Kept apart from benchJobs.js, which takes the definitions and
// what each leaves.

import type { FinishedJob, JobDef, JobTarget } from './jobShapes.ts';

/** The jobs, in the order the toolbox's buttons list them. */
export const ENGINE_YARD_KINDS = ['yardService', 'nipMounts', 'cleanTerminals', 'tapStarter', 'stripDown'];

/** The toolbox's buttons that start each (workshop.ts repair's kinds): the fault's name to the job's. */
export const YARD_REPAIR_JOBS: Record<string, string | undefined> = { mounts: 'nipMounts', terminals: 'cleanTerminals', tap: 'tapStarter' };

/** The BenchJob definitions. A step a vehicle hasn't got is null in its spec and gone past (a diesel has no plug, a petrol one no drain). */
export const ENGINE_YARD_JOBS: Record<string, JobDef> = {
  yardService: {
    name: 'Service it',
    steps: [
      { id: 'lead', text: 'Pull the plug cap off', kind: 'press' },
      { id: 'out', text: 'Undo the old plug with the spanner', kind: 'hold', need: 0.9, tool: 'plug spanner' },
      { id: 'look', text: 'Look at the old plug', kind: 'press', inspect: true },
      { id: 'gap', text: "Set the new plug's gap with the feeler gauge: it should just drag", kind: 'hold', need: 0.5, limit: 1.2, tool: 'feeler gauge' },
      { id: 'fit', text: 'Screw a new plug from the shelf in by hand', kind: 'press', part: 'plug' },
      { id: 'tight', text: 'Nip it up with the spanner: snug, not tight', kind: 'hold', need: 0.6, limit: 1.3, tool: 'plug spanner' },
      // A diesel's service is its oil change (the toolbox's always was): the drain plug out into the tray, back in, new oil to the mark.
      { id: 'drain', text: 'Undo the drain plug and let the old oil out into the drain tray', kind: 'hold', need: 1, tool: 'spanner' },
      { id: 'plugIn', text: 'Drain plug back in: snug, not tight', kind: 'hold', need: 0.5, limit: 1.2, tool: 'spanner' },
      { id: 'fill', text: 'Pour the new oil in: stop at the top mark', kind: 'hold', need: 0.9, limit: 1.7 },
      { id: 'dip', text: 'Dip it: up to the mark and clean', kind: 'press' },
    ],
  },
  nipMounts: {
    name: 'Nip up the engine mounts',
    steps: [
      { id: 'slack', text: 'Slacken the mount bolts', kind: 'hold', need: 0.6, tool: 'socket set' },
      { id: 'washer', text: 'Pack a washer under the worst mount', kind: 'press' },
      { id: 'nip', text: 'Nip the bolts up: snug, not tight, or you crush the rubber', kind: 'hold', need: 0.6, limit: 1.3, tool: 'socket set' },
    ],
  },
  cleanTerminals: {
    name: 'Clean the battery terminals',
    steps: [
      { id: 'open', text: 'Lift the seat off', kind: 'press' },
      { id: 'blackOff', text: 'Undo the black terminal: always the black first', kind: 'hold', need: 0.5, tool: 'spanner' },
      { id: 'redOff', text: 'Undo the red terminal', kind: 'hold', need: 0.5, tool: 'spanner' },
      { id: 'scrub', text: 'Scrub the posts and clamps bright with the wire brush', kind: 'hold', need: 1, tool: 'wire brush' },
      { id: 'grease', text: 'Smear grease on the posts', kind: 'press' },
      { id: 'redOn', text: 'Red terminal on first: snug, not tight', kind: 'hold', need: 0.4, limit: 1, tool: 'spanner' },
      { id: 'blackOn', text: 'Black terminal on last: snug, not tight', kind: 'hold', need: 0.4, limit: 1, tool: 'spanner' },
      { id: 'close', text: 'Seat back on', kind: 'press' },
    ],
  },
  tapStarter: {
    name: 'Tap the starter with the spanner',
    steps: [{ id: 'tap', text: "Give the starter motor's body a sharp tap with the spanner: a tap, not a clout", kind: 'hold', need: 0.2, limit: 0.8, tool: 'spanner' }],
  },
  stripDown: {
    name: 'Strip it down',
    steps: [
      { id: 'head', text: 'Undo the head nuts and lift the head off', kind: 'hold', need: 1, tool: 'socket set' },
      { id: 'barrel', text: 'Ease the barrel up off the piston', kind: 'press' },
      { id: 'clean', text: 'Rub the scuffing off the piston and the bore with fine emery', kind: 'hold', need: 1.2 },
      { id: 'refit', text: 'Ease the barrel back down over the rings', kind: 'press' },
      { id: 'tight', text: 'Do the head nuts up evenly: snug, not tight', kind: 'hold', need: 0.6, limit: 1.3, tool: 'socket set' },
    ],
  },
};

/** The words the toolbox always said for the mounts and terminals, done or with nothing to do (they don't give a fault away). */
const MOUNTS_DONE = 'Nipped up the engine mount bolts and packed a washer under the worst: it shakes less, but the rubber is still perished';
const MOUNTS_SOUND = 'Engine mounts look sound';
const TERMINALS_DONE = 'Took the leads off, scrubbed the posts and clamps bright with the wire brush and smeared them with grease: clean';
const TERMINALS_CLEAN = 'Scrubbed the battery posts with the wire brush: they were clean already';

/**
 * What a finished job left (benchJobs.js finishJob), on `target` ({ engine, faults, sump, best, tapStarter }), in words. `best` is the
 * vehicle's own best roughness, which a service brings it back to; `tapStarter` taps its starter as the game does (game.stickyStarter.tap), the girls
 * watching to learn it, and says whether it was stuck. A stripped thread is said in its own words as it goes (handJob.js `strip`), and
 * leaves the job's fault: a plug not seated, a drain plug weeping the new oil, the mounts and the crust as they were.
 */
export function finishEngineYardJob(
  job: FinishedJob,
  { engine, faults, sump, best, tapStarter }: Partial<Pick<JobTarget, 'engine' | 'faults' | 'sump' | 'best' | 'tapStarter'>>,
  P: { plugLeftFouling: number },
): string {
  const stripped = job.flaws.some((f) => f.how === 'stripped' || f.how === 'rounded');
  const forced = job.flaws.some((f) => f.how === 'over');
  if (job.kind === 'yardService') {
    const diesel = !!engine?.params?.runsOnDiesel;
    if (engine) {
      engine.wear = 0;
      engine.silencerBlown = 0;
      if (best !== undefined && best !== null) engine.params.baseRoughness = Math.min(engine.params.baseRoughness, best);
      if (!diesel) engine.fouling = stripped || forced ? P.plugLeftFouling : 0;
    }
    if (diesel && !stripped) sump?.fill?.(); // a stripped drain plug weeps the new oil out again
    if (diesel) return stripped ? 'Serviced, but the drain plug weeps: the new oil runs out as fast as it goes in' : forced ? 'Serviced, but it is overfilled: it wants some draining back out' : 'Serviced: the old oil out and new in to the mark';
    if (stripped) return 'Serviced, but the new plug is not seated right';
    if (forced) return "Serviced, but the new plug's gap was closed up too far: it will not fire cleanly";
    return 'Serviced: a new plug, the oil checked, and it is running as sweet as it will';
  }
  if (job.kind === 'nipMounts') {
    if (stripped) return 'The mounts are no better: a bolt will not pull up';
    return faults?.fix?.('mounts', { rough: true }) ? MOUNTS_DONE : MOUNTS_SOUND;
  }
  if (job.kind === 'cleanTerminals') {
    if (stripped) return 'The terminals are no better: the clamp will not grip the post';
    return faults?.fix?.('terminals', { rough: true }) ? TERMINALS_DONE : TERMINALS_CLEAN;
  }
  if (job.kind === 'tapStarter') {
    const was = tapStarter ? tapStarter() : false;
    const dent = forced ? ", and dented its case hitting it that hard" : '';
    return was ? `Gave the starter a tap with the spanner: it turns over now${dent}` : `Tapped the starter with the spanner: nothing was stuck${dent}`;
  }
  if (job.kind === 'stripDown') {
    const freed = engine?.freeSeized?.() ?? false;
    if (stripped) return freed ? 'Freed it, but a head stud has stripped: the head will never pull down evenly' : 'Stripped it down, but a head stud has stripped';
    return freed ? 'Stripped it down and freed it: the scuffing is rubbed off. Top the oil up before it goes again' : 'Stripped it down: there was nothing nipped up';
  }
  return job.def.name;
}
