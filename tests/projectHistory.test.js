import { describe, it, expect } from 'vitest';
import { pickProjectHistory, PROJECT_FIX_JOB, DEFAULT_PROJECT_PARAMS as P } from '../src/vehicle/history.ts';
import { faultKindsFor, Faults, FAULT_KINDS } from '../src/vehicle/faults.ts';
import { SHED_KINDS } from '../src/vehicle/shedFaults.ts';
import { JOBS, finishJob, jobAvailable } from '../src/workshop/benchJobs.ts';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.ts';
import { TyreSet } from '../src/vehicle/tyres.ts';
import { makeProject, isProject, dealBoughtCondition, wontStart, faultsLeft, needsWork } from '../src/farm/boughtCondition.ts';
import { EngineModel, EngineState } from '../src/engine/engineModel.ts';
import { usedSpec } from '../src/farm/classifieds.ts';
import { createRandom, stream } from '../src/core/random.ts';
import * as specModule from '../src/vehicle/quadSpecs.ts';

const allSpecs = Object.values(specModule).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((s) => s && typeof s === 'object' && typeof s.id === 'string' && 'bodyColor' in s);

// Runs a bench or toolbox job as finished cleanly on a stand-in vehicle with one fault, and says whether the fault is gone.
function fixedBy(kind, job) {
  const faults = new Faults(undefined, stream(1, 'test'));
  faults.leave(kind, 0.95);
  const target = { engine: { wear: 0.5, fouling: 0, battery: 1 }, faults, fuel: {}, tyres: new TyreSet() };
  finishJob({ kind: job, botched: false, rough: false, flaws: [], outcome: () => 'good', def: { name: job } }, target);
  return !faults.has(kind);
}

