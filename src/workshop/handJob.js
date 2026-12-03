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
  pointsCover: { node: 'magnetoCover', name: 'magneto cover' }, // the old bike's (#1458): the round cover over its flywheel magneto
  points: { node: 'points', name: 'points' }, // the contact breaker under it, on the magneto's back plate
  // A wheel's (#1459): every vehicle's wheels are named wheel_fl, wheel_fr, wheel_rl and wheel_rr, so a wheel job's parts are on `WHEEL`,
  // the wheel it is on, and `at` says where on it (handJobHost.js puts each from the wheel's own size).
  wheel: { node: '@wheel', name: 'wheel', at: 'under' }, // jacked up from under it
  wheelNuts: { node: '@wheel', name: 'wheel nuts', at: 'hub' },
  axleNut: { node: '@wheel', name: 'axle nut', at: 'hub' }, // a bike's wheel comes off its spindle
  tyre: { node: '@wheel', name: 'tyre', at: 'tread', loose: true }, // `loose`: worked on the wheel lying on the floor once it is off
  valve: { node: '@wheel', name: 'tyre valve', at: 'rim', loose: true },
};

/** A wheel part's `node` until jobSpec says which wheel. */
export const WHEEL = '@wheel';

/** The plug's hex across the flats, in mm, by the kind of plug (#1458): the plug spanner in the box has an end for each. */
export const PLUG_HEXES = [16, 18, 21];

/** The plug job's steps by hand, the same on every vehicle: the cap off by hand, the plug spanner on the plug, the new one in by hand. */
const PLUG_STEPS = {
  lead: { with: HAND, on: 'plugCap', off: true }, // `off`: the part comes off (handJobHost.js moves it aside)
  out: { with: 'plugSpanner', on: 'plug', early: 'The cap is still on it' },
  look: { with: HAND, on: 'plug', auto: true }, // undone, it comes out in your fingers and you look at it
  fit: { with: HAND, on: 'plug', early: "A new plug won't go in with the old one still in" },
  tight: { with: 'plugSpanner', on: 'plug', early: 'There is no new plug in to nip up yet' },
};

/**
 * The wheel nut's size across the flats in mm by kind of vehicle (#1459), all on the socket set: the 10 and 13 mm spanners are too small
 * for any of them and slip. A bike's wheel comes off its spindle by one axle nut.
 */
export const WHEEL_NUT_SIZES = { quad: 17, mower: 17, utv: 19, car: 19, tractor: 27, bike: 22 };

/** Each wheel job's own words for doing it too hard (#1459): too much air, on every one of them. */
const TOO_HARD = {
  tyre: 'Pumped too hard: the new tube has split at its valve',
  newTyres: 'Pumped too hard: a bead has jumped the rim',
  bead: 'Too much air: the bead has blown past its seat',
  valveCore: 'Too much air from the compressor: the new core weeps',
  plugTyre: 'Pumped too hard: the tyre plug has blown back out of the hole',
};

/**
 * The wheel jobs' steps by hand (#1459), on the wheel the job is on, the same on every vehicle but for its nut (`wheelNuts`, or a bike's
 * `axleNut`). The jack, the plug kit's reamer and tyre plugs, and the compressor's air, bead sealer and valve core tool are fixtures,
 * worked with empty hands and named by `kit`. `off` takes the wheel off (it lies on the floor) and `back` puts it on again.
 */
