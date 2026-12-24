import { Spares, DEFAULT_SPARES_PARAMS } from '../src/workshop/spares.ts';
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { use } from './helpers/fetched.js';
import { HandJob, HAND, JOB_SPECS, DEFAULT_HAND_JOB_PARAMS, HAND_JOB_PARAM_RANGES, jobSpec, specProblems } from '../src/workshop/handJob.ts';
import { YARD_JOB_BY_ID } from '../src/workshop/yardJobs.ts';
import { buildAllModels } from './helpers/vehicleModels.js';
import { yardGame } from './helpers/yardGame.js';
import { captureVehicle, restoreVehicle } from '../src/farm/farmState.ts';
import { EngineModel } from '../src/engine/engineModel.ts';
import { Faults } from '../src/vehicle/faults.ts';
import { FuelSystem } from '../src/vehicle/fuelSystem.ts';
import { Sump } from '../src/vehicle/sump.ts';
import { AirFilter } from '../src/vehicle/airFilter.ts';
import { QuirkSet } from '../src/vehicle/quirks.ts';
import { MotWear } from '../src/farm/mot.ts';
import { stream } from '../src/core/random.ts';
import { getTuningGroups, TUNE } from '../src/core/tuning.ts';
import { tuningTree } from '../src/console/gameTree.ts';
import { resolve } from '../src/console/shell.ts';
import { BenchJob, DEFAULT_BENCH_PARAMS, JOBS, finishJob } from '../src/workshop/benchJobs.ts';
import { TUNE_KINDS, TUNE_WAYS, TUNE_JOBS, TUNE_JOB_KINDS, STOCK_KIND, STOCK_ORDER, settingJob } from '../src/workshop/tuneSteps.ts';
import { Workshop, ROWS } from '../src/workshop/workshop.ts';
import { HandJobHost, TAP_DONE, OTHER_WAY_CHIP } from '../src/workshop/handJobHost.ts';
import { ToolKit } from '../src/items/toolKit.ts';
import { TyreSet } from '../src/vehicle/tyres.ts';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { DEFAULT_FUEL_PARAMS } from '../src/vehicle/fuelSystem.ts';
import { applyIdle } from '../src/vehicle/quadVariation.ts';
import { DEFAULT_TUNE_PARAMS } from '../src/vehicle/tuneUp.ts';
import * as THREE from 'three';

// The toolbox's adjustments on the parts themselves (#1470): each setting a job by hand for each way it goes, moved a click at a time on a
// `turn` step while E is held, and back to stock a setting at a time.

const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]).sort();
const types = (events) => events.map((e) => e.type);

/** A turner that moves `room` clicks and then is at the end of its travel ('stop', or `end`). */
const turner = (room = 2, end = 'stop') => ({ n: 0, click() { return this.n < room ? (this.n++, 'moved') : end; } });

/** Holds E on the step under way for `seconds` in frames of 1/60 s; every event. */
function hold(h, seconds) {
  const out = [];
  for (let t = 0; t < seconds && h.holding; t += 1 / 60) out.push(...h.update(1 / 60));
  return out;
}

/**
 * Does the job right, step by step, with each step's own tool on its own part: a press, a hold to its end (a window let go inside it),
 * and a turn held for `clicks` clicks and let go. Every event.
 */
function doRight(h, clicks = 2) {
  const out = [];
  for (let guard = 0; h.step && guard < 40; guard++) {
    const a = h.act;
    const s = h.step;
    out.push(...use(h, a.with === HAND ? null : a.with, a.on));
    if (!h.holding) continue;
    const P = h.job.params;
    if (s.kind === 'turn') out.push(...hold(h, clicks * s.each * P.holdScale + 0.02));
    else out.push(...hold(h, s.need * P.holdScale + 0.05));
    if (h.holding) out.push(...h.release());
    // A turn step waits to be told it is done (#2186): a tap of E.
    if (s.kind === 'turn' && h.step === s && h.job.waiting) {
      out.push(...use(h, a.with === HAND ? null : a.with, a.on));
      out.push(...h.release());
    }
  }
  return out;
}

const job = (id, kind, t = turner(), only = null) => {
  const h = new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS), jobSpec(id, kind, { only }));
  h.job.turner = t;
  return h;
};

describe('a tyre\'s stroke at its own pace (#2183)', () => {
  it('clicks a turn step as much quicker as its turner says, so a car\'s smaller stroke comes faster', () => {
    const clicksIn = (pace) => {
      const t = Object.assign(turner(100), { pace: () => pace });
      const h = job('farm300', 'tyresUp', t);
      for (let g = 0; g < 10 && !(h.step?.kind === 'turn' && h.holding); g++) use(h, h.act.with === HAND ? null : h.act.with, h.act.on);
      return hold(h, 1.5).filter((e) => e.type === 'click').length;
    };
    const one = clicksIn(1);
    expect(one).toBeGreaterThan(1);
    expect(clicksIn(0.5)).toBeGreaterThanOrEqual(2 * one - 1);
  });
});

describe('every vehicle with these jobs has them in its job spec (#1470)', () => {
  it('as the toolbox panel shows each setting: the idle and tyres on all, the mixture on a carb, the jet on a two-stroke, the stop and limiter on petrol', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    const { hasCarb } = await import('../src/vehicle/faults.ts');
    expect(specProblems()).toEqual([]);
    for (const spec of ALL_SPECS) {
      const e = spec.engine;
      const petrol = !e.runsOnDiesel;
      for (const kind of ['idleUp', 'idleDown', 'tyresUp', 'tyresDown', STOCK_KIND]) expect(!!jobSpec(spec.id, kind), `${spec.id} ${kind}`).toBe(true);
      for (const kind of ['leaner', 'richer']) expect(!!jobSpec(spec.id, kind), `${spec.id} ${kind}`).toBe(hasCarb(e) && petrol);
      for (const kind of ['jetBigger', 'jetSmaller']) expect(!!jobSpec(spec.id, kind), `${spec.id} ${kind}`).toBe(hasCarb(e) && e.strokes === 2);
      for (const kind of ['stopOut', 'stopIn', 'revsUp', 'revsDown']) expect(!!jobSpec(spec.id, kind), `${spec.id} ${kind}`).toBe(petrol);
    }
  });

  it('the clutch springs under the clutch cover on a manual clutch, on the drive pulley under the belt cover on a CVT, and none in a car or the tractor', () => {
    expect(having('clutchStiffer')).toEqual(having('clutch'));
    expect(having('clutchSofter')).toEqual(having('clutch'));
    expect(having('pulleyStiffer')).toEqual(having('newBelt'));
    expect(having('pulleySofter')).toEqual(having('newBelt'));
    for (const id of ['tor', 'crag', 'finch', 'griffin', 'vauclair', 'hartley']) expect(jobSpec(id, 'clutchStiffer') ?? jobSpec(id, 'pulleyStiffer'), id).toBeNull();
  });

  it('every part they work on is on its model, or by a part that is (the rev limiter by the plug lead)', async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    const { buildBedBay } = await import('../src/vehicle/yakBay.ts');
    for (const { id, model } of await buildAllModels()) {
      if (id === 'yak') buildBedBay(model.getObjectByName('bodyRoot')); // built the first time its bed tips, as the drive's test does
      for (const kind of TUNE_KINDS) {
        const spec = jobSpec(id, kind);
        if (!spec) continue;
        const valves = Object.keys(spec.parts).filter((k) => k.startsWith('valve_'));
        for (const [key, p] of Object.entries(spec.parts)) {
          if (key.startsWith('valve_')) continue; // a tyre job goes round the wheels it has (handJobHost.js tuneSpec)
          const found = p.near ? p.near.some((n) => model.getObjectByName(n)) : !!model.getObjectByName(p.node);
          expect(found, `${id} ${kind} ${key} (${p.node})`).toBe(true);
        }
        if (valves.length) expect(valves.filter((k) => model.getObjectByName(spec.parts[k].node)).length, `${id} ${kind} valves`).toBeGreaterThanOrEqual(kind === STOCK_KIND ? 1 : 2);
      }
    }
  });

  it('a tuning job has only its own parts, and the other jobs none of them (the idle screw shares the carb)', () => {
    expect(Object.keys(jobSpec('hornet', 'idleUp').parts)).toEqual(['idleScrew']);
    expect(Object.keys(jobSpec('hornet', 'jetBigger').parts).sort()).toEqual(['floatBowl', 'mainJet']);
    expect(Object.keys(jobSpec('crag', 'idleUp').parts)).toEqual(['pumpIdle']);
    for (const kind of ['carb', 'degum', 'cable']) expect(Object.values(jobSpec('hornet', kind).parts).some((p) => p.tune), kind).toBe(false);
  });

  it('every tuning job is a bench job, listed in the menu under Tuning, with a page in the manual', async () => {
    const { groupOf } = await import('../src/workshop/benchMenu.ts');
    const { MANUAL_KINDS } = await import('../src/workshop/manual.ts');
    for (const kind of TUNE_KINDS) {
      expect(JOBS[kind], kind).toBe(TUNE_JOBS[kind]);
      expect(groupOf(kind), kind).toBe('tuning');
      expect(MANUAL_KINDS, kind).toContain(settingJob(kind)); // one page for each setting, both ways in turning to it (#2186)
    }
  });
});

