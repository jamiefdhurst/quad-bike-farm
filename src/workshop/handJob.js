// Doing a job by hand (#220). A bench job's steps (benchJobs.js JOBS) are done with a tool, on a part of the vehicle, out of the menu: pull
// the plug cap off by hand, put the plug spanner on the plug and hold E to undo it. Each vehicle that has been converted carries a job spec:
// where each part is on its model, which fixings and sizes it uses, and for each job it has, what each step is done with and on. A job with
// no spec runs in the menu as it always has. Under the hand job is the same BenchJob, so its holds, windows, flaws and finishJob, the girls'
// bench help (#24) and the tests all drive the same steps. Pure logic: the game (handJobHost.js) says which tool is in your hands and which
// part you are looking at, and this says what happens.

import { BenchJob, JOBS } from './benchJobs.js';
import { TOOL_BY_ID, TOOL_IDS } from '../items/toolKit.js';

export const DEFAULT_HAND_JOB_PARAMS = {
  roundAfter: 0.6, // seconds a wrong spanner can be held on a fixing, slipping, before it rounds the hex off
  roundedSlow: 1.8, // how many times as long a rounded plug takes to undo with the right spanner
  jessWrongChance: 0.33, // how often Jess hands you the wrong tool when you ask her for one
};

export const HAND_JOB_PARAM_RANGES = {
  roundAfter: [0.1, 3, 0.05],
  roundedSlow: [1, 4, 0.1],
  jessWrongChance: [0, 1, 0.01],
};

/** `with` a step can name besides a tool's id: your bare hands (a cap, a new part screwed in by hand, an old part to look at). */
export const HAND = 'hand';

/**
 * The parts a job by hand works on (#222), by key: the named node a vehicle's model carries for it (quadModel.js, underSeat.js) and its
 * name in the glossary. A vehicle's spec takes the ones it has and says where they are on it; while a job is on you can point at any of
 * them, and the prompt names it, but only the parts the job's steps are on do anything.
 */
export const PARTS = {
  plugCap: { node: 'plugCap', name: 'plug cap' },
  plug: { node: 'plugSeat', name: 'spark plug' },
  drainPlug: { node: 'drainPlug', name: 'drain plug' },
  tappetCovers: { node: 'tappetCovers', name: 'tappet covers' },
  chainAdjuster: { node: 'chainAdjuster', name: 'chain adjuster' },
  batteryTerminals: { node: 'batteryTerminals', name: 'battery terminals' },
  airBoxClips: { node: 'airBoxClips', name: 'air box clips' },
};

/**
 * Each converted vehicle's job spec, by spec id. `parts`: each part a step works on, the named node on the vehicle's model it is at
 * (quadModel.js), where it is in words for the guide, and the fixing it is if it is one (its size across the flats in mm, and the tool that
 * fits it). `shows`: the named nodes the parts sit on, drawn with them while the bodywork hides them. `jobs`: for each job by hand, its steps by the BenchJob step's id: what it is done `with` (a tool id or HAND) and `on` (a part),
 * `early`, what you're told when you try it before its turn, and `auto` for one that follows on from the step before by itself. A step the vehicle hasn't got (no cap on a plug that has none) is `null`,
 * and the job goes straight past it.
 */
export const JOB_SPECS = {
  farm300: {
    shows: ['cylinderHead', 'cylinder'], // what the parts sit on, shown through the bodywork with them while you work (handJobHost.js)
    parts: {
      plugCap: { ...PARTS.plugCap, where: 'on the left of the cylinder head' },
      plug: { ...PARTS.plug, where: 'in the cylinder head, under its cap', fixing: { size: 16, tool: 'plugSpanner' } },
      drainPlug: { ...PARTS.drainPlug, where: 'under the crankcase' },
      tappetCovers: { ...PARTS.tappetCovers, where: 'on the front of the cylinder head' },
      batteryTerminals: { ...PARTS.batteryTerminals, where: 'on the battery, under the seat' },
      airBoxClips: { ...PARTS.airBoxClips, where: 'on the air box lid, under the seat' },
    },
    jobs: {
      plug: {
        lead: { with: HAND, on: 'plugCap' },
        out: { with: 'plugSpanner', on: 'plug', early: 'The cap is still on it' },
        look: { with: HAND, on: 'plug', auto: true }, // undone, it comes out in your fingers and you look at it
        fit: { with: HAND, on: 'plug', early: "A new plug won't go in with the old one still in" },
        tight: { with: 'plugSpanner', on: 'plug', early: 'There is no new plug in to nip up yet' },
      },
    },
  },
};

