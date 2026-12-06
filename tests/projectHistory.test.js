import { describe, it, expect } from 'vitest';
import { pickProjectHistory, PROJECT_FIX_JOB, DEFAULT_PROJECT_PARAMS as P } from '../src/vehicle/history.js';
import { faultKindsFor, Faults, FAULT_KINDS } from '../src/vehicle/faults.js';
import { SHED_KINDS } from '../src/vehicle/shedFaults.js';
import { JOBS, finishJob, jobAvailable } from '../src/workshop/benchJobs.js';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.js';
import { TyreSet } from '../src/vehicle/tyres.js';
import { makeProject, isProject, dealBoughtCondition, wontStart } from '../src/farm/boughtCondition.js';
import { usedSpec } from '../src/farm/classifieds.js';
import { createRandom } from '../src/core/random.js';
import * as specModule from '../src/vehicle/quadSpecs.js';

const allSpecs = Object.values(specModule).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((s) => s && typeof s === 'object' && typeof s.id === 'string' && 'bodyColor' in s);

// Runs a bench or toolbox job as finished cleanly on a stand-in vehicle with one fault, and says whether the fault is gone.
function fixedBy(kind, job) {
  const faults = new Faults();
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
          expect(f.level).toBeGreaterThanOrEqual(P.levelLow);
          expect(f.level).toBeLessThanOrEqual(1);
        }
        expect(h.wear).toBeGreaterThanOrEqual(P.wearLow);
        expect(h.tinker).toBeNull();
      }
    }
  });

  it('does not start until something is fixed: the battery posts gone on anything with a battery, the plug fouled on a petrol engine', () => {
    for (const spec of allSpecs) {
      const h = pickProjectHistory(spec, createRandom(5));
      const battery = faultKindsFor(spec).has('terminals');
      const diesel = !!spec.engine?.compressionIgnition;
      expect(battery || !diesel, `${spec.id} has neither`).toBe(true); // every vehicle has one or the other to stop it
      if (battery) expect(h.faults.find((f) => f.kind === 'terminals')?.level, spec.id).toBe(1);
      expect(h.fouled, spec.id).toBe(!diesel);
    }
  });

  it('only deals faults with a job that fixes them, and every one of those jobs does', () => {
    for (const kind of Object.keys(PROJECT_FIX_JOB)) {
      expect(FAULT_KINDS).toContain(kind);
      expect(SHED_KINDS).not.toContain(kind);
      expect(JOBS[PROJECT_FIX_JOB[kind]], kind).toBeTruthy();
      expect(fixedBy(kind, PROJECT_FIX_JOB[kind]), `${PROJECT_FIX_JOB[kind]} fixes ${kind}`).toBe(true);
    }
    const target = { engine: { wear: 0.9, fouling: 1 }, faults: new Faults(), fuel: {} };
    finishJob({ kind: 'plug', botched: false, flaws: [], outcome: () => 'good' }, target);
    expect(target.engine.fouling).toBe(0); // the fouled plug is the plug job's
  });

  it('puts the wreck on a bought unit, and leaves any other alone', () => {
    const spec = usedSpec(allSpecs.find((s) => s.id === 'bruin'), { specId: 'bruin', colour: 0x1d4fa3, hours: 900, miles: 0, wear: 0.9, bodyWear: 0.9, project: true });
    expect(isProject({ spec })).toBe(true);
    const faults = new Faults();
    faults.kinds = faultKindsFor(spec);
    const unit = { id: 'bruin-2', spec, engine: { wear: 0.1, fouling: 0 }, quad: { faults }, leftovers: { settings: {} } };
    const h = makeProject(unit, createRandom(3));
    expect(FAULT_KINDS.filter((k) => faults.has(k)).sort()).toEqual(h.faults.map((f) => f.kind).sort());
    expect(unit.engine.wear).toBe(h.wear);
    expect(unit.engine.fouling).toBe(1);
    expect(unit.leftovers).toBeNull();
    const game = { history: { quads: {} }, farmSeed: 42 };
    const other = { id: 'bruin', spec: allSpecs.find((s) => s.id === 'bruin'), engine: { wear: 0.2 }, quad: { faults: new Faults() } };
    dealBoughtCondition(other, game);
    expect(game.history.quads).toEqual({});
    expect(other.engine.wear).toBe(0.2);
  });

  it('will not start as it comes, and starts to once the plug and the battery posts are done', () => {
    const spec = usedSpec(allSpecs.find((s) => s.id === 'bruin'), { specId: 'bruin', colour: 0x1d4fa3, hours: 900, miles: 0, wear: 0.9, bodyWear: 0.9, project: true });
    const faults = new Faults();
    faults.kinds = faultKindsFor(spec);
    const unit = { id: 'bruin-2', spec, engine: { wear: 0.1, fouling: 0, params: { terminalsClickAt: 0.7 } }, quad: { faults } };
    makeProject(unit, createRandom(9));
    expect(wontStart(unit)).toBe(true);
    unit.engine.fouling = 0; // the plug job
    expect(wontStart(unit)).toBe(true);
    faults.fix('terminals'); // the wire brush
    expect(wontStart(unit)).toBe(false);
  });

  it('offers the job for each fault it can be dealt on that vehicle, the plug on a petrol one', () => {
    for (const spec of allSpecs) {
      const can = faultKindsFor(spec);
      const engine = { params: { ...DEFAULT_ENGINE_PARAMS, ...spec.engine } };
      const offered = (job) => jobAvailable(job, engine, undefined, can.has('chain'), engine.params.strokes !== 2, can.has('clutch'), null, null, null, null, can.has('belt'));
      for (let i = 0; i < 10; i++) for (const f of pickProjectHistory(spec, createRandom(i + 20)).faults) expect(offered(PROJECT_FIX_JOB[f.kind]), `${spec.id} ${f.kind}`).toBe(true);
      if (!engine.params.compressionIgnition) expect(offered('plug'), spec.id).toBe(true);
    }
  });

  it('cracks no plastics on a vehicle that has none to tie', () => {
    const spec = usedSpec(allSpecs.find((s) => s.id === 'finch'), { specId: 'finch', colour: 0x7a4f30, hours: 0, miles: 90000, wear: 0.9, bodyWear: 0.9, project: true });
    for (let i = 0; i < 40; i++) {
      const faults = new Faults();
      faults.kinds = faultKindsFor(spec);
      faults.plasticPieces = [];
      makeProject({ id: 'finch-2', spec, engine: { wear: 0 }, quad: { faults } }, createRandom(i));
      expect(faults.has('plastic')).toBe(false);
    }
  });
});