describe('each job done with its right tools on its right parts (#1470)', () => {
  it('on every vehicle that has it, the setting moving a click at a time while its turn step is held, and the job finishing clean', () => {
    let n = 0;
    for (const id of Object.keys(JOB_SPECS)) {
      for (const kind of TUNE_KINDS.filter((k) => k !== STOCK_KIND && JOB_SPECS[id].jobs[k])) {
        const h = job(id, kind, turner(99));
        const out = doRight(h, 2);
        expect(h.done, `${id} ${kind}`).toBe(true);
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
        const turns = JOBS[kind].steps.filter((s) => s.kind === 'turn').length;
        expect(types(out).filter((x) => x === 'click').length, `${id} ${kind}`).toBe(2 * turns);
        n++;
      }
    }
    expect(n).toBeGreaterThan(150);
  });

  it('the tools: a flat screwdriver on the carb\'s screws, the 10 mm on the stop\'s locknut, the cross-head on the float bowl, the compressor\'s line by hand on each valve', () => {
    expect(jobSpec('farm300', 'idleUp').steps.turn).toMatchObject({ with: 'flatScrewdriver', on: 'idleScrew' });
    expect(jobSpec('farm300', 'leaner').steps.turn).toMatchObject({ with: 'flatScrewdriver', on: 'mixtureScrew' });
    expect(jobSpec('hornet', 'jetBigger').steps).toMatchObject({ bowl: { with: 'crossScrewdriver', on: 'floatBowl' }, out: { with: 'flatScrewdriver', on: 'mainJet' }, turn: { with: HAND, on: 'mainJet' } });
    expect(jobSpec('farm300', 'stopOut').steps).toMatchObject({ nut: { with: 'spanner10', on: 'stopNut' }, turn: { with: 'flatScrewdriver', on: 'stopScrew' }, lock: { with: 'spanner10', on: 'stopNut' } });
    expect(jobSpec('farm300', 'revsUp').steps).toMatchObject({ unplug: { with: HAND, on: 'revLimiter' }, turn: { with: 'flatScrewdriver', on: 'revLimiter' } });
    expect(jobSpec('farm300', 'clutchStiffer').steps).toMatchObject({ cover: { with: 'spanner10', on: 'clutchCover' }, bolts: { with: 'spanner10', on: 'clutchSprings' }, turn: { with: HAND, on: 'clutchSprings' } });
    expect(jobSpec('bruin', 'pulleyStiffer').steps).toMatchObject({ cover: { with: 'socketSet', on: 'beltCover' }, bolts: { with: 'socketSet', on: 'pulleySprings' } });
    expect(jobSpec('tor', 'tyresUp').steps.fl).toMatchObject({ with: HAND, on: 'valve_fl', kit: 'compressor' });
  });

  it('a tyre job goes round only the wheels the vehicle has: a bike\'s two', () => {
    const t = turner(9);
    const h = job('plover', 'tyresUp', t, ['fl', 'rl']);
    const out = doRight(h, 1);
    expect(h.done).toBe(true);
    expect(types(out).filter((x) => x === 'click').length).toBe(2);
  });

  it('a tap on a turn step leaves the setting as it is', () => {
    const t = turner(5);
    const h = job('farm300', 'idleUp', t);
    use(h, 'flatScrewdriver', 'idleScrew');
    const out = h.release();
    expect(h.done).toBe(true);
    expect(t.n).toBe(0);
    expect(types(out)).toContain('done');
  });
});

describe('a wrong tool slips (#1470)', () => {
  it('the cross-head cams out of the idle, mixture and stop screws and the limiter\'s dial, and turns nothing', () => {
    for (const [kind, part, before] of [['idleUp', 'idleScrew', []], ['richer', 'mixtureScrew', []], ['revsUp', 'revLimiter', ['unplug']], ['stopOut', 'stopScrew', ['nut']]]) {
      const t = turner(5);
      const h = job('farm300', kind, t);
      for (const s of before) {
        const a = h.spec.steps[s];
        use(h, a.with === HAND ? null : a.with, a.on);
        hold(h, 1);
        if (h.holding) h.release();
      }
      expect(types(use(h, 'crossScrewdriver', part)), kind).toEqual(['slip']);
      expect(t.n, kind).toBe(0);
    }
  });

  it("the 13 mm spanner slips on the throttle stop's 10 mm locknut and rounds it held on", () => {
    const h = job('farm300', 'stopOut');
    expect(types(use(h, 'spanner13', 'stopNut'))).toEqual(['slip']);
    expect(types(hold(h, 1))).toContain('rounded');
  });

  it("the spanners slip on a CVT's spring bolts, which want the socket set", () => {
    const h = job('bruin', 'pulleyStiffer');
    use(h, 'socketSet', 'beltCover');
    hold(h, 1.2);
    expect(types(use(h, 'spanner10', 'pulleySprings'))).toEqual(['slip']);
  });
});

describe('too much force strips or snaps (#1470)', () => {
  it('a screw or a dial held on against the end of its travel is forced, in its own words, and the job botched', () => {
    for (const [kind, part, words] of [['idleUp', 'idleScrew', /slot has stripped/], ['leaner', 'mixtureScrew', /too hard for a needle/], ['stopOut', 'stopScrew', /slot has stripped/], ['revsUp', 'revLimiter', /snapped back/], ['tyresUp', 'valve_fl', /rated for/]]) {
      const h = job('farm300', kind, turner(1));
      for (let guard = 0; h.step?.kind !== 'turn' && guard < 5; guard++) {
        const a = h.act;
        use(h, a.with === HAND ? null : a.with, a.on);
        hold(h, 1.2);
        if (h.holding) h.release();
      }
      const a = h.act;
      use(h, a.with === HAND ? null : a.with, a.on);
      const out = hold(h, 5);
      expect(types(out), kind).toContain('against');
      const forced = out.find((e) => e.type === 'forced');
      expect(forced?.text, kind).toMatch(words);
      expect(h.job.botched, kind).toBe(true);
    }
  });

  it('let go at the end before it is forced, nothing is done', () => {
    const h = job('farm300', 'idleUp', turner(1));
    use(h, 'flatScrewdriver', 'idleScrew');
    hold(h, DEFAULT_BENCH_PARAMS.turnForce * 0.5 + 0.4);
    h.release();
    use(h, 'flatScrewdriver', 'idleScrew'); // let go, the job waits to be told it is done (#2186): a tap
    h.release();
    expect(h.done).toBe(true);
    expect(h.job.botched).toBe(false);
  });

  it('a jet or a spring there is no more of in the kit is just the end of it', () => {
    const h = job('hornet', 'jetBigger', turner(1, 'end'));
    const out = doRight(h, 4);
    expect(h.done).toBe(true);
    expect(h.job.botched).toBe(false);
    expect(types(out)).not.toContain('forced');
  });

  it("the stop's locknut, the jet and the spring bolts done up past the click strip", () => {
    for (const [id, kind, step] of [['farm300', 'stopOut', 'lock'], ['hornet', 'jetBigger', 'in'], ['farm300', 'clutchStiffer', 'tight']]) {
      const h = job(id, kind, turner(1, 'end'));
      for (let guard = 0; h.step?.id !== step && guard < 10; guard++) {
        const a = h.act;
        use(h, a.with === HAND ? null : a.with, a.on);
        if (h.holding) hold(h, (h.step.need ?? h.step.each) + 0.05);
        if (h.holding) h.release();
        if (h.job.waiting) (use(h, a.with === HAND ? null : a.with, a.on), h.release()); // the turn step waits to be told it is done (#2186): a tap
      }
      const a = h.act;
      use(h, a.with, a.on);
      expect(types(hold(h, 3)), kind).toContain('stripped');
      expect(h.strippedText, kind).toMatch(/stripped/);
    }
  });
});