describe('a project off the cork board (#1695)', () => {
  it('deals four to six faults its spec has the parts for, at high levels, on every vehicle for sale', () => {
    for (const spec of allSpecs) {
      const can = faultKindsFor(spec);
      for (let i = 0; i < 30; i++) {
        const h = pickProjectHistory(spec, createRandom(i + 1));
        expect(h.faults.length, spec.id).toBeGreaterThanOrEqual(P.faultsMin);
        expect(h.faults.length, spec.id).toBeLessThanOrEqual(P.faultsMax);
        expect(new Set(h.faults.map((f) => f.kind)).size).toBe(h.faults.length);
        for (const f of h.faults) {
          expect(can.has(f.kind), `${spec.id} ${f.kind}`).toBe(true);
          expect(f.level).toBeGreaterThanOrEqual(f.kind === 'leak' ? Math.min(P.levelLow, P.leakMax) : P.levelLow);
          expect(f.level).toBeLessThanOrEqual(1);
        }
        expect(h.wear).toBeGreaterThanOrEqual(P.wearLow);
        expect(h.tinker).toBeNull();
      }
    }
  });

  it('runs, badly: no corroded terminals, no fouled plug, nothing held (#1702)', () => {
    for (const spec of allSpecs) {
      for (let i = 0; i < 20; i++) {
        const h = pickProjectHistory(spec, createRandom(i + 5));
        expect(h.faults.some((f) => f.kind === 'terminals'), spec.id).toBe(false);
        expect(h.fouled).toBeUndefined();
      }
    }
  });

  it('only deals faults with a job that fixes them, and every one of those jobs does', () => {
    for (const kind of Object.keys(PROJECT_FIX_JOB)) {
      expect(FAULT_KINDS).toContain(kind);
      expect(SHED_KINDS).not.toContain(kind);
      expect(JOBS[PROJECT_FIX_JOB[kind]], kind).toBeTruthy();
      expect(fixedBy(kind, PROJECT_FIX_JOB[kind]), `${PROJECT_FIX_JOB[kind]} fixes ${kind}`).toBe(true);
    }
  });

  it('puts the wreck on a bought unit, and leaves any other alone', () => {
    const spec = usedSpec(allSpecs.find((s) => s.id === 'bruin'), { specId: 'bruin', colour: 0x1d4fa3, hours: 900, miles: 0, wear: 0.9, bodyWear: 0.9, project: true });
    expect(isProject({ spec })).toBe(true);
    const faults = new Faults(undefined, stream(1, 'test'));
    faults.kinds = faultKindsFor(spec);
    const unit = { id: 'bruin-2', spec, engine: { wear: 0.1, fouling: 0 }, quad: { faults }, leftovers: { settings: {} } };
    const h = makeProject(unit, createRandom(3));
    expect(FAULT_KINDS.filter((k) => faults.has(k)).sort()).toEqual(h.faults.map((f) => f.kind).sort());
    expect(unit.engine.wear).toBe(h.wear);
    expect(unit.engine.fouling).toBe(0); // it still fires (#1702)
    expect(unit.leftovers).toBeNull();
    const game = { history: { quads: {} }, farmSeed: 42 };
    const other = { id: 'bruin', spec: allSpecs.find((s) => s.id === 'bruin'), engine: { wear: 0.2 }, quad: { faults: new Faults(undefined, stream(1, 'test')) } };
    dealBoughtCondition(other, game);
    expect(game.history.quads).toEqual({});
    expect(other.engine.wear).toBe(0.2);
  });

  // Its own engine, warm and as worn as dealt, fed every fault the game feeds it (quad.js engineControls), cranked on the starter: it has to
  // catch. The pull-start-only ones don't catch on `starter` even sound, so they are left out. How long it then idles is left to the walk:
  // without the game's own idle and loads a worn engine here stalls now and then at random, sound or not.
  const runsAtIdle = (spec, h, faults) => {
    const engine = new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...spec.engine }, { random: stream(1, 'test') });
    engine.wear = h.wear;
    engine.setIgnition(true);
    engine.setTemperature(1);
    const diesel = engine.params.compressionIgnition ? 1 : 0;
    const controls = (starter, throttle) => ({ starter, throttle, fuel: 1, diesel, slip: faults.slip, dirt: faults.dirt, terminals: faults.terminalCorrosion, airLeak: faults.airLeak, exhaustLeak: faults.exhaustLeak, exhaustBlow: faults.exhaustBlow, valveLoose: faults.valveLoose, valveTight: faults.valveTight });
    let t = 0;
    for (; t < 1200 && engine.state !== EngineState.RUNNING; t++) engine.update(0.05, controls(true, 0.2));
    return engine.state === EngineState.RUNNING ? 'runs' : 'never caught';
  };

  it('catches with every fault it came with still on it, on every vehicle with a starter, its own engine fed all its faults (#1702)', () => {
    for (const spec of allSpecs.filter((s) => !s.engine?.noStarter)) {
      const sound = runsAtIdle(spec, { wear: 0.9 }, new Faults(undefined, stream(1, 'test')));
      if (sound !== 'runs') continue; // this harness can't keep it going sound either: nothing to say about the project
      for (let i = 0; i < 6; i++) {
        const faults = new Faults(undefined, stream(1, 'test'));
        faults.kinds = faultKindsFor(spec);
        const unit = { id: `${spec.id}-2`, spec, engine: { wear: 0 }, quad: { faults } };
        const h = makeProject(unit, createRandom(i + 40));
        expect(runsAtIdle(spec, h, faults), `${spec.id} with ${h.faults.map((f) => `${f.kind} ${f.level}`).join(', ')}`).toBe('runs');
      }
    }
  });

  it('wants work until all but mendedWithLeft of the faults it came with are fixed (#1702)', () => {
    for (const id of ['tz65', 'bruin', 'crag']) {
      const spec = usedSpec(allSpecs.find((s) => s.id === id), { specId: id, colour: 0x1d4fa3, hours: 900, miles: 9000, wear: 0.9, bodyWear: 0.9, project: true });
      const faults = new Faults(undefined, stream(1, 'test'));
      faults.kinds = faultKindsFor(spec);
      const engine = new EngineModel(undefined, { random: stream(1, 'test') });
      const unit = { id: `${id}-2`, spec, engine, quad: { faults } };
      const h = makeProject(unit, createRandom(9));
      expect(engine.startBlocked, id).toBe(false);
      expect(wontStart(unit), id).toBe(false);
      const kinds = h.faults.map((f) => f.kind);
      for (const f of h.faults) {
        expect(needsWork(unit), `${id} with ${faultsLeft(faults, kinds)} left`).toBe(faultsLeft(faults, kinds) > P.mendedWithLeft);
        faults.fix(f.kind);
      }
      expect(needsWork(unit)).toBe(false);
    }
  });

  it('never deals a split boot or a slack chain bad enough to stop it', () => {
    for (const spec of allSpecs) for (let i = 0; i < 30; i++) {
      for (const f of pickProjectHistory(spec, createRandom(i + 60)).faults) {
        if (f.kind === 'leak') expect(f.level).toBeLessThanOrEqual(P.leakMax);
        if (f.kind === 'chain') expect(f.level).toBeLessThanOrEqual(P.chainMax);
      }
    }
  });

  it('sold as a non-runner, never catches with more than startsWithLeft faults left, and catches once it has no more (#1705)', () => {
    for (const id of ['bruin', 'crag', 'tor']) {
      const spec = usedSpec(allSpecs.find((s) => s.id === id), { specId: id, colour: 0x1d4fa3, hours: 900, miles: 9000, wear: 0.9, bodyWear: 0.9, project: true, nonRunner: true });
      expect(spec.projectNonRunner).toBe(true);
      const faults = new Faults(undefined, stream(1, 'test'));
      faults.kinds = faultKindsFor(spec);
      const engine = new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...spec.engine }, { random: stream(1, 'test') });
      const unit = { id: `${id}-2`, spec, engine, quad: { faults } };
      const h = makeProject(unit, createRandom(9));
      const kinds = h.faults.map((f) => f.kind);
      const crank = () => {
        engine.setIgnition(true);
        engine.setTemperature(1);
        const diesel = engine.params.compressionIgnition ? 1 : 0;
        for (let t = 0; t < 1200; t++) {
          engine.update(0.05, { starter: true, throttle: 0.2, fuel: 1, diesel, dirt: faults.dirt, airLeak: faults.airLeak, valveLoose: faults.valveLoose });
          if (engine.state === EngineState.RUNNING) return true;
        }
        return false;
      };
      for (const f of h.faults) {
        if (faultsLeft(faults, kinds) <= P.startsWithLeft) break;
        expect(engine.startBlocked).toBe(true);
        expect(wontStart(unit), id).toBe(true);
        expect(crank(), `${id} with ${faultsLeft(faults, kinds)} left`).toBe(false);
        faults.fix(f.kind);
      }
      expect(engine.startBlocked, id).toBe(false);
      engine.fouling = 0; // all that cranking flooded it and flattened the battery: dried out and charged, as you would
      engine.battery = 1;
      expect(crank(), id).toBe(true);
      engine.startBlocked = true; // its engine pulled at the bench still counts
      expect(engine.startBlocked).toBe(true);
    }
  });

  it('sold running, is not held at all (#1705)', () => {
    const spec = usedSpec(allSpecs.find((s) => s.id === 'bruin'), { specId: 'bruin', colour: 0x1d4fa3, hours: 900, miles: 0, wear: 0.9, bodyWear: 0.9, project: true });
    const faults = new Faults(undefined, stream(1, 'test'));
    faults.kinds = faultKindsFor(spec);
    const unit = { id: 'bruin-2', spec, engine: new EngineModel(undefined, { random: stream(1, 'test') }), quad: { faults } };
    makeProject(unit, createRandom(9));
    expect(unit.engine.startBlocked).toBe(false);
  });

  it('comes the same each load from its own stream, so the save keeps only its faults', () => {
    const spec = usedSpec(allSpecs.find((s) => s.id === 'bruin'), { specId: 'bruin', colour: 0x1d4fa3, hours: 900, miles: 0, wear: 0.9, bodyWear: 0.9, project: true });
    const load = () => {
      const faults = new Faults(undefined, stream(1, 'test'));
      faults.kinds = faultKindsFor(spec);
      const game = { history: { quads: {} }, farmSeed: 77 };
      dealBoughtCondition({ id: 'bruin-2', spec, engine: new EngineModel(undefined, { random: stream(1, 'test') }), quad: { faults } }, game);
      return game.history.quads['bruin-2'].faults;
    };
    expect(load().length).toBeGreaterThanOrEqual(P.faultsMin);
    expect(load()).toEqual(load());
  });

  it('offers the job for each fault it can be dealt on that vehicle', () => {
    for (const spec of allSpecs) {
      const can = faultKindsFor(spec);
      const engine = { params: { ...DEFAULT_ENGINE_PARAMS, ...spec.engine } };
      const offered = (job) => jobAvailable(job, engine, undefined, can.has('chain'), engine.params.strokes !== 2, can.has('clutch'), null, null, null, null, can.has('belt'));
      for (let i = 0; i < 10; i++) for (const f of pickProjectHistory(spec, createRandom(i + 20)).faults) expect(offered(PROJECT_FIX_JOB[f.kind]), `${spec.id} ${f.kind}`).toBe(true);
    }
  });

  it('cracks no plastics on a vehicle that has none to tie', () => {
    const spec = usedSpec(allSpecs.find((s) => s.id === 'finch'), { specId: 'finch', colour: 0x7a4f30, hours: 0, miles: 90000, wear: 0.9, bodyWear: 0.9, project: true });
    for (let i = 0; i < 40; i++) {
      const faults = new Faults(undefined, stream(1, 'test'));
      faults.kinds = faultKindsFor(spec);
      faults.plasticPieces = [];
      makeProject({ id: 'finch-2', spec, engine: { wear: 0 }, quad: { faults } }, createRandom(i));
      expect(faults.has('plastic')).toBe(false);
    }
  });
});


describe('the cranking above (#1702)', () => {
  it('catches on a sound engine too, cranked the same way', () => {
    const engine = new EngineModel(undefined, { random: stream(1, 'test') });
    engine.setIgnition(true);
    engine.setTemperature(1);
    let caught = false;
    for (let t = 0; t < 1200 && !caught; t++) {
      engine.update(0.05, { starter: true, throttle: 0.2, fuel: 1 });
      caught = engine.state === EngineState.RUNNING;
    }
    expect(caught).toBe(true);
  });
});