export function wheelJobs(nut) {
  const jack = { with: HAND, on: 'wheel', kit: 'jack' };
  const off = { with: 'socketSet', on: nut, off: true, early: 'Jack it up before the wheel comes off' };
  const on = (early) => ({ with: 'socketSet', on: nut, back: true, early });
  const pump = (kind, early) => ({ with: 'footPump', on: 'valve', early, over: TOO_HARD[kind] });
  return {
    tyre: { jack, off, patch: { with: 'tyreLevers', on: 'tyre', early: 'Take the wheel off first' }, on: on('Put the new tube in first'), pump: pump('tyre', 'Put the wheel back on first') },
    newTyres: { jack, off, tyres: { with: 'tyreLevers', on: 'tyre', early: 'Take the wheel off first' }, on: on('Fit the new tyre first'), pump: pump('newTyres', 'Put the wheel back on first') },
    bead: {
      jack: { ...off, early: undefined },
      soap: { with: HAND, on: 'tyre', early: 'Take the wheel off first' },
      break: { with: 'tyreLevers', on: 'tyre', early: 'Take the wheel off first' },
      seal: { with: HAND, on: 'tyre', kit: 'bead sealer' },
      seat: { with: HAND, on: 'valve', kit: 'compressor', over: TOO_HARD.bead },
      on: on('Seat the bead first'),
    },
    valveCore: {
      spit: { with: HAND, on: 'valve' },
      down: { with: HAND, on: 'valve' },
      core: { with: HAND, on: 'valve', kit: 'valve core tool' },
      fill: { with: HAND, on: 'valve', kit: 'compressor', over: TOO_HARD.valveCore },
    },
    plugTyre: {
      find: { with: HAND, on: 'tyre' },
      ream: { with: HAND, on: 'tyre', kit: 'reamer' },
      strip: { with: HAND, on: 'tyre', kit: 'plug kit' },
      pump: pump('plugTyre', 'Plug the hole first'),
    },
  };
}

/** The wheel jobs (#1459): worked on one wheel, with no x-ray, nothing lifted off and no rounds. */
export const WHEEL_JOB_KINDS = ['tyre', 'newTyres', 'bead', 'valveCore', 'plugTyre'];

/** A vehicle's wheel parts (#1459): the wheel, its nut (sized for its kind) and its tyre and valve. */
function wheelParts(kind) {
  const nut = kind === 'bike' ? 'axleNut' : 'wheelNuts';
  return { wheel: { ...PARTS.wheel }, [nut]: { ...PARTS[nut], fixing: { size: WHEEL_NUT_SIZES[kind], tool: 'socketSet' } }, tyre: { ...PARTS.tyre }, valve: { ...PARTS.valve } };
}

/** `spec` with the wheel jobs added for a vehicle of `kind` (#1459). */
function withWheels(spec, kind) {
  const parts = wheelParts(kind);
  return { ...spec, kind, parts: { ...spec.parts, ...parts }, jobs: { ...spec.jobs, ...wheelJobs(parts.axleNut ? 'axleNut' : 'wheelNuts') } };
}

/** A quad's job spec (#1458): its plug where `where` says, a `size` mm hex, and the parts every quad's model names (quadModel.js, underSeat.js). */
function quadSpec(where, size, { shows = ['cylinderHead', 'cylinder'], fourStroke = true, battery = true, pull } = {}) {
  return {
    shows, // what the parts sit on, shown through the bodywork with them while you work (handJobHost.js)
    parts: {
      plugCap: { ...PARTS.plugCap, where, ...(pull ? { pull } : {}) }, // `pull`: where it is stood, pulled off, beside the hole (the quads' own when not given)
      plug: { ...PARTS.plug, where: `${where}, under its cap`, fixing: { size, tool: 'plugSpanner' } },
      drainPlug: { ...PARTS.drainPlug, where: 'under the crankcase' },
      ...(fourStroke ? { tappetCovers: { ...PARTS.tappetCovers, where: 'on the front of the cylinder head' } } : {}),
      ...(battery ? { batteryTerminals: { ...PARTS.batteryTerminals, where: 'on the battery, under the seat' } } : {}),
      airBoxClips: { ...PARTS.airBoxClips, where: 'on the air box lid, under the seat' },
    },
    jobs: { plug: PLUG_STEPS },
  };
}

const ORDINAL = ['first', 'second', 'third', 'fourth'];

/**
 * A car's job spec (#1458): four plugs in a row along its head, under the bonnet, done one after another (`rounds`: each round's plug cap
 * and plug, the named nodes engineBay.js gives them). `side` says where they are in words; `hides`, what lifts off while the job is on
 * (the Griffin's engine cover).
 */
function carSpec(side, size, hides = []) {
  const round = (i) => {
    const where = `the ${ORDINAL[i]} from the front, ${side}, under the bonnet`;
    return {
      plugCap: { ...PARTS.plugCap, node: `plugCap${i + 1}`, where }, // pulled off, it swings about its lead's joint (engineBay.js plugAndCap)
      plug: { ...PARTS.plug, node: `plugSeat${i + 1}`, where, fixing: { size, tool: 'plugSpanner' } },
    };
  };
  const rounds = [0, 1, 2, 3].map(round);
  return { shows: [], hides, parts: rounds[0], rounds, jobs: { plug: PLUG_STEPS } };
}

