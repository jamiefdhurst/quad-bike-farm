import { describe, it, expect, vi } from 'vitest';
import { use } from './helpers/fetched.js';
import { HandJob, HAND, JOB_SPECS, jobSpec, specProblems, DEFAULT_HAND_JOB_PARAMS } from '../src/workshop/handJob.ts';
import { BenchJob, DEFAULT_BENCH_PARAMS, finishJob } from '../src/workshop/benchJobs.ts';
import { ENGINE_YARD_KINDS } from '../src/workshop/engineYardSteps.ts';
import { canStick } from '../src/vehicle/stickyStarter.ts';
import { Workshop } from '../src/workshop/workshop.ts';
import { ToolKit } from '../src/items/toolKit.ts';

// The toolbox's engine jobs by hand (#1614): a service (the plug, the oil and the checks, a diesel's oil change), the engine mounts nipped
// up with a washer under the worst, the battery terminals scrubbed and greased, the starter tapped, and a nipped-up engine stripped down.

const DIESELS = ['hartley', 'yak', 'crag', 'vauclair'];
const TWO_STROKES = ['hornet', 'adder', 'asp', 'tz65', 't185', 'plover'];
const plenty = () => ({ count: () => 9, take: () => {}, has: () => true });
const job = (id, kind, spec = jobSpec(id, kind)) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, plenty()), spec);
const types = (events) => events.map((e) => e.type);
const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]);

/** Holds E for `seconds` in frames of 1/60 s, then lets go (unless `keep`); every event that came out. */
function hold(h, seconds, keep = false) {
  const out = [];
  for (let t = 0; t < seconds; t += 1 / 60) out.push(...h.update(1 / 60));
  if (!keep) out.push(...h.release());
  return out;
}

/** One step done right: the seat or bonnet as the step wants it, a hold let go inside its window; its events and `with@on`. */
function stepRight(h) {
  const a = h.act;
  if (a.opens !== undefined) return { out: h.cover(a.opens), used: `${a.with}@${a.on}` };
  const out = use(h, a.with === HAND ? null : a.with, a.on);
  if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
  return { out, used: `${a.with}@${a.on}` };
}
function doRight(h) {
  const out = [];
  const used = [];
  for (let guard = 0; h.step && guard < 40; guard++) {
    const r = stepRight(h);
    out.push(...r.out);
    used.push(r.used);
  }
  return { out, used };
}
/** Job `kind` on `id` done right up to (not including) step `step`. */
function upTo(id, kind, step) {
  const h = job(id, kind);
  for (let guard = 0; h.step && h.step.id !== step && guard < 40; guard++) stepRight(h);
  return h;
}
/** Holds the step's own tool on its part well past its window: what it said. */
function overdo(h) {
  const a = h.act;
  use(h, a.with === HAND ? null : a.with, a.on);
  return hold(h, 3);
}