describe('a step out of order does not go (#1470)', () => {
  it("the stop screw before its locknut, the jet before the bowl, the springs before the cover, the limiter's dial before its plug", () => {
    expect(job('farm300', 'stopOut').use('flatScrewdriver', 'stopScrew')).toEqual([{ type: 'early', step: 'turn', text: 'Undo the locknut first' }]);
    expect(job('hornet', 'jetBigger').use('flatScrewdriver', 'mainJet')).toEqual([{ type: 'early', step: 'out', text: 'The float bowl is still on' }]);
    expect(job('farm300', 'clutchStiffer').use('spanner10', 'clutchSprings')).toEqual([{ type: 'early', step: 'bolts', text: 'Take the cover off first' }]);
    expect(job('farm300', 'revsUp').use('flatScrewdriver', 'revLimiter')).toEqual([{ type: 'early', step: 'turn', text: 'Pull its plug apart first' }]);
    expect(job('farm300', 'tyresUp').use(null, 'valve_rr')).toEqual([{ type: 'early', step: 'rr', text: 'Do the tyres in turn, front left first' }]);
  });
});

// The toolbox's side (workshop.js): the setting a click moves, what the guide reads, and back to stock. A stand-in game round the real
// Workshop's methods, with a quad's params as the game sets them up (tuneUp.test.js) and a real tyre set.
function toolbox(spec = QUAD_SPECS.find((s) => s.id === 'hornet')) {
  const engine = { ...DEFAULT_ENGINE_PARAMS, ...spec.engine };
  const vehicle = { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle };
  applyIdle(engine, vehicle, spec.idleRange[0]);
  const tyres = new TyreSet();
  const unit = {
    id: spec.id,
    model: spec.id,
    label: spec.name,
    spec,
    engine: { params: engine, dayTemp: 12, dayDamp: 0.5, bore: 0 },
    smoke: { params: { warmDensity: 0.2 } },
    quad: { params: vehicle, fuel: { params: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel } }, tyres, faults: { started: {}, levels: {} }, physics: { applyParams: vi.fn() }, layout: { wheels: ['fl', 'fr', 'rl', 'rr'].map((w) => ({ name: `wheel_${w}` })) } },
  };
  const shelf = { n: { jet: 3 }, has(p) { return (this.n[p] ?? 0) > 0; }, take(p) { this.n[p]--; }, give(p) { this.n[p] = (this.n[p] ?? 0) + 1; }, count(p) { return this.n[p] ?? 0; } };
  const onTinker = vi.fn();
  const ws = Object.create(Workshop.prototype);
  Object.assign(ws, { params: { ...DEFAULT_TUNE_PARAMS }, quads: new Map(), unit: null, render: vi.fn() });
  ws.game = { spares: shelf, hud: { toast: vi.fn() }, companions: [{ voice: { onTinker } }], shed: null };
  ws.pressureWhyNot = () => null;
  const snap = () => JSON.stringify({ e: unit.engine.params, v: unit.quad.params, f: unit.quad.fuel.params, s: unit.smoke.params, psi: tyres.psi });
  return { ws, unit, shelf, onTinker, snap, tyres };
}

/** Clicks job `kind`'s setting `n` times through the toolbox's turner; what each click said. */
const clickOn = (ws, unit, kind, n, step = 'turn') => {
  const t = ws.turnerFor(unit, kind);
  return Array.from({ length: n }, () => t.click(step));
};

describe("the toolbox's turner (#1470)", () => {
  it('a new jet fetched into your hands is the one the first click off stock fits: off the shelf once, and nothing left out (#2189)', () => {
    const t = toolbox();
    const sp = new Spares({ ...DEFAULT_SPARES_PARAMS }, () => 0.5);
    t.ws.game.spares = sp;
    const had = sp.count('jet');
    expect(sp.toHand('jet', 1)).toBe(1);
    clickOn(t.ws, t.unit, 'jetBigger', 1);
    expect(sp.count('jet')).toBe(had - 1);
    expect(sp.out).toEqual([]);
  });

  it('moves each setting a click its way, says where it is for the guide, and stops at the end of its travel', () => {
    const { ws, unit } = toolbox();
    const idle = unit.engine.params.idleRpmWarm;
    expect(clickOn(ws, unit, 'idleUp', 2)).toEqual(['moved', 'moved']);
    expect(ws.quads.get(unit).settings.idle).toBe(idle + 2 * DEFAULT_TUNE_PARAMS.idleStep);
    expect(ws.turnerFor(unit, 'idleUp').reading('turn')).toMatch(/^Idle screw: [\d,]+ rpm, (in tolerance|[\d,]+ rpm (high|low))$/); // against the specifications (#2123)
    expect(clickOn(ws, unit, 'stopOut', DEFAULT_TUNE_PARAMS.limiterTurns + 1).at(-1)).toBe('stop');
    expect(ws.quads.get(unit).settings.limiter).toBe(DEFAULT_TUNE_PARAMS.limiterTurns);
    expect(clickOn(ws, unit, 'leaner', 9).at(-1)).toBe('stop');
    expect(ws.turnerFor(unit, 'leaner').reading('turn')).toBe(`Carb mixture: ${DEFAULT_TUNE_PARAMS.leanClicks} clicks lean`);
  });

  it('takes a jet off the shelf for the first size off stock, and says the end of the kit rather than forcing it', () => {
    const { ws, unit, shelf } = toolbox();
    clickOn(ws, unit, 'jetBigger', 1);
    expect(shelf.n.jet).toBe(2);
    expect(clickOn(ws, unit, 'jetBigger', 9).at(-1)).toBe('end');
  });

  it("airs one tyre at a time at its valve, the gauge reading that tyre, and stops at the most it's rated for", () => {
    const { ws, unit, tyres } = toolbox();
    const fl = tyres.psi[0];
    const rr = tyres.psi[3];
    clickOn(ws, unit, 'tyresUp', 2, 'fl');
    expect(tyres.psi[0]).toBeCloseTo(fl + 2 * tyres.P.pumpStep);
    expect(tyres.psi[3]).toBe(rr);
    expect(ws.turnerFor(unit, 'tyresUp').reading('fl')).toBe(`The gauge: ${tyres.psi[0].toFixed(1)} psi, 0.5 psi high`); // 5.0 against 3.5 to 4.5 (#2123)
    expect(clickOn(ws, unit, 'tyresUp', 99, 'fl').at(-1)).toBe('stop');
    expect(clickOn(ws, unit, 'tyresDown', 99, 'rr').at(-1)).toBe('end'); // let right down: no harm in going on
  });

  it("says what the job left and a girl reacts, as the panel's adjustments did", () => {
    const { ws, unit, onTinker } = toolbox();
    const t = ws.turnerFor(unit, 'stopOut');
    t.click('turn');
    expect(t.done({ botched: false })).toBe('Throttle stop (speed limiter): Out 1 turn');
    expect(onTinker).toHaveBeenLastCalledWith('limiter');
  });

  it('a tuning job finished at the bench says what its turner says', () => {
    const { ws, unit } = toolbox();
    const j = new BenchJob('idleUp', DEFAULT_BENCH_PARAMS);
    j.turner = ws.turnerFor(unit, 'idleUp');
    j.turner.click('turn');
    expect(finishJob(j, {}, DEFAULT_BENCH_PARAMS)).toMatch(/^Idle screw: [\d,]+ rpm$/);
  });
});