/**
 * Each converted vehicle's job spec, by spec id. `parts`: each part a step works on, the named node on the vehicle's model it is at
 * (quadModel.js), where it is in words for the guide, and the fixing it is if it is one (its size across the flats in mm, and the tool that
 * fits it). `shows`: the named nodes the parts sit on, drawn with them while the bodywork hides them. `jobs`: for each job by hand, its steps by the BenchJob step's id: what it is done `with` (a tool id or HAND) and `on` (a part),
 * `early`, what you're told when you try it before its turn, and `auto` for one that follows on from the step before by itself. A step the vehicle hasn't got (no cap on a plug that has none) is `null`,
 * and the job goes straight past it.
 */
const ENGINE_SPECS = {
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
    jobs: { plug: PLUG_STEPS },
  },
  // The other quads (#1458): each one's plug where quadModel.js puts its cap, and the hex of the kind of plug it takes: 18 mm on the bigger
  // four-strokes, 21 mm on the two-strokes' long-reach plugs, 16 mm on the small four-strokes like the Farm 300.
  bruin: quadSpec('on top of the cylinder head, under the tank', 18, { shows: ['cylinder'] }), // water-cooled: a squat head with no name of its own
  ursa: quadSpec('on the left of the cylinder head, under the tank', 16),
  rb300: quadSpec('on the left of the cylinder head, under the tank', 18),
  shepherd: quadSpec('on top of the cylinder head', 18, { shows: [], pull: [0.03, 0.004, 0] }), // the bikes' and the three-wheeler's engines are in the open
  clipper: quadSpec('on the back of the cylinder head, under the bonnet', 16, { battery: false, fourStroke: false }), // its cap swings off about its lead (mowerDetail.js) // the mower's head is under its bonnet, by your feet
  hornet: quadSpec('on the left of the cylinder head', 21, { fourStroke: false }),
  adder: quadSpec('on top of the cylinder head, under the tank', 21, { shows: ['cylinder'], fourStroke: false }),
  asp: quadSpec('on the left of the cylinder head', 21, { fourStroke: false, battery: false }),
  tz65: quadSpec('on top of the cylinder head', 21, { shows: [], fourStroke: false, pull: [0.026, 0.012, 0] }),
  t185: quadSpec('on the left of the cylinder head', 21, { shows: [], fourStroke: false, pull: [0.02, -0.045, 0.02] }),
  // The old bike: its plug upright in the top of the head, and its points under the round cover on the left of the crankcase.
  plover: {
    shows: [],
    parts: {
      plugCap: { ...PARTS.plugCap, where: 'on top of the cylinder head', pull: [0.032, 0.004, 0] }, // stood on the head beside the hole
      plug: { ...PARTS.plug, where: 'in the top of the cylinder head, under its cap', fixing: { size: 21, tool: 'plugSpanner' } },
      pointsCover: { ...PARTS.pointsCover, where: 'on the left of the crankcase', fixing: { screw: 'slotted', tool: 'flatScrewdriver' } }, // a cross-head cams out of them
      points: { ...PARTS.points, where: 'under the magneto cover, on the left of the crankcase' },
    },
    jobs: {
      plug: PLUG_STEPS,
      points: {
        cover: { with: 'flatScrewdriver', on: 'pointsCover', off: true },
        file: { with: 'pointsFile', on: 'points', early: 'The magneto cover is still on' },
        gap: { with: 'feelerGauge', on: 'points', early: 'Clean the contacts before you set the gap', over: "You forced the gauge and snapped a blade off it: the gap's opened too wide" },
        refit: { with: 'flatScrewdriver', on: 'pointsCover', back: true, early: 'Set the gap before the cover goes back' },
      },
    },
  },
  // The cars: their plugs in a row along the head. The Tor's are in the side of its head under the distributor's leads, the Finch's in the
  // front of its head, the Griffin's in the top of its head under the black engine cover, which lifts off while you change them.
  tor: carSpec('on the left of the head', 21),
  finch: carSpec('in the front of the head', 16),
  griffin: carSpec('in the top of the head', 16, ['engineCover']),
};