describe('every vehicle with these jobs has them in its job spec (#1614)', () => {
  it('the service on every one with a plug or a diesel, the mounts on all, the terminals with a battery, the tap where it sticks, the strip on a two-stroke', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    for (const spec of ALL_SPECS) {
      const diesel = !!spec.engine.compressionIgnition;
      expect(!!jobSpec(spec.id, 'yardService'), `${spec.id} service`).toBe(true);
      expect(!!jobSpec(spec.id, 'yardService')?.steps.out, `${spec.id} service's plug`).toBe(!diesel);
      expect(!!jobSpec(spec.id, 'yardService')?.steps.drain, `${spec.id} service's drain plug`).toBe(diesel);
      expect(!!jobSpec(spec.id, 'nipMounts'), `${spec.id} mounts`).toBe(true);
      expect(!!jobSpec(spec.id, 'cleanTerminals'), `${spec.id} terminals`).toBe(!spec.engine.noStarter);
      expect(!!jobSpec(spec.id, 'tapStarter'), `${spec.id} tap`).toBe(canStick(spec.engine));
      expect(!!jobSpec(spec.id, 'stripDown'), `${spec.id} strip`).toBe(spec.engine.strokes === 2);
    }
    expect(having('stripDown').filter((id) => id !== 'rusty').sort()).toEqual([...TWO_STROKES].sort());
    expect(specProblems()).toEqual([]);
  });

  it("every part the jobs name is on the vehicle's model, or by a part it has", async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    const { poseSeat } = await import('../src/vehicle/underSeat.ts');
    for (const { id, model } of await buildAllModels()) {
      poseSeat(model, 1); // the quads' battery is under the seat, built the first time it comes off
      for (const kind of ENGINE_YARD_KINDS) {
        const spec = jobSpec(id, kind);
        if (!spec) continue;
        for (const a of Object.values(spec.steps)) {
          if (!a) continue;
          const p = spec.parts[a.on];
          // A marker by a part the model has (handJobHost.js nearMark); the Yak's engine and its mounts are built with its bay, under the bed.
          if (p.near) {
            if (id !== 'yak') expect(p.near.some((n) => model.getObjectByName(n)), `${id} ${kind} ${a.on} by ${p.near}`).toBe(true);
          } else if (id !== 'yak' || p.node !== 'engineMounts') expect(model.getObjectByName(p.node), `${id} ${kind} ${a.on}`).toBeTruthy();
        }
      }
    }
  });
});