describe('back to stock by hand (#1470)', () => {
  it('has a step for each setting off stock, in turn, and puts every one back exactly from the snapshot', () => {
    for (const spec of QUAD_SPECS) {
      const { ws, unit, shelf, snap, tyres } = toolbox(spec);
      tyres.level(DEFAULT_TUNE_PARAMS.stockPsi); // the tyres as the stock setting has them, so the snapshot is their stock
      ws.entryFor(unit);
      const before = snap();
      const jets = shelf.n.jet;
      for (const kind of Object.keys(TUNE_WAYS)) if (jobSpec(spec.id, kind)) clickOn(ws, unit, kind, 2, TUNE_WAYS[kind].key === 'tyres' ? 'fr' : 'turn');
      clickOn(ws, unit, 'idleDown', 1);
      clickOn(ws, unit, 'stopIn', 1);
      clickOn(ws, unit, 'tyresUp', 3, 'rl');
      if (jobSpec(spec.id, 'jetBigger')) clickOn(ws, unit, 'jetBigger', 1);
      expect(snap(), spec.id).not.toBe(before);
      const off = ws.offStock(unit);
      expect(off, spec.id).toEqual(STOCK_ORDER.filter((k) => off.includes(k))); // in the order they are put back
      expect(off, spec.id).toContain('tyres');
      // The stock job's steps are those settings', each put back on its part as its step is done (handJobHost.js stepDone).
      const only = [...off, ...(off.includes('clutch') ? ['pulley'] : [])];
      const h = new HandJob(new BenchJob(STOCK_KIND, DEFAULT_BENCH_PARAMS), jobSpec(spec.id, STOCK_KIND, { only }));
      const done = [];
      for (let guard = 0; h.step && guard < 20; guard++) {
        const a = h.act;
        const id = h.step.id;
        use(h, a.with === HAND ? null : a.with, a.on);
        const out = hold(h, h.step.need + 0.05);
        if (out.some((e) => e.type === 'step' || e.type === 'done')) done.push(id);
      }
      expect(h.done, spec.id).toBe(true);
      for (const id of done) ws.resetOne(unit, id === 'pulley' ? 'clutch' : id);
      expect(snap(), spec.id).toBe(before);
      expect(ws.offStock(unit), spec.id).toEqual([]);
      expect(shelf.n.jet, spec.id).toBe(jets); // the jet that was in goes back on the shelf
    }
  });

  it('is not offered on a vehicle as it came', () => {
    const { ws, unit } = toolbox();
    ws.entryFor(unit);
    expect(ws.tuneWhyNot(unit, STOCK_KIND)).toBe('It is as it came already');
  });

  it('wants the compressor in reach for the tyres, or without it the foot pump to hand (#2121)', () => {
    const { ws, unit } = toolbox();
    ws.pressureWhyNot = () => 'No compressor';
    ws.game.toolBoard = { kit: new ToolKit() }; // the foot pump on its outline on the tool board
    ws.entryFor(unit);
    expect(ws.tuneWhyNot(unit, 'tyresUp')).toBe('The foot pump is on the tool board');
    expect(ws.tuneWhyNot(unit, 'idleUp')).toBeNull();
  });
});

describe('started from the toolbox panel and run by the hand job host (#1470)', () => {
  it("the panel's ← and → on a row start that way's job by hand, with only its tools wanted from the box", () => {
    const { ws, unit } = toolbox();
    const started = [];
    ws.unit = unit;
    ws.close = vi.fn();
    ws.game.bench = { params: DEFAULT_BENCH_PARAMS, say: vi.fn(), hand: { tuneSpec: (u, kind) => jobSpec(u.model, kind), start: (u, j, spec, o) => started.push({ j, spec, o }) } };
    const kit = new ToolKit();
    ws.game.toolBoard = { kit, panelWhyNot: () => null };
    ws.adjust('idle', 1);
    expect(started.at(-1)).toMatchObject({ j: { kind: 'idleUp' }, o: { yard: true } });
    expect(ws.close).toHaveBeenCalled();
    kit.put('crossScrewdriver', 'board');
    ws.adjust('jet', 1);
    expect(started.at(-1).j.kind).toBe('idleUp'); // the float bowl wants the cross-head, which isn't in the box
    expect(ws.game.hud.toast).toHaveBeenLastCalledWith('It wants the cross-head screwdriver: fetch it from the tool board and put it in the box', 3);
  });

  it('the host turns the setting while E is held on its part, reads it out under the crosshair, and finishes with what it left', () => {
    const { ws, unit } = toolbox();
    const model = new THREE.Group();
    const carb = new THREE.Object3D();
    carb.name = 'carb';
    model.add(carb);
    unit.quad.model = model;
    unit.quad.speed = 0;
    unit.quad.faults = {};
    unit.quad.position = new THREE.Vector3();
    const items = [];
    const game = { ...ws.game, workshop: ws, scene: new THREE.Scene(), interaction: { add: (i) => (items.push(i), i) }, audioHub: { useCue: vi.fn() }, player: { isRiding: false }, toolBoard: { kit: new ToolKit() }, notebook: { note: vi.fn() } };
    ws.game = game;
    const bench = { params: { ...DEFAULT_BENCH_PARAMS }, asIfOpen: (u, j, fn) => (fn(), null), handle: (events) => { if (events.some((e) => e.type === 'done')) game.said = finishJob(j(), {}, DEFAULT_BENCH_PARAMS); }, say: vi.fn(), clearPart: vi.fn(), held: null };
    const host = new HandJobHost(game, bench);
    const work = new BenchJob('idleUp', bench.params);
    const j = () => work;
    host.start(unit, work, host.tuneSpec(unit, 'idleUp'));
    expect(work.turner).not.toBeNull();
    game.toolBoard.kit.take?.('flatScrewdriver');
    game.toolBoard.kit.held = () => 'flatScrewdriver';
    const item = items.find((i) => i.target === host.proxies.idleScrew);
    expect(item.prompt()).toMatchObject({ hold: true }); // the turn step is a hold
    item.interact();
    for (let t = 0; t < 0.8; t += 1 / 60) item.hold(1 / 60);
    expect(host.status()).toMatch(/\nIdle screw: [\d,]+ rpm, (in tolerance|[\d,]+ rpm (high|low))$/); // against the specifications (#2123)
    expect(game.audioHub.useCue).toHaveBeenCalledWith('tap');
    host.use('idleScrew'); // (the release comes through the bench's update in the game)
    host.handle(host.hand.release());
    expect(ws.quads.get(unit).settings.idle).toBe(unit.spec.idleRange[0] + 2 * DEFAULT_TUNE_PARAMS.idleStep);
    expect(game.said).toMatch(/^Idle screw: /);
  });
});