/** The spec for doing job `kind` on vehicle `vehicleId` by hand, { parts, steps }, or null when that job runs in the menu as before. */
export function jobSpec(vehicleId, kind) {
  const v = JOB_SPECS[vehicleId];
  const steps = v?.jobs?.[kind];
  return steps ? { parts: v.parts, steps, shows: v.shows ?? [] } : null;
}

/** Whether a spanner-like tool: one that goes on a fixing and turns it, and so slips on one it doesn't fit. */
export function isSpanner(id) {
  return TOOL_BY_ID[id]?.slots.some((s) => s === 'spanner' || s === 'plug spanner' || s === 'socket set') ?? false;
}

/**
 * A job done by hand: the BenchJob's steps, each done by using the right thing on the right part. `use(tool, part)` is E pressed on a part
 * with `tool` in your hands (null for none); `update(dt)` each frame E stays held; `release()` when it is let go. Each returns events: the
 * BenchJob's (step, flaw, done, noPart), and 'slip' (a wrong spanner), 'rounded' (held on slipping), 'stripped' (held past the window),
 * 'early' (a step out of turn, with its `text`), 'wrongTool' and 'needsTool' (with `tool`), 'look' (the look step: the game holds the
 * old part up).
 */
export class HandJob {
  constructor(job, spec, params = { ...DEFAULT_HAND_JOB_PARAMS }) {
    this.job = job instanceof BenchJob ? job : new BenchJob(job);
    this.spec = spec;
    this.p = params;
    this.slipping = 0; // seconds a wrong spanner has been held on, slipping (0 when it isn't)
    this.slipTool = null;
    this.rounded = {}; // part -> true once its hex has been rounded
    this.turning = null; // the tool turning a fixing while E is held, for the game to put its working end there
    this.skip([]);
  }

  /** Goes past any steps this vehicle hasn't got, and does any that follow on by themselves (the old plug out in your fingers to look at). */
  skip(events) {
    while (this.step && (this.spec.steps[this.step.id] === null || this.spec.steps[this.step.id].auto)) {
      const step = this.step;
      if (this.spec.steps[step.id] === null) this.job.advance(events);
      else {
        if (step.inspect) events.push({ type: 'look', part: this.spec.steps[step.id].on });
        events.push(...this.job.press());
      }
    }
    return events;
  }

  get kind() {
    return this.job.kind;
  }

  get done() {
    return this.job.done;
  }

  get step() {
    return this.job.step;
  }

  /** Whether any step of this job is on `part`: one it isn't is somewhere you can point, and nothing you do there does anything. */
  uses(part) {
    return Object.values(this.spec.steps).some((a) => a?.on === part);
  }

  /** The current step's spec: { with, on, early }. */
  get act() {
    return this.step ? this.spec.steps[this.step.id] : null;
  }

  get holding() {
    return this.job.holding || this.slipping > 0;
  }

  /** What the guide says now: the step's words, the part it is on (its name, its node on the model and where it is) and what it is done with. */
  guide() {
    const step = this.step;
    if (!step) return null;
    const act = this.act;
    const part = this.spec.parts[act.on];
    return { text: step.text, part: act.on, node: part.node, name: part.name, where: part.where, with: act.with, tool: act.with === HAND ? null : TOOL_BY_ID[act.with].name };
  }

  /** E pressed on `part` with `tool` in your hands (null when they are empty). */
  use(tool, part) {
    const step = this.step;
    if (!step) return [];
    if (!this.uses(part)) return []; // a part this job doesn't touch: a tool on it does nothing
    const act = this.act;
    const using = tool ?? HAND;
    if (part !== act.on || using !== act.with) {
      // A later step this would be: it's out of turn, and just doesn't go.
      const later = this.job.def.steps.slice(this.job.index + 1).find((s) => !this.spec.steps[s.id]?.auto && this.spec.steps[s.id]?.on === part && this.spec.steps[s.id]?.with === using);
      if (later) return [{ type: 'early', step: later.id, text: this.spec.steps[later.id].early ?? 'Not yet' }];
      // A spanner on the fixing this step turns, the wrong one: it slips.
      const fixing = this.spec.parts[part]?.fixing;
      if (part === act.on && fixing && tool && isSpanner(tool) && step.kind === 'hold') {
        this.slipping = 1e-6;
        this.slipTool = tool;
        return [{ type: 'slip', tool, part }];
      }
      if (part === act.on && act.with !== HAND && !tool) return [{ type: 'needsTool', tool: act.with }];
      if (part === act.on && act.with !== HAND) return [{ type: 'wrongTool', tool: using, wants: act.with }];
      if (part === act.on) return [{ type: 'handsFull', tool }]; // a hand step with a tool in your hands: put it down first
      return [{ type: 'notHere', part }];
    }
    if (step.kind === 'press') {
      const events = this.job.press();
      if (step.inspect && events.some((e) => e.type === 'step')) events.unshift({ type: 'look', part });
      return this.skip(events);
    }
    // The right tool on a fixing: it turns while E is held. A rounded hex takes longer to shift.
    this.job.startHold();
    this.turning = tool;
    if (this.rounded[part] && !this.job.limitSeconds) this.job.held = -this.job.needSeconds * (this.p.roundedSlow - 1);
    return [];
  }