/** Every vehicle's kind, for its wheels (#1459): as its workshop manual has it (manual.js VEHICLE_BOOKS), the rusty quad a quad. */
export const VEHICLE_KINDS = {
  farm300: 'quad', bruin: 'quad', hornet: 'quad', rb300: 'quad', adder: 'quad', asp: 'quad', t185: 'quad', ursa: 'quad', rusty: 'quad',
  tz65: 'bike', shepherd: 'bike', plover: 'bike', clipper: 'mower', hartley: 'tractor', yak: 'utv',
  tor: 'car', crag: 'car', finch: 'car', griffin: 'car', vauclair: 'car',
};

/**
 * Each vehicle's job spec, by spec id: its engine's jobs (above) and its wheels' (#1459), which every vehicle has. A diesel, with no plug,
 * has only its wheels'.
 */
export const JOB_SPECS = Object.fromEntries(Object.entries(VEHICLE_KINDS).map(([id, kind]) => [id, withWheels(ENGINE_SPECS[id] ?? { shows: [], parts: {}, jobs: {} }, kind)]));

/**
 * The spec for doing job `kind` on vehicle `vehicleId` by hand, { parts, steps }, or null when that job runs in the menu as before. A wheel
 * job is on `wheel` (its node's name, wheel_fl when not given), said as `where` ("front left") in the guide (#1459).
 */
export function jobSpec(vehicleId, kind, { wheel = 'wheel_fl', where = null } = {}) {
  const v = JOB_SPECS[vehicleId];
  const steps = v?.jobs?.[kind];
  if (!steps) return null;
  if (!WHEEL_JOB_KINDS.includes(kind)) return { parts: v.parts, steps, shows: v.shows ?? [], hides: v.hides ?? [], rounds: v.rounds ?? null };
  const words = where ?? wheelWords([{ name: wheel }], 0);
  const on = (p) => ({ ...p, node: wheel, where: p.at === 'hub' ? `on the ${words} wheel's hub` : p.at === 'under' ? `the ${words}, from under the frame` : `on the ${words} wheel` });
  const parts = Object.fromEntries(Object.entries(v.parts).filter(([, p]) => p.node === WHEEL).map(([k, p]) => [k, on(p)]));
  return { parts, steps, shows: [], hides: [], rounds: null, wheel };
}

/**
 * Which wheel a wheel job is on (#1459), by its index in the vehicle's layout: the punctured one, the leaking bead's or the weeping valve's
 * wheel, the worn end's first; otherwise the first that can have a tyre fault (`faults.tyreWheels`).
 */
export function jobWheel(kind, faults = {}, tyres = null) {
  const first = faults.tyreWheels?.[0] ?? 0;
  if ((kind === 'tyre' || kind === 'plugTyre') && faults.tyre >= 0) return faults.tyre;
  if (kind === 'bead' && faults.wheelOf?.tyreLeak >= 0) return faults.wheelOf.tyreLeak;
  if (kind === 'valveCore' && faults.wheelOf?.valveCore >= 0) return faults.wheelOf.valveCore;
  if (kind === 'newTyres' && tyres?.axleWheels) return tyres.axleWheels(tyres.worstAxle)[0] ?? first;
  return first;
}

/**
 * Wheel `i` of `wheels` (a layout's: { name, x, front }) in words: "front left", or just "front" where it is the only wheel at that end
 * (a bike's, or the three-wheeler's front).
 */
export function wheelWords(wheels, i) {
  const w = wheels[i];
  const front = w.front ?? /_f/.test(w.name);
  const end = front ? 'front' : 'rear';
  const alone = wheels.filter((o) => !o.outrigger && (o.front ?? /_f/.test(o.name)) === front).length < 2 && wheels.length > 1;
  if (alone) return end;
  const left = w.x != null ? w.x >= 0 : /_.l$/.test(w.name);
  return `${end} ${left ? 'left' : 'right'}`;
}