describe('back to stock run by the hand job host (#1470)', () => {
  /** The host on `spec`'s quad, a stand-in model with its carb and throttle's end named, and the toolbox behind it. */
  function hosted(spec = QUAD_SPECS.find((s) => s.id === 'hornet')) {
    const t = toolbox(spec);
    const model = new THREE.Group();
    for (const n of ['carb', 'throttleCable', 'plugCap', 'clutchCover', 'clutchPlates', 'beltCover', 'driveBelt', 'floatBowl', 'wheel_fl']) {
      const o = new THREE.Object3D();
      o.name = n;
      model.add(o);
    }
    Object.assign(t.unit.quad, { model, speed: 0, faults: {}, position: new THREE.Vector3() });
    const items = [];
    const game = { ...t.ws.game, workshop: t.ws, scene: new THREE.Scene(), interaction: { add: (i) => (items.push(i), i) }, audioHub: { useCue: vi.fn() }, player: { isRiding: false }, toolBoard: { kit: new ToolKit() } };
    t.ws.game = game;
    const bench = { params: { ...DEFAULT_BENCH_PARAMS }, asIfOpen: (u, j, fn) => (fn(), null), handle: vi.fn(), say: vi.fn(), clearPart: vi.fn(), held: null };
    return { ...t, host: new HandJobHost(game, bench), game, items };
  }

  /** Each step of the job under way done with its own tool on its own part, through the host as E would. */
  function runThrough({ host, game, items }) {
    for (let guard = 0; host.hand && guard < 20; guard++) {
      const a = host.hand.act;
      game.toolBoard.kit.held = () => (a.with === HAND ? null : a.with);
      const item = items.find((i) => i.target === host.proxies[a.on]);
      item.interact();
      for (let s = 0; s < 1.5 && host.hand?.holding; s += 1 / 60) item.hold(1 / 60);
      if (host.hand?.holding) host.handle(host.hand.release());
    }
  }

  it('puts each setting back as its step is done, exactly from the snapshot', () => {
    const h = hosted();
    h.tyres.level(DEFAULT_TUNE_PARAMS.stockPsi);
    h.ws.entryFor(h.unit);
    const before = h.snap();
    clickOn(h.ws, h.unit, 'idleUp', 3);
    clickOn(h.ws, h.unit, 'stopOut', 2);
    clickOn(h.ws, h.unit, 'richer', 1);
    expect(h.snap()).not.toBe(before);
    const spec = h.host.tuneSpec(h.unit, STOCK_KIND);
    expect(Object.entries(spec.steps).filter(([, a]) => a).map(([id]) => id)).toEqual(['idle', 'mixture', 'limiter']);
    h.host.start(h.unit, new BenchJob(STOCK_KIND, DEFAULT_BENCH_PARAMS), spec);
    runThrough(h);
    expect(h.host.active).toBe(false);
    expect(h.snap()).toBe(before);
  });

  it("leaves a tyre that has gone down alone when the tyres weren't moved", () => {
    const h = hosted();
    h.tyres.level(DEFAULT_TUNE_PARAMS.stockPsi);
    h.ws.entryFor(h.unit);
    h.tyres.psi[2] = 1.5; // a slow puncture
    clickOn(h.ws, h.unit, 'idleUp', 1);
    h.host.start(h.unit, new BenchJob(STOCK_KIND, DEFAULT_BENCH_PARAMS), h.host.tuneSpec(h.unit, STOCK_KIND));
    runThrough(h);
    expect(h.tyres.psi[2]).toBe(1.5);
  });

  it("puts a car's or the tractor's clutch back at once, having no springs to get at, and starts no empty job for it", async () => {
    const { TOR_SPEC } = await import('../src/vehicle/quadSpecs.ts');
    const h = hosted(TOR_SPEC);
    h.ws.entryFor(h.unit);
    const before = h.snap();
    h.ws.apply({ ...h.ws.quads.get(h.unit).settings, clutch: 1 }, h.unit); // set on the panel's row, as there is no job by hand for it
    expect(h.ws.offStock(h.unit)).toEqual(['clutch']);
    expect(h.host.tuneSpec(h.unit, STOCK_KIND)).toBeNull();
    // With the idle moved too, the job has the idle's step, and the clutch goes back as it starts.
    clickOn(h.ws, h.unit, 'idleUp', 1);
    const spec = h.host.tuneSpec(h.unit, STOCK_KIND);
    h.host.start(h.unit, new BenchJob(STOCK_KIND, DEFAULT_BENCH_PARAMS), spec);
    expect(h.ws.offStock(h.unit)).toEqual(['idle']);
    runThrough(h);
    expect(h.snap()).toBe(before);
  });
});