describe('each job done by hand, on every vehicle that has it (#1614)', () => {
  it('is done to the end and clean', () => {
    for (const kind of ENGINE_YARD_KINDS) {
      for (const id of having(kind)) {
        const h = job(id, kind);
        const { out } = doRight(h);
        expect(types(out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
  });

  it('each uses its own tools on its own parts', () => {
    expect(doRight(job('farm300', 'yardService')).used).toEqual(['hand@plugCap', 'plugSpanner@plug', 'feelerGauge@plug', 'hand@plug', 'plugSpanner@plug', 'hand@dipstick']);
    expect(doRight(job('hornet', 'yardService')).used).toEqual(['hand@plugCap', 'plugSpanner@plug', 'feelerGauge@plug', 'hand@plug', 'plugSpanner@plug']); // a two-stroke: no dipstick
    // A car's four plugs in turn, its dipstick once at the end.
    const car = doRight(job('tor', 'yardService')).used;
    expect(car.filter((u) => u === 'feelerGauge@plug').length).toBe(4);
    expect(car.filter((u) => u === 'hand@dipstick')).toEqual(['hand@dipstick']);
    expect(car.at(-1)).toBe('hand@dipstick');
    for (const id of DIESELS) expect(doRight(job(id, 'yardService')).used, id).toEqual(['spanner13@drainPlug', 'spanner13@drainPlug', 'hand@oilFiller', 'hand@dipstick']);
    expect(doRight(job('hartley', 'nipMounts')).used).toEqual(['socketSet@engineMounts', 'hand@engineMounts', 'socketSet@engineMounts']);
    expect(doRight(job('farm300', 'cleanTerminals')).used).toEqual(['hand@seat', 'spanner10@blackTerminal', 'spanner10@redTerminal', 'wireBrush@battery', 'hand@battery', 'spanner10@redTerminal', 'spanner10@blackTerminal', 'hand@seat']);
    expect(doRight(job('tor', 'cleanTerminals')).used).toEqual(['hand@bonnet', 'spanner10@blackTerminal', 'spanner10@redTerminal', 'wireBrush@battery', 'hand@battery', 'spanner10@redTerminal', 'spanner10@blackTerminal', 'hand@bonnet']);
    expect(doRight(job('hartley', 'cleanTerminals')).used[0]).toBe('spanner10@blackTerminal'); // the tractor's is open to reach
    expect(doRight(job('griffin', 'tapStarter')).used).toEqual(['spanner13@starterMotor']);
    expect(doRight(job('hornet', 'stripDown')).used).toEqual(['socketSet@headNuts', 'hand@barrel', 'hand@piston', 'hand@barrel', 'socketSet@headNuts']);
    expect(jobSpec('crag', 'yardService').parts.drainPlug.fixing).toEqual({ size: 13, tool: 'spanner13' });
    expect(jobSpec('farm300', 'nipMounts').steps.washer.kit).toBe('washer');
    expect(jobSpec('griffin', 'yardService').hides).toEqual(jobSpec('griffin', 'plug').hides); // its engine cover comes off for the plugs
  });

  it('a wrong tool slips: the wrong spanner on a plug, a drain plug, a mount bolt, a terminal or a head nut; a screwdriver is no hammer', () => {
    const slips = (h, tool, part) => types(use(h, tool, part));
    expect(slips(upTo('farm300', 'yardService', 'out'), 'spanner13', 'plug')).toEqual(['slip']);
    for (const id of DIESELS) {
      const h = upTo(id, 'yardService', 'drain');
      expect(slips(h, 'spanner10', 'drainPlug'), id).toEqual(['slip']);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
    }
    for (const id of having('nipMounts')) expect(slips(job(id, 'nipMounts'), 'spanner13', 'engineMounts'), id).toEqual(['slip']);
    for (const id of having('cleanTerminals')) expect(slips(upTo(id, 'cleanTerminals', 'blackOff'), 'spanner13', 'blackTerminal'), id).toEqual(['slip']);
    for (const id of having('stripDown')) expect(slips(job(id, 'stripDown'), 'spanner13', 'headNuts'), id).toEqual(['slip']);
    expect(types(job('farm300', 'tapStarter').use('flatScrewdriver', 'starterMotor'))).toEqual(['wrongTool']);
    expect(types(upTo('farm300', 'yardService', 'gap').use('plugSpanner', 'plug'))).not.toContain('step');
  });

  it('too much force strips or is forced, in its own words, and the job is botched', () => {
    const strips = (id, kind, step, words) => {
      const h = upTo(id, kind, step);
      expect(types(overdo(h)), `${id} ${kind} ${step}`).toContain('stripped');
      expect(h.job.botched, `${id} ${kind}`).toBe(true);
      expect(h.strippedText, `${id} ${kind}`).toMatch(words);
    };
    for (const id of having('yardService').filter((v) => !DIESELS.includes(v))) strips(id, 'yardService', 'tight', /plug's thread has stripped/);
    for (const id of DIESELS) strips(id, 'yardService', 'plugIn', /drain plug's thread has stripped/);
    for (const id of having('nipMounts')) strips(id, 'nipMounts', 'nip', /mount bolt's thread has stripped/);
    for (const id of having('cleanTerminals')) strips(id, 'cleanTerminals', 'redOn', /terminal's thread has stripped/);
    for (const id of having('stripDown')) strips(id, 'stripDown', 'tight', /head stud's thread has stripped/);
    const forced = (id, kind, step) => overdo(upTo(id, kind, step)).find((e) => e.type === 'forced')?.text;
    expect(forced('farm300', 'yardService', 'gap')).toMatch(/gap up too far/);
    expect(forced('crag', 'yardService', 'fill')).toMatch(/Past the top mark/);
    expect(forced('farm300', 'tapStarter', 'tap')).toMatch(/dented the starter's case/);
  });

  it("a step out of order doesn't go", () => {
    const early = (h, tool, part) => use(h, tool, part).find((e) => e.type === 'early')?.text;
    expect(early(job('farm300', 'yardService'), 'plugSpanner', 'plug')).toBe('The cap is still on it');
    expect(early(upTo('farm300', 'yardService', 'gap'), null, 'plug')).toBe("Set the new plug's gap first");
    for (const id of DIESELS) expect(early(job(id, 'yardService'), null, 'oilFiller'), id).toBe('Do the drain plug up first');
    expect(early(job('tor', 'yardService'), null, 'dipstick')).toBe('Do all 4 plugs first');
    for (const id of having('nipMounts')) {
      const h = job(id, 'nipMounts');
      expect(early(h, null, 'engineMounts'), id).toBe('Slacken the mount bolts first');
      expect(h.step.id, id).toBe('slack'); // nothing went
    }
    expect(early(upTo('farm300', 'cleanTerminals', 'blackOff'), 'spanner10', 'redTerminal')).toBe('Undo the black terminal first: always the black first');
    expect(early(upTo('farm300', 'cleanTerminals', 'scrub'), 'spanner10', 'redTerminal')).toBe('Grease the posts first');
    expect(early(upTo('farm300', 'cleanTerminals', 'blackOff'), 'wireBrush', 'battery')).toBe('Undo both terminals first');
    expect(early(upTo('farm300', 'cleanTerminals', 'redOn'), 'spanner10', 'blackTerminal')).toBe('The red goes on before the black: the black is always last');
    for (const id of having('stripDown')) expect(early(job(id, 'stripDown'), null, 'piston'), id).toBe('Ease the barrel up first');
  });
});

describe('what each job leaves (#1614)', () => {
  const done = (id, kind) => {
    const h = job(id, kind);
    doRight(h);
    return h.job;
  };
  const stripped = (id, kind, step) => {
    const h = upTo(id, kind, step);
    overdo(h);
    doRight(h);
    return h.job;
  };

  it('a service clears the wear to its best; a diesel has its new oil, unless the drain plug stripped', () => {
    const engine = { wear: 0.6, silencerBlown: 0.2, fouling: 0.5, params: { baseRoughness: 0.4, runsOnDiesel: false } };
    expect(finishJob(done('farm300', 'yardService'), { engine, best: 0.1 })).toMatch(/^Serviced: a new plug/);
    expect(engine).toMatchObject({ wear: 0, silencerBlown: 0, fouling: 0, params: { baseRoughness: 0.1 } });
    const bad = { wear: 0.6, silencerBlown: 0, fouling: 0, params: { baseRoughness: 0.1 } };
    expect(finishJob(stripped('farm300', 'yardService', 'tight'), { engine: bad })).toMatch(/not seated right/);
    expect(bad.fouling).toBe(DEFAULT_BENCH_PARAMS.plugLeftFouling);
    const sump = { fill: vi.fn() };
    const diesel = { wear: 0.6, silencerBlown: 0, params: { baseRoughness: 0.2, runsOnDiesel: true } };
    expect(finishJob(done('crag', 'yardService'), { engine: diesel, sump })).toMatch(/new in to the mark/);
    expect(sump.fill).toHaveBeenCalledTimes(1);
    expect(finishJob(stripped('crag', 'yardService', 'plugIn'), { engine: diesel, sump })).toMatch(/drain plug weeps/);
    expect(sump.fill).toHaveBeenCalledTimes(1);
    expect(finishJob(stripped('crag', 'yardService', 'fill'), { engine: diesel, sump })).toMatch(/overfilled/);
  });

  it('the mounts and the terminals put right roughly or cleanly, or said sound; a stripped thread leaves them as they were', () => {
    const faults = { fix: vi.fn(() => true) };
    expect(finishJob(done('farm300', 'nipMounts'), { faults })).toMatch(/packed a washer under the worst/);
    expect(faults.fix).toHaveBeenLastCalledWith('mounts', { rough: true });
    expect(finishJob(done('farm300', 'cleanTerminals'), { faults })).toMatch(/smeared them with grease/);
    expect(faults.fix).toHaveBeenLastCalledWith('terminals', { rough: true });
    expect(finishJob(done('farm300', 'nipMounts'), { faults: { fix: () => false } })).toBe('Engine mounts look sound');
    const kept = { fix: vi.fn(() => true) };
    expect(finishJob(stripped('farm300', 'nipMounts', 'nip'), { faults: kept })).toMatch(/no better/);
    expect(finishJob(stripped('farm300', 'cleanTerminals', 'redOn'), { faults: kept })).toMatch(/no better/);
    expect(kept.fix).not.toHaveBeenCalled();
  });

  it('the tap taps the starter as the game does; a nipped-up engine is freed', () => {
    const tapStarter = vi.fn(() => true);
    expect(finishJob(done('farm300', 'tapStarter'), { tapStarter })).toBe('Gave the starter a tap with the spanner: it turns over now');
    expect(tapStarter).toHaveBeenCalledTimes(1);
    expect(finishJob(done('farm300', 'tapStarter'), { tapStarter: () => false })).toBe('Tapped the starter with the spanner: nothing was stuck');
    const engine = { freeSeized: vi.fn(() => true) };
    expect(finishJob(done('hornet', 'stripDown'), { engine })).toMatch(/freed it/);
    expect(engine.freeSeized).toHaveBeenCalled();
  });
});

describe("the toolbox's buttons start each job by hand in the yard (#1614)", () => {
  const host = (model = 'farm300', engine = {}) => {
    const toast = vi.fn();
    const kit = new ToolKit();
    for (const id of ['socketSet', 'spanner10', 'spanner13', 'wireBrush', 'feelerGauge', 'plugSpanner']) kit.put(id, 'box');
    const ws = Object.create(Workshop.prototype);
    ws.unit = { model, spec: {}, quad: { liftSeat: null, fuel: { params: {} }, faults: { started: {}, caps: {} } }, engine: { params: {}, wear: 0.5, silencerBlown: 0, scuff: 0, seized: false, ...engine } };
    ws.game = { spares: plenty(), hud: { toast }, companions: [], toolBoard: { kit, panelWhyNot: () => null } };
    ws.render = vi.fn();
    ws.close = vi.fn();
    ws.isServiced = () => false;
    const started = [];
    ws.game.bench = { params: DEFAULT_BENCH_PARAMS, say: vi.fn(), hand: { specFor: (u, kind) => jobSpec(u.model, kind), start: (u, j, spec, o) => started.push({ kind: j.kind, o }) } };
    return { ws, kit, toast, started };
  };

  it('Service it, the mounts, the terminals, the tap and Strip it down each start their job by hand', () => {
    const { ws, started } = host('hornet', { scuff: 0.4 });
    ws.service();
    ws.repair('mounts');
    ws.repair('terminals');
    ws.repair('tap');
    ws.stripDown();
    expect(started.map((s) => s.kind)).toEqual(['yardService', 'nipMounts', 'cleanTerminals', 'tapStarter', 'stripDown']);
    expect(started.every((s) => s.o.yard)).toBe(true);
    expect(ws.unit.engine.wear).toBe(0.5); // nothing changes until the job is done
  });

  it('a seized engine is refused for the bench, one with nothing nipped up said so, and a tool not in the box named', () => {
    const { ws, kit, toast, started } = host('hornet', { seized: true });
    ws.stripDown();
    ws.unit.engine.seized = false;
    ws.stripDown();
    ws.unit.engine.scuff = 0.3;
    kit.put('socketSet', 'board');
    ws.stripDown();
    expect(started).toEqual([]);
    expect(toast.mock.calls.map((c) => c[0])).toEqual([
      'It is seized solid: the barrel has to come off at the bench, and it wants a new piston and rings',
      'It turns over freely: there is nothing nipped up to strip down',
      'It wants the socket set: fetch it from the tool board and put it in the box',
    ]);
  });

  it('a service wants a plug for each of a car\'s four, and none for a diesel', () => {
    const { ws, toast, started } = host('tor');
    ws.game.spares = { ...plenty(), count: () => 2 };
    ws.service();
    expect(started).toEqual([]);
    expect(toast.mock.calls[0][0]).toMatch(/wants 4 new spark plugs/);
    const d = host('crag', { params: { runsOnDiesel: true } });
    d.ws.game.spares = { ...plenty(), count: () => 0 };
    d.ws.service();
    expect(d.started.map((s) => s.kind)).toEqual(['yardService']);
  });
});