/** Whether a screwdriver: one that goes in a screw's head, and so cams out of one it doesn't fit (#1458). */
export function isScrewdriver(id) {
  return TOOL_BY_ID[id]?.slots.includes('screwdriver') ?? false;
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
    this.round = 0; // which of a car's plugs (spec.rounds) the job is on
    this.skip([]);
  }

  /** How many times the job's steps are gone through: once, or once for each of a car's plugs. */
  get rounds() {
    return this.spec.rounds?.length ?? 1;
  }

  /** The parts as they are this round: a car's plug cap and plug are the round's own. */
  get parts() {
    return this.spec.rounds ? { ...this.spec.parts, ...this.spec.rounds[this.round] } : this.spec.parts;
  }

  /**
   * Goes past any steps this vehicle hasn't got, and does any that follow on by themselves (the old plug out in your fingers to look at:
   * only the first, on a car). A car's plug done with more to go starts the steps again on the next ('round', in place of 'done').
   */
  skip(events) {
    for (;;) {
      while (this.step && (this.spec.steps[this.step.id] === null || this.spec.steps[this.step.id].auto)) {
        const step = this.step;
        if (this.spec.steps[step.id] === null) this.job.advance(events);
        else {
          if (step.inspect && this.round === 0) events.push({ type: 'look', part: this.spec.steps[step.id].on });
          events.push(...this.job.press());
        }
      }
      const at = events.findIndex((e) => e.type === 'done');
      if (at < 0 || this.round >= this.rounds - 1) return events;
      events.splice(at, 1, { type: 'round', round: this.round + 1 });
      this.round++;
      this.job.done = false;
      this.job.index = 0;
      this.rounded = {};
    }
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
    const part = this.parts[act.on];
    return { text: step.text, part: act.on, node: part.node, name: part.name, where: part.where, with: act.with, tool: act.with === HAND ? null : TOOL_BY_ID[act.with].name, kit: act.kit ?? null };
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
      const fixing = this.parts[part]?.fixing;
      if (part === act.on && fixing && tool && isSpanner(tool) && step.kind === 'hold') {
        this.slipping = 1e-6;
        this.slipTool = tool;
        return [{ type: 'slip', tool, part }];
      }
      // The wrong screwdriver on a fixing's screws (the cross-head in the old bike's slotted ones): it cams out, and nothing turns.
      if (part === act.on && fixing && tool && isScrewdriver(tool) && isScrewdriver(fixing.tool)) return [{ type: 'slip', tool, part }];
      if (part === act.on && act.with !== HAND && !tool) return [{ type: 'needsTool', tool: act.with }];
      if (part === act.on && act.with !== HAND) return [{ type: 'wrongTool', tool: using, wants: act.with }];
      if (part === act.on) return [{ type: 'handsFull', tool }]; // a hand step with a tool in your hands: put it down first
      return [{ type: 'notHere', part }];
    }
    if (step.kind === 'press') {
      const events = this.job.press();
      if (step.inspect && this.round === 0 && events.some((e) => e.type === 'step')) events.unshift({ type: 'look', part });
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
    const events = this.job.update(dt).map((e) => (e.type === 'flaw' && e.how === 'over' ? this.over(e) : e));
    if (!this.job.holding) this.turning = null;
    return this.skip(events);
  }

  /**
   * Held past the window. On a fixing the thread strips: the flaw the BenchJob kept as 'over' is 'stripped' here. Anywhere else (the feeler
   * gauge in the points) it is forced, with the step's own words for what that did; the flaw stays 'over'.
   */
  over(e) {
    const act = this.spec.steps[e.step];
    if (!this.parts[act?.on]?.fixing) return { type: 'forced', step: e.step, text: act?.over ?? 'Too far' };
    return this.strip(e);
  }

  /** The thread stripped: the flaw is kept as 'stripped'. */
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
    for (const [key, p] of Object.entries(v.parts)) if (!PARTS[key] || (PARTS[key].node !== p.node && !(v.rounds && v.rounds[0][key])) || PARTS[key].name !== p.name) out.push(`${vid}: part ${key} isn't one of PARTS`);
    for (const r of v.rounds ?? []) for (const key of Object.keys(v.rounds[0])) if (!r[key]) out.push(`${vid}: a round has no ${key}`);
    for (const p of [v.parts.plug, ...(v.rounds ?? []).map((r) => r.plug)]) if (p && !PLUG_HEXES.includes(p.fixing?.size)) out.push(`${vid}: its plug's hex isn't one the plug spanner fits`);
    for (const [key, p] of Object.entries(v.parts)) if (p.fixing && !TOOL_BY_ID[p.fixing.tool]) out.push(`${vid}: ${key}'s fixing wants ${p.fixing.tool}, which isn't a tool`);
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