describe('the foot pump on a tyre valve, with no toolbox, job or compressor (#2121)', () => {
  let farm300;
  beforeAll(async () => {
    [farm300] = await buildAllModels(['farm300']);
  });

  /** The Farm 300 on a farm with no compressor, the toolbox shut, you beside it; `pump` 'held', 'box' or 'board'. */
  const yard = ({ pump = 'held', box = false, compressor = false } = {}) => {
    const t = yardGame(farm300, { valves: true, compressor });
    t.game.toolBoard.standingOpen = box;
    if (pump === 'held') {
      t.kit.takeOut('footPump');
      t.game.handsFull = true; // a tool in your hands fills them (game.ts handsFull)
    } else t.kit.put('footPump', pump);
    t.pick.update(1);
    t.valves.update(1);
    return t;
  };
  const valveAt = (t, wheel) => {
    const i = t.valves.valves.findIndex((v) => v.wheel === wheel);
    return t.game.interaction.items.find((x) => x.target === t.valves.proxies[i]);
  };
  /** E held on the valve on `wheel` for `seconds` in frames of 1/60 s, as the game hands it on: to the valve, then to the job's own part. */
  const holdValve = (t, wheel, seconds) => {
    const host = t.game.bench.hand;
    const valve = valveAt(t, wheel);
    valve.interact();
    let s = 0;
    for (; s < seconds && !host.active; s += 1 / 60) valve.hold(1 / 60);
    const part = t.game.interaction.items.find((x) => x.target === host.proxies[`valve_${wheel}`]);
    let said = '';
    for (; s < seconds && host.hand?.holding; s += 1 / 60) {
      part.hold(1 / 60);
      said = host.status() ?? said;
    }
    if (host.hand?.holding) host.handle(host.hand.release());
    return said;
  };
  const P = DEFAULT_BENCH_PARAMS;
  const stroke = 0.3 * P.holdScale * DEFAULT_HAND_JOB_PARAMS.pumpSlow; // seconds a click of the foot pump takes

  it('the foot pump held on a soft tyre\'s valve raises it half a psi a click, a stroke at a time, the gauge read under the crosshair', () => {
    const t = yard();
    t.unit.quad.tyres.psi[0] = 2.5;
    expect(t.valves.unit).toBe(t.unit);
    const fl = valveAt(t, 'fl');
    expect(fl.isAvailable()).toBe(true);
    expect(fl.prompt()).toEqual({ action: 'Pump the front left tyre up (2.5 psi, 1.0 psi low)', hold: true, keys: [['G', 'Put the foot pump down']] }); // against 3.5 to 4.5 (#2123)
    expect(fl.feedback).toBe('hold');
    const said = holdValve(t, 'fl', t.valves.params.windUp + 2 * stroke + 0.1);
    expect(t.unit.quad.tyres.psi[0]).toBeCloseTo(3.5);
    expect(said).toContain("Pump the front left tyre up with the foot pump: let go at the pressure you want: the tyre valve, on the front left wheel's rim, with the foot pump");
    expect(said).toMatch(/\nThe gauge: 3\.\d psi, (in tolerance|0\.\d psi low)$/); // against the specifications (#2123)
    expect(t.game.audioHub.useCue).toHaveBeenCalledWith('pump');
    expect(t.game.bench.hand.active).toBe(false); // let go, the job is done
    expect(t.ws.offStock(t.unit)).toContain('tyres'); // counted as aired by hand, as the compressor's are
  });

  it('is four times slower than the compressor, by the tunable "Jobs by hand" pumpSlow', () => {
    const t = yard();
    t.unit.quad.tyres.psi[0] = 2;
    holdValve(t, 'fl', t.valves.params.windUp + stroke + 0.05);
    expect(t.unit.quad.tyres.psi[0]).toBeCloseTo(2.5); // one stroke
    t.game.bench.hand.params.pumpSlow = 1; // as quick as the compressor's line
    holdValve(t, 'fl', t.valves.params.windUp + stroke + 0.05);
    expect(t.unit.quad.tyres.psi[0]).toBeCloseTo(2.5 + 4 * 0.5);
    expect(HAND_JOB_PARAM_RANGES.pumpSlow).toEqual([1, 10, 0.5]);
    // In the Tune tab's "Jobs by hand" (items) and the console's tune.jobs-by-hand.pumpSlow, on the host's own params.
    const g = getTuningGroups().findLast((x) => x.name === 'Jobs by hand');
    expect(g.category).toBe(TUNE.items);
    const node = resolve(tuningTree(), 'jobs-by-hand.pumpSlow').node;
    node.set(6);
    expect(g.params.pumpSlow).toBe(6);
  });

  it('a tap lets nothing in: the wind-up comes first', () => {
    const t = yard();
    t.unit.quad.tyres.psi[0] = 2;
    holdValve(t, 'fl', t.valves.params.windUp - 0.05);
    expect(t.game.bench.hand.active).toBe(false);
    expect(t.unit.quad.tyres.psi[0]).toBe(2);
  });

  it('with empty hands lets it down a click at a time, a hiss each, with no compressor', () => {
    const t = yard({ pump: 'board' });
    t.unit.quad.tyres.psi[1] = 4;
    const fr = valveAt(t, 'fr');
    expect(fr.prompt()).toEqual({ action: 'Let the front right tyre down (4.0 psi, in tolerance)', hold: true, keys: [] }); // (#2123)
    holdValve(t, 'fr', t.valves.params.windUp + 2 * 0.3 * P.holdScale + 0.05);
    expect(t.unit.quad.tyres.psi[1]).toBeCloseTo(3);
    expect(t.game.audioHub.useCue).toHaveBeenCalledWith('hiss');
  });

  it("offers nothing with anything else in your hands, riding, by a moving vehicle, from afar or under a barn find's tarp", () => {
    const t = yard({ pump: 'board' });
    t.kit.takeOut('spanner10');
    t.game.handsFull = true;
    t.valves.update(1);
    expect(t.valves.unit).toBeNull();
    t.kit.put('spanner10', 'box');
    t.game.handsFull = false;
    t.unit.quad.speed = 3;
    t.valves.update(1);
    expect(t.valves.unit).toBeNull();
    t.unit.quad.speed = 0;
    t.game.player.isRiding = true;
    t.valves.update(1);
    expect(t.valves.unit).toBeNull();
    t.game.player.isRiding = false;
    t.valves.update(1);
    expect(t.valves.unit).toBe(t.unit);
    t.game.player.position.set(6, 0, 0);
    t.valves.update(1);
    expect(t.valves.unit).toBeNull();
    t.game.player.position.set(1.4, 0, 0.6);
    t.unit.barnFind = { tarpOff: false }; // a barn find still under its tarp
    t.valves.update(1);
    expect(t.valves.unit).toBeNull();
    t.unit.barnFind.tarpOff = true;
    t.valves.update(1);
    expect(t.valves.unit).toBe(t.unit);
  });

  it('with empty hands leaves the valves to the toolbox standing open by it, and with the foot pump takes them over', () => {
    const t = yard({ pump: 'board', box: true });
    expect(t.pick.unit).toBe(t.unit);
    expect(t.valves.unit).toBeNull();
    const u = yard({ pump: 'held', box: true });
    expect(u.valves.unit).toBe(u.unit);
    const pickValve = u.pick.groups.findIndex((g) => g.name === 'tyre valve');
    expect(u.game.interaction.items.find((x) => x.target === u.pick.proxies[pickValve]).isAvailable()).toBe(false);
  });

  it('held on past what the tyre is rated for, it is forced, in the compressor\'s words', () => {
    const t = yard();
    const max = t.unit.quad.tyres.P.maxPsi;
    t.unit.quad.tyres.psi[0] = max - 0.5;
    holdValve(t, 'fl', t.valves.params.windUp + 2 * stroke + P.turnForce * P.holdScale * DEFAULT_HAND_JOB_PARAMS.pumpSlow + 0.2);
    expect(t.unit.quad.tyres.psi[0]).toBeCloseTo(max);
    expect(t.game.hud.toast).toHaveBeenCalledWith('Too much air: the tyre was blown up past what it is rated for', 3);
  });

  it('a punctured tyre pumps up, saying it won\'t hold until it is mended, and how', () => {
    const t = yard();
    Object.assign(t.unit.quad.faults, { started: { puncture: true }, levels: { puncture: 0.5 }, caps: { puncture: 1 }, tyre: 2 });
    t.unit.quad.tyres.psi[2] = 2;
    t.valves.update(1);
    const rl = valveAt(t, 'rl');
    const flat = 2 * (1 - t.unit.quad.tyres.P.flatDrop * 0.5);
    const low = (3.5 - Number(flat.toFixed(1))).toFixed(1); // under the specifications' 3.5 to 4.5 (#2123)
    expect(rl.prompt()).toEqual({ action: `Pump the rear left tyre up (${flat.toFixed(1)} psi, ${low} psi low): it won't hold until the puncture is mended. Put the toolbox down by it first`, hold: true, keys: [['G', 'Put the foot pump down']] });
    expect(valveAt(t, 'fl').prompt().action).toBe('Pump the front left tyre up (4.0 psi, in tolerance)');
    holdValve(t, 'rl', t.valves.params.windUp + stroke + 0.05);
    expect(t.unit.quad.tyres.psi[2]).toBeCloseTo(2.5);
    t.game.toolBoard.standingOpen = true; // the box down open by it
    t.pick.update(1);
    expect(valveAt(t, 'rl').prompt().action).toMatch(/it won't hold until the puncture is mended\. Start "Pump and patch the tyres" on the tyre$/);
  });

  it('on a punctured tyre the gauge under the crosshair reads what its valve says, on the foot pump, the thumb and the compressor (Jamie, 23 December 2026)', () => {
    const figure = (text, re) => Number(needsMatch(text, re)[1]);
    const needsMatch = (text, re) => {
      const m = String(text).match(re);
      expect(m, `${re} in ${text}`).toBeTruthy();
      return m;
    };
    const punctured = (t) => {
      Object.assign(t.unit.quad.faults, { started: { puncture: true }, levels: { puncture: 0.5 }, caps: { puncture: 1 }, tyre: 2 });
      t.unit.quad.tyres.psi[2] = 3;
      t.valves.update(1);
      return figure(valveAt(t, 'rl').prompt().action, /\(([\d.]+) psi, [^)]*\)/); // and how it stands against the specifications (#2123)
    };
    const gauge = /The gauge: ([\d.]+) psi/;
    for (const pump of ['held', 'board']) { // the foot pump, then a thumb
      const t = yard({ pump });
      const said = punctured(t);
      expect(said).toBeLessThan(3); // the puncture's loss is off what the valve says
      expect(figure(holdValve(t, 'rl', t.valves.params.windUp + 0.05), gauge), pump).toBe(said); // E held, before a click moves it
      expect(t.unit.quad.tyres.psi[2], pump).toBe(3); // the tyre's own pressure, which the save keeps, is as it was
    }
    const c = yard({ pump: 'board', compressor: true }); // the compressor's line on the same valve
    const said = punctured(c);
    const host = c.game.bench.hand;
    host.start(c.unit, new BenchJob('tyresUp', DEFAULT_BENCH_PARAMS), host.tuneSpec(c.unit, 'tyresUp', { wheel: 'rl' }), { yard: true });
    expect(host.hand.act).toMatchObject({ kit: 'compressor', on: 'valve_rl' });
    expect(figure(host.status(), gauge)).toBe(said);
    host.use('valve_rl');
    for (let s = 0; s < 0.3 * P.holdScale + 0.05; s += 1 / 60) host.holdOn(1 / 60);
    expect(c.unit.quad.tyres.psi[2]).toBeCloseTo(3.5); // the line moves the raw pressure half a psi, as before
    host.handle(host.hand.release());
    host.use('valve_rl'); // let go, the job waits to be told it is done (#2186): a tap
    host.handle(host.hand.release());
    expect(c.game.hud.toast).toHaveBeenLastCalledWith(expect.stringMatching(new RegExp(`The tyres: 4\\.0, 4\\.0, ${figure(valveAt(c, 'rl').prompt().action, /\(([\d.]+) psi, [^)]*\)/).toFixed(1)}, 4\\.0 psi`)));
  });

  it("the toolbox's one tyre job starts by thumb with the foot pump on the tool board, and on the foot pump in the box or your hands (#2186: it was two jobs)", () => {
    const t = yard({ pump: 'board', box: true });
    const valves = t.pick.groups.find((g) => g.name === 'tyre valve');
    expect(valves.jobs.map((j) => j.id)).toEqual(['row:tyres:up']);
    expect(t.pick.prompt(valves).action).toMatch(/^Set the tyre pressures \(/);
    t.pick.use(valves); // a thumb on the valve: nothing to fetch to let air out
    const host = t.game.bench.hand;
    expect(host.hand.job.kind).toBe('tyresDown');
    expect(host.hand.act).toMatchObject({ with: HAND, on: 'valve_fl', vented: true });
    host.hand.job.reverse = true; // Shift held: pumping it up wants the foot pump, which is on the board
    expect(host.hand.act).toMatchObject({ with: 'footPump', on: 'valve_fl', pumped: true });
    for (const pump of ['box', 'held']) {
      const u = yard({ pump, box: true });
      u.ws.yardRun(u.unit, YARD_JOB_BY_ID['row:tyres:up']);
      expect(u.game.bench.hand.hand?.job.kind, pump).toBe('tyresUp');
      expect(u.game.bench.hand.hand.spec.steps.fl, pump).toMatchObject({ with: 'footPump', on: 'valve_fl', pumped: true, over: 'Too much air: the tyre was blown up past what it is rated for' });
    }
    const c = yard({ pump: 'board', box: true, compressor: true }); // the compressor's line in reach: on it, as before
    c.ws.yardRun(c.unit, YARD_JOB_BY_ID['row:tyres:up']);
    expect(c.game.bench.hand.hand.spec.steps.fl).toMatchObject({ with: HAND, kit: 'compressor' });
  });

  it('"Put it back to stock" brings a tyre aired by the pump back, on the foot pump', () => {
    const t = yard();
    t.unit.quad.tyres.level(DEFAULT_TUNE_PARAMS.stockPsi);
    holdValve(t, 'fl', t.valves.params.windUp + stroke + 0.05);
    expect(t.ws.offStock(t.unit)).toEqual(['tyres']);
    t.ws.yardRun(t.unit, YARD_JOB_BY_ID.reset);
    const host = t.game.bench.hand;
    expect(host.hand.act).toMatchObject({ with: 'footPump', on: 'valve_fl', pumped: true });
    host.use('valve_fl');
    for (let s = 0; s < 1.2 * P.holdScale * DEFAULT_HAND_JOB_PARAMS.pumpSlow + 0.1 && host.hand?.holding; s += 1 / 60) host.holdOn(1 / 60);
    expect(t.unit.quad.tyres.psi[0]).toBe(DEFAULT_TUNE_PARAMS.stockPsi);
    expect(t.ws.offStock(t.unit)).toEqual([]);
  });

  it('a tyre aired by the pump is kept by the save as one aired by the compressor is', () => {
    const saved = (u) => JSON.parse(JSON.stringify(captureVehicle(keptUnit(u.unit.quad.tyres))));
    const pumped = yard();
    holdValve(pumped, 'fl', pumped.valves.params.windUp + 2 * stroke + 0.1);
    const lined = yard({ pump: 'board', box: true, compressor: true });
    lined.ws.yardRun(lined.unit, YARD_JOB_BY_ID['row:tyres:up']);
    const host = lined.game.bench.hand;
    host.use('valve_fl');
    for (let s = 0; s < 2 * 0.3 * P.holdScale + 0.05; s += 1 / 60) host.holdOn(1 / 60);
    host.handle(host.hand.release());
    host.stop();
    expect(pumped.unit.quad.tyres.psi[0]).toBeCloseTo(DEFAULT_TUNE_PARAMS.stockPsi + 1);
    expect(saved(pumped).tyres).toEqual(saved(lined).tyres);
    const back = keptUnit(new TyreSet());
    restoreVehicle(back, saved(pumped));
    expect(back.quad.tyres.psi).toEqual(pumped.unit.quad.tyres.psi);
  });
});

describe("the tyre valves' targets are the open toolbox's, on every vehicle (#2121, #1878)", () => {
  let models;
  beforeAll(async () => {
    models = await buildAllModels();
  });

  /** Where each target is in the world, by wheel. */
  const spots = (proxies, wheels) => Object.fromEntries(wheels.map((w, i) => [w, proxies[i].getWorldPosition(new THREE.Vector3()).toArray().map((n) => n.toFixed(4))]));

  it('puts a target on each real wheel\'s valve exactly where the box puts its own, so the reach and overlap checks of the box\'s cover them', () => {
    let vehicles = 0;
    for (const v of models) {
      const box = yardGame(v);
      box.pick.update(1);
      const valveGroups = box.pick.groups.map((g, i) => [g, i]).filter(([g]) => g.part.startsWith('valve_'));
      const t = yardGame(v, { valves: true });
      t.kit.takeOut('footPump');
      t.game.handsFull = true;
      t.valves.update(1);
      expect(t.valves.valves.length, v.id).toBe(valveGroups.length);
      if (!valveGroups.length) continue;
      vehicles++;
      expect(spots(t.valves.proxies, t.valves.valves.map((x) => x.wheel)), v.id).toEqual(spots(valveGroups.map(([, i]) => box.pick.proxies[i]), valveGroups.map(([g]) => g.wheel)));
    }
    expect(vehicles).toBe(models.filter((v) => jobSpec(v.id, 'tyresUp')).length); // every vehicle with tyres to pump has its valves
  });
});

/** A vehicle as the farm save keeps it (kitYardJobs.test.js), with `tyres`. */
function keptUnit(tyres) {
  return {
    dealtIdle: 1450,
    engine: new EngineModel({ strokes: 4 }, { random: stream(1, 'test') }),
    quad: {
      model: { userData: {}, getObjectByName: () => null, traverse: () => {} },
      usage: { hours: 1, odoMiles: 1 },
      faults: new Faults(undefined, stream(1, 'test')),
      fuel: new FuelSystem({ tankCapacity: 10, bowlCapacity: 0.1, startLitres: 6, reserveLitres: 1 }),
      sump: new Sump({ level: 0.8 }),
      tyres,
      filter: new AirFilter(),
      quirks: new QuirkSet([], undefined, stream(1, 'test')),
      motWear: new MotWear(),
    },
    mud: { state: { body: 0, wheels: 0, wet: 0, washed: 0 } },
  };
}

describe('an adjustment by hand stays on until you say it is done (#2186)', () => {
  let farm300;
  beforeAll(async () => {
    [farm300] = await buildAllModels(['farm300']);
  });
  const P = DEFAULT_BENCH_PARAMS;
  const click = 0.35 * P.holdScale; // the idle screw's click

  /** The Farm 300 in the yard with "Set the idle" begun by hand from the open toolbox and the flat screwdriver in your hands. */
  const idleJob = () => {
    const t = yardGame(farm300);
    const host = t.game.bench.hand;
    t.ws.unit = t.unit;
    expect(t.ws.startTune('idleUp')).toBe(true);
    t.kit.takeOut('flatScrewdriver');
    const item = t.game.interaction.items.find((x) => x.target === host.proxies.idleScrew);
    const idle = () => t.ws.entryFor(t.unit).settings.idle;
    /** E held on the idle screw for `seconds`, then let go, as the bench's update lets go of it. */
    const holdE = (seconds) => {
      item.interact();
      for (let s = 0; s < seconds && host.hand?.holding; s += 1 / 60) item.hold(1 / 60);
      if (host.hand?.holding) host.handle(host.hand.release());
    };
    return { ...t, host, item, idle, holdE, stock: idle() };
  };

  it('E held on the idle screw for two clicks and let go: the job is still on, the idle two clicks up', () => {
    const { host, idle, holdE, stock } = idleJob();
    holdE(2 * click + 0.05);
    expect(host.hand).not.toBeNull();
    expect(host.hand.job.step.kind).toBe('turn');
    expect(idle()).toBe(stock + 2 * DEFAULT_TUNE_PARAMS.idleStep);
  });

  it('the console\'s byhand next turns it a click and says it is done, as a tap would, so it gets past the turn step', () => {
    const { host, idle, stock } = idleJob();
    host.debugStep();
    expect(idle()).toBe(stock + DEFAULT_TUNE_PARAMS.idleStep);
    expect(host.hand?.job.step?.kind ?? 'done').not.toBe('turn');
  });

  it('a tap is timed in real seconds: a hold as long as a tap in the foot pump\'s slowed time is not one', () => {
    const { host } = idleJob();
    const job = host.hand.job;
    const short = P.doneTap * P.holdScale * 0.6; // under a tap, and under a click
    job.startHold();
    job.slowBy = 4; // the seconds come in four times slow, as the foot pump's do: 0.6 of a tap is 2.4 taps of real time
    job.update(short);
    job.releaseHold();
    expect(job.step.kind).toBe('turn');
    job.startHold();
    job.slowBy = 1;
    job.update(short);
    job.releaseHold();
    expect(job.step?.kind ?? 'done').not.toBe('turn');
  });

  it('held again it carries on from there, Shift held with it turns it the other way, and the reading stays under the crosshair between', () => {
    const { host, item, idle, holdE, stock, game } = idleJob();
    const step = DEFAULT_TUNE_PARAMS.idleStep;
    holdE(2 * click + 0.05);
    expect(host.status()).toMatch(/\nIdle screw: [\d,]+ rpm, (in tolerance|[\d,]+ rpm (high|low))$/); // let go, it still reads (#2123)
    holdE(click + 0.05);
    expect(idle()).toBe(stock + 3 * step);
    expect(item.prompt().action).toMatch(/^Wind the idle screw in/);
    expect(item.prompt().keys).toEqual(expect.arrayContaining([['E', TAP_DONE], ['Shift', OTHER_WAY_CHIP]]));
    game.input.isDown = (code) => code === 'ShiftLeft';
    host.update(1 / 60); // the bench's update reads Shift
    expect(item.prompt().action).toMatch(/^Back the idle screw out/); // the same part, the other way
    holdE(2 * click + 0.05);
    expect(idle()).toBe(stock + step);
    expect(host.hand).not.toBeNull();
  });

  it('a tap of E says it is done: the job ends with the setting kept, and what it left is said', () => {
    const { host, idle, holdE, stock, game } = idleJob();
    holdE(2 * click + 0.05);
    holdE(0.05);
    expect(host.hand).toBeNull();
    expect(idle()).toBe(stock + 2 * DEFAULT_TUNE_PARAMS.idleStep);
    expect(game.hud.toast.mock.calls.flat().join('\n')).toMatch(/Idle screw: [\d,]+ rpm/);
  });

  it('B looking at the vehicle stops it with the setting where it was left', () => {
    const { host, idle, holdE, stock, game, unit } = idleJob();
    holdE(2 * click + 0.05);
    game.interaction.focused = { unit };
    game.input.wasPressed = (code) => code === 'KeyB';
    host.update(1 / 60);
    expect(host.hand).toBeNull();
    expect(game.hud.toast).toHaveBeenLastCalledWith('Bench work stopped');
    expect(idle()).toBe(stock + 2 * DEFAULT_TUNE_PARAMS.idleStep);
  });

  it('walking away from the vehicle ends it as done, the setting kept; stood by it, it stays on', () => {
    const { host, idle, holdE, stock, game } = idleJob();
    holdE(2 * click + 0.05);
    host.update(1 / 60);
    expect(host.hand).not.toBeNull();
    game.player.position.set(host.params.leaveDistance + 0.5, 0, 0);
    host.update(1 / 60);
    expect(host.hand).toBeNull();
    expect(idle()).toBe(stock + 2 * DEFAULT_TUNE_PARAMS.idleStep);
    expect(game.hud.toast.mock.calls.flat().join('\n')).toMatch(/Idle screw: [\d,]+ rpm/);
  });

  /** Does a job's steps right up to its turn step, each with its own tool on its own part. */
  const toTurn = (h) => {
    for (let guard = 0; h.step && h.step.kind !== 'turn' && guard < 20; guard++) {
      const a = h.act;
      use(h, a.with === HAND ? null : a.with, a.on);
      if (h.holding) hold(h, h.step.need * P.holdScale + 0.05);
      if (h.holding) h.release();
    }
  };
  /** E held on the turn step's part for `clicks` clicks and let go. */
  const turnFor = (h, clicks) => {
    const a = h.act;
    use(h, a.with === HAND ? null : a.with, a.on);
    hold(h, clicks * h.step.each * P.holdScale * (h.job.turner?.pace?.(h.step.id) ?? 1) + 0.02);
    if (h.holding) h.release();
  };

  it('for every setting of TUNE_WAYS: a hold let go leaves the job on, a second carries on, the other way is on the same part, and done keeps it', () => {
    const settings = [...new Set(Object.values(TUNE_WAYS).map((w) => w.key))];
    const done = new Set();
    for (const kind of TUNE_JOB_KINDS.filter((k) => k !== STOCK_KIND)) {
      const key = TUNE_WAYS[kind].key;
      const id = having(kind).find((v) => QUAD_SPECS.some((s) => s.id === v));
      const { ws, unit, tyres } = toolbox(QUAD_SPECS.find((s) => s.id === id));
      const h = new HandJob(new BenchJob(kind, P, ws.game.spares), jobSpec(id, kind));
      h.job.turner = ws.turnerFor(unit, kind);
      const read = () => (key === 'tyres' ? tyres.psi[0] : ws.entryFor(unit).settings[key]);
      toTurn(h);
      const was = read();
      const part = h.act.on;
      const words = h.guide().text;
      turnFor(h, 1);
      const one = read();
      expect(one, `${id} ${kind}: the first hold moves it`).not.toBe(was);
      expect(h.done, `${id} ${kind}`).toBe(false);
      expect(h.step.kind, `${id} ${kind}: let go, the job stays on its turn step`).toBe('turn');
      turnFor(h, 1);
      const two = read();
      expect(Math.sign(two - one), `${id} ${kind}: a second hold carries on its way`).toBe(Math.sign(one - was));
      h.job.reverse = true;
      expect(h.act.on, `${id} ${kind}: the other way on the same part`).toBe(part);
      expect(h.guide().text, `${id} ${kind}: the other way in its own words`).not.toBe(words);
      turnFor(h, 1);
      const back = read();
      expect(Math.sign(back - two), `${id} ${kind}: the other way`).toBe(-Math.sign(one - was));
      h.job.reverse = false;
      const at = h.job.index;
      const a = h.act;
      use(h, a.with === HAND ? null : a.with, a.on);
      h.release(); // a tap: done
      expect(h.done || h.job.index > at, `${id} ${kind}: done goes on`).toBe(true);
      expect(read(), `${id} ${kind}: done keeps it`).toBe(back);
      done.add(key);
    }
    expect([...done].sort()).toEqual(settings.sort());
  });
});

describe('an adjustment by hand says what each way does while it waits (#2211)', () => {
  /** A row's one job by hand (#2186), or undefined for a row with none. */
  const jobOf = (row) => TUNE_JOB_KINDS.find((k) => TUNE_WAYS[k]?.key === row.key);
  const vehicleFor = (kind) => having(kind).find((v) => QUAD_SPECS.some((s) => s.id === v));
  let models;
  beforeAll(async () => {
    const ids = [...new Set(ROWS.map(jobOf).filter(Boolean).map(vehicleFor))];
    models = Object.fromEntries((await buildAllModels(ids)).map((m) => [m.id, m]));
  });

  /**
   * `kind` begun by hand on a vehicle that has it, by the open toolbox in the yard, and done up to its turn step, which waits: the step's
   * own tool in your hands (and its new part, a jet or springs), looking at the part it turns. The host and that part's item.
   */
  const waiting = (kind) => {
    const t = yardGame(models[vehicleFor(kind)]);
    const host = t.game.bench.hand;
    host.start(t.unit, new BenchJob(kind, host.bench.params, t.game.spares), host.tuneSpec(t.unit, kind));
    const h = host.hand;
    for (let guard = 0; h.step && h.step.kind !== 'turn' && guard < 20; guard++) {
      const a = h.act;
      use(h, a.with === HAND ? null : a.with, a.on);
      if (h.holding) hold(h, h.step.need * h.job.params.holdScale + 0.05);
      if (h.holding) h.release();
    }
    const a = h.act;
    if (h.fits) t.game.spares.inHand = { ...h.fits };
    t.kit.held = () => (a.with === HAND ? null : a.with);
    const item = t.game.interaction.items.find((x) => x.target === host.proxies[a.on]);
    return { ...t, host, item };
  };

  it("the idle job by hand, waiting on its screw with E not held, carries the idle's line", () => {
    const { host, item } = waiting('idleUp');
    expect(host.hand.job.waiting).toBe(true);
    expect(item.prompt().note).toBe('In: a faster, steadier tickover. Out: a quieter, lazier one');
  });

  it('for every row of ROWS with a job by hand: the waiting prompt carries its line, a hold takes it away, and none with the steps on the card off', () => {
    const rows = ROWS.filter(jobOf);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const kind = jobOf(row);
      expect(row.ways, `${row.key}: a short line, under the prompt's width`).toMatch(/^.{10,72}$/);
      expect(row.ways, row.key).not.toMatch(/—/);
      expect(row.ways, `${row.key}: the full text stays the wheel's hint`).not.toBe(row.explain);
      const { host, item } = waiting(kind);
      expect(host.hand.job.waiting, `${row.key}: waits on its turn step`).toBe(true);
      const p = item.prompt();
      expect(p.note, `${row.key} (${kind}): the waiting prompt carries its line`).toBe(row.ways);
      expect(p.keys, `${row.key}: with the chips`).toEqual(expect.arrayContaining([['E', TAP_DONE], ['Shift', OTHER_WAY_CHIP]]));
      host.bench.manual = { guide: false };
      expect(item.prompt().note, `${row.key}: the steps on the card off`).toBeUndefined();
      host.bench.manual = { guide: true };
      item.interact();
      item.hold(1 / 60);
      expect(host.hand.holding, row.key).toBe(true);
      expect(item.prompt().note, `${row.key}: E held, the meter has its place`).toBeUndefined();
      host.handle(host.hand.release()); // a tap: done
      expect(item.prompt()?.note, `${row.key}: done, it goes`).toBeUndefined();
    }
  });
});
