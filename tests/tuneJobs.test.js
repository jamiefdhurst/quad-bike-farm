import { describe, it, expect, vi } from 'vitest';
import { HandJob, HAND, JOB_SPECS, jobSpec, specProblems } from '../src/workshop/handJob.js';
import { BenchJob, DEFAULT_BENCH_PARAMS, JOBS, finishJob } from '../src/workshop/benchJobs.js';
import { TUNE_KINDS, TUNE_WAYS, TUNE_JOBS, STOCK_KIND, STOCK_ORDER } from '../src/workshop/tuneSteps.js';
import { Workshop } from '../src/workshop/workshop.js';
import { HandJobHost } from '../src/workshop/handJobHost.js';
import { ToolKit } from '../src/items/toolKit.js';
import { TyreSet } from '../src/vehicle/tyres.js';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.js';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.js';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.js';
import { DEFAULT_FUEL_PARAMS } from '../src/vehicle/fuelSystem.js';
import { applyIdle } from '../src/vehicle/quadVariation.js';
import { DEFAULT_TUNE_PARAMS } from '../src/vehicle/tuneUp.js';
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
    out.push(...h.use(a.with === HAND ? null : a.with, a.on));
    if (!h.holding) continue;
    const P = h.job.params;
    if (s.kind === 'turn') out.push(...hold(h, clicks * s.each * P.holdScale + 0.02));
    else out.push(...hold(h, s.need * P.holdScale + 0.05));
    if (h.holding) out.push(...h.release());
  }
  return out;
}

const job = (id, kind, t = turner(), only = null) => {
  const h = new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS), jobSpec(id, kind, { only }));
  h.job.turner = t;
  return h;
};

describe('every vehicle with these jobs has them in its job spec (#1470)', () => {
  it('as the toolbox panel shows each setting: the idle and tyres on all, the mixture on a carb, the jet on a two-stroke, the stop and limiter on petrol', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    const { hasCarb } = await import('../src/vehicle/faults.js');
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
    const { buildBedBay } = await import('../src/vehicle/yakBay.js');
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
    const { groupOf } = await import('../src/workshop/benchMenu.js');
    const { MANUAL_KINDS } = await import('../src/workshop/manual.js');
    for (const kind of TUNE_KINDS) {
      expect(JOBS[kind], kind).toBe(TUNE_JOBS[kind]);
      expect(groupOf(kind), kind).toBe('tuning');
      expect(MANUAL_KINDS, kind).toContain(kind);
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
    h.use('flatScrewdriver', 'idleScrew');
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
        h.use(a.with === HAND ? null : a.with, a.on);
        hold(h, 1);
        if (h.holding) h.release();
      }
      expect(types(h.use('crossScrewdriver', part)), kind).toEqual(['slip']);
      expect(t.n, kind).toBe(0);
    }
  });

  it("the 13 mm spanner slips on the throttle stop's 10 mm locknut and rounds it held on", () => {
    const h = job('farm300', 'stopOut');
    expect(types(h.use('spanner13', 'stopNut'))).toEqual(['slip']);
    expect(types(hold(h, 1))).toContain('rounded');
  });

  it("the spanners slip on a CVT's spring bolts, which want the socket set", () => {
    const h = job('bruin', 'pulleyStiffer');
    h.use('socketSet', 'beltCover');
    hold(h, 1.2);
    expect(types(h.use('spanner10', 'pulleySprings'))).toEqual(['slip']);
  });
});

describe('too much force strips or snaps (#1470)', () => {
  it('a screw or a dial held on against the end of its travel is forced, in its own words, and the job botched', () => {
    for (const [kind, part, words] of [['idleUp', 'idleScrew', /slot has stripped/], ['leaner', 'mixtureScrew', /too hard for a needle/], ['stopOut', 'stopScrew', /slot has stripped/], ['revsUp', 'revLimiter', /snapped back/], ['tyresUp', 'valve_fl', /rated for/]]) {
      const h = job('farm300', kind, turner(1));
      for (let guard = 0; h.step?.kind !== 'turn' && guard < 5; guard++) {
        const a = h.act;
        h.use(a.with === HAND ? null : a.with, a.on);
        hold(h, 1.2);
        if (h.holding) h.release();
      }
      const a = h.act;
      h.use(a.with === HAND ? null : a.with, a.on);
      const out = hold(h, 5);
      expect(types(out), kind).toContain('against');
      const forced = out.find((e) => e.type === 'forced');
      expect(forced?.text, kind).toMatch(words);
      expect(h.job.botched, kind).toBe(true);
    }
  });

  it('let go at the end before it is forced, nothing is done', () => {
    const h = job('farm300', 'idleUp', turner(1));
    h.use('flatScrewdriver', 'idleScrew');
    hold(h, DEFAULT_BENCH_PARAMS.turnForce * 0.5 + 0.4);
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
        h.use(a.with === HAND ? null : a.with, a.on);
        if (h.holding) hold(h, (h.step.need ?? h.step.each) + 0.05);
        if (h.holding) h.release();
      }
      const a = h.act;
      h.use(a.with, a.on);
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
    quad: { params: vehicle, fuel: { params: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel } }, tyres, physics: { applyParams: vi.fn() }, layout: { wheels: ['fl', 'fr', 'rl', 'rr'].map((w) => ({ name: `wheel_${w}` })) } },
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
  it('moves each setting a click its way, says where it is for the guide, and stops at the end of its travel', () => {
    const { ws, unit } = toolbox();
    const idle = unit.engine.params.idleRpmWarm;
    expect(clickOn(ws, unit, 'idleUp', 2)).toEqual(['moved', 'moved']);
    expect(ws.quads.get(unit).settings.idle).toBe(idle + 2 * DEFAULT_TUNE_PARAMS.idleStep);
    expect(ws.turnerFor(unit, 'idleUp').reading('turn')).toMatch(/^Idle screw: [\d,]+ rpm$/);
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
    expect(ws.turnerFor(unit, 'tyresUp').reading('fl')).toBe(`The gauge: ${tyres.psi[0].toFixed(1)} psi`);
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
        h.use(a.with === HAND ? null : a.with, a.on);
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

  it('wants the compressor in reach for the tyres', () => {
    const { ws, unit } = toolbox();
    ws.pressureWhyNot = () => 'No compressor';
    ws.entryFor(unit);
    expect(ws.tuneWhyNot(unit, 'tyresUp')).toBe('No compressor');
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
    expect(host.status()).toMatch(/\nIdle screw: [\d,]+ rpm$/);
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
    const { TOR_SPEC } = await import('../src/vehicle/quadSpecs.js');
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