  /** One frame of E held. True from `holding` says it is still going. */
  update(dt) {
    if (this.slipping > 0) {
      this.slipping += dt;
      if (this.slipping < this.p.roundAfter) return [];
      const part = this.act.on;
      this.slipping = 0;
      this.slipTool = null;
      this.rounded[part] = true;
      // The new plug's hex rounded doing it up is a flaw; the old one's only makes it harder to get out.
      if (this.job.limitSeconds) this.job.flaws.push({ step: this.step.id, how: 'rounded' });
      return [{ type: 'rounded', part }];
    }
    const events = this.job.update(dt).map((e) => (e.type === 'flaw' && e.how === 'over' ? this.strip(e) : e));
    if (!this.job.holding) this.turning = null;
    return this.skip(events);
  }

  /** Held past the window on a fixing: the thread strips. The flaw the BenchJob kept as 'over' is 'stripped' here. */
  strip(e) {
    const f = this.job.flaws.find((x) => x.step === e.step && x.how === 'over');
    if (f) f.how = 'stripped';
    return { type: 'stripped', step: e.step };
  }

  /** E let go. */
  release() {
    if (this.slipping > 0) {
      this.slipping = 0;
      this.slipTool = null;
      return [];
    }
    this.turning = null;
    return this.skip(this.job.releaseHold());
  }

  /** How it went: whether the thread was stripped, for the line at the end. */
  get stripped() {
    return this.job.flaws.some((f) => f.how === 'stripped');
  }
}

/**
 * The tool a girl hands you when you ask her for `wanted` (#220). `toHand` is the ids she could reach (the box, the board). Amy hands you
 * what you asked for; Jess, one time in `jessWrongChance`, another of them (a spanner for a spanner where there is one), for the laugh.
 * Null when what you asked for isn't to hand.
 */
export function handedTool(girl, wanted, toHand, rnd = Math.random, P = DEFAULT_HAND_JOB_PARAMS) {
  const hand = [...toHand].filter((id) => TOOL_IDS.includes(id));
  if (!hand.includes(wanted)) return null;
  if (girl !== 'jess' || rnd() >= P.jessWrongChance) return wanted;
  const others = hand.filter((id) => id !== wanted);
  if (!others.length) return wanted;
  const alike = others.filter((id) => isSpanner(id) === isSpanner(wanted));
  const from = alike.length ? alike : others;
  return from[Math.floor(rnd() * from.length) % from.length];
}

/** Every step of every spec'd job names a part its vehicle has and a tool that exists: for the tests. */
export function specProblems() {
  const out = [];
  for (const [vid, v] of Object.entries(JOB_SPECS)) {
    for (const [key, p] of Object.entries(v.parts)) if (!PARTS[key] || PARTS[key].node !== p.node || PARTS[key].name !== p.name) out.push(`${vid}: part ${key} isn't one of PARTS`);
    for (const [kind, steps] of Object.entries(v.jobs)) {
      const def = JOBS[kind];
      if (!def) {
        out.push(`${vid}: no job ${kind}`);
        continue;
      }
      for (const s of def.steps) {
        const a = steps[s.id];
        if (a === null) continue; // a step it hasn't got
        if (!a) out.push(`${vid} ${kind}: step ${s.id} has no spec`);
        else if (!v.parts[a.on]) out.push(`${vid} ${kind}: ${s.id} is on ${a.on}, which it hasn't got`);
        else if (a.with !== HAND && !TOOL_BY_ID[a.with]) out.push(`${vid} ${kind}: ${s.id} is done with ${a.with}, which isn't a tool`);
      }
    }
  }
  return out;
}
