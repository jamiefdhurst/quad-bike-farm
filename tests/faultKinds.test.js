import { describe, it, expect } from 'vitest';
import { Faults, FAULT_KINDS, faultKindsFor } from '../src/vehicle/faults.ts';
import { pickHistory } from '../src/vehicle/history.ts';
import { ALL_VEHICLE_SPECS } from '../src/faq/facts.ts';
import { jobAvailable } from '../src/workshop/benchJobs.ts';
import { SHED_JOB_FAULT, shedJobWhyNot } from '../src/workshop/shedJobs.ts';
import { Workshop } from '../src/workshop/workshop.ts';
import { captureVehicle, restoreVehicle, savedFaults } from '../src/farm/farmState.ts';
import { EngineModel } from '../src/engine/engineModel.ts';
import { FuelSystem } from '../src/vehicle/fuelSystem.ts';
import { Sump } from '../src/vehicle/sump.ts';
import { TyreSet, newTyres } from '../src/vehicle/tyres.ts';
import { AirFilter } from '../src/vehicle/airFilter.ts';
import { QuirkSet } from '../src/vehicle/quirks.ts';
import { MotWear } from '../src/farm/mot.ts';
import { setFault } from '../src/debug/vehicleDebug.ts';
import { stream } from '../src/core/random.ts';

// #258: a vehicle only gets the faults it has the part for, and each one it can get is put right somewhere on the farm.

const spec = (id) => ALL_VEHICLE_SPECS.find((s) => s.id === id);
const kindsOf = (id) => faultKindsFor(spec(id));

// What puts each fault right: the toolbox's quick jobs, the bench's jobs and the shed kit's (the pressures job takes the cold and the odd tyre).
const TOOLBOX = { puncture: 'puncture', belt: 'belt', cable: 'cable', carb: 'carb', mounts: 'mounts', terminals: 'terminals', chain: 'chain' };
const BENCH = { carb: 'carb', mounts: 'mounts', puncture: 'tyre', chain: 'chain', clutch: 'clutch', leak: 'boot', exhaustBlow: 'exhaustJoint', valves: 'valves', rod: 'crash', rim: 'crash', plastic: 'plasticTie' };
const SHED = { ...Object.fromEntries(Object.entries(SHED_JOB_FAULT).map(([job, kind]) => [kind, job])), tyreCold: 'pressures', tyreUneven: 'pressures' };

function fixers(s, kind) {
  const kinds = faultKindsFor(s);
  const engine = { params: { ...s.engine } };
  const faults = new Faults(undefined, stream(1, 'test'));
  faults.kinds = kinds;
  const unit = { engine, quad: { faults } };
  const where = [];
  if (TOOLBOX[kind] && Workshop.prototype.repairShown.call({ unit, isDiesel: !!s.engine.compressionIgnition }, TOOLBOX[kind])) where.push('toolbox');
  if (BENCH[kind] && jobAvailable(BENCH[kind], engine, undefined, kinds.has('chain'), kinds.has('valves'), kinds.has('clutch'))) where.push('bench');
  const shedJob = SHED[kind];
  if (shedJob && shedJobWhyNot(shedJob, { have: () => true, atPit: true, inPit: true, hasCarb: kinds.has('carb'), hasTap: kinds.has('tapClog'), hasChain: kinds.has('chain'), hasSump: true }) === null) where.push('shed');
  return where;
}

describe('faults only in parts a vehicle has (#258)', () => {
  it('can put right every fault each vehicle can get', () => {
    expect(ALL_VEHICLE_SPECS.length).toBeGreaterThan(15);
    const unfixable = [];
    for (const s of ALL_VEHICLE_SPECS) for (const kind of faultKindsFor(s)) if (!fixers(s, kind).length) unfixable.push(`${s.id}: ${kind}`);
    expect(unfixable).toEqual([]);
  });

  it('gives no vehicle a fault it has no part for', () => {
    for (const s of ALL_VEHICLE_SPECS) {
      const k = faultKindsFor(s);
      const geared = !!(s.gearbox || s.manual || s.tractor);
      const carb = !s.engine.compressionIgnition && !s.engine.injected;
      expect(k.has('belt'), `${s.id} belt`).toBe(!geared);
      expect(k.has('carb'), `${s.id} carb`).toBe(carb);
      expect(k.has('carbGum'), `${s.id} carbGum`).toBe(carb);
      expect(k.has('tapClog'), `${s.id} tapClog`).toBe(!s.fuel?.noTap);
      expect(k.has('leak'), `${s.id} leak`).toBe(!s.engine.compressionIgnition);
      expect(k.has('chain'), `${s.id} chain`).toBe(!!s.chainDrive);
      expect(k.has('valves'), `${s.id} valves`).toBe(s.engine.strokes !== 2);
    }
  });

  it('keeps the belt to the CVTs and off the geared quads', () => {
    for (const id of ['farm300', 'hornet', 'rb300', 't185', 'hartley', 'tor', 'crag', 'finch', 'griffin', 'vauclair', 'shepherd', 'plover']) expect(kindsOf(id).has('belt'), id).toBe(false);
    for (const id of ['bruin', 'ursa', 'adder', 'asp', 'tz65', 'clipper', 'yak']) expect(kindsOf(id).has('belt'), id).toBe(true);
  });

  it('keeps carb and tap faults off the injected engines, and the boot on them', () => {
    for (const id of ['ursa', 'griffin']) {
      const k = kindsOf(id);
      expect([k.has('carb'), k.has('carbGum'), k.has('tapClog'), k.has('leak')], id).toEqual([false, false, false, true]);
    }
  });

  it('refuses to start or leave a fault it cannot have, from riding, history or a panel', () => {
    const f = new Faults({ ...new Faults(undefined, stream(1, 'test')).params, beltEvery: 1, carbEvery: 1, carbGumEvery: 1, tapClogEvery: 1 }, () => 0);
    f.kinds = kindsOf('farm300');
    for (let i = 0; i < 100; i++) f.update(0.1, { running: true, speed: 6, throttle: 1 });
    expect(f.has('belt')).toBe(false);
    expect(f.has('carb')).toBe(true); // (the carb it does have)
    expect(f.begin('belt')).toBe(false);
    f.leave('belt', 0.5);
    expect(f.has('belt')).toBe(false);
    const g = new Faults({ ...new Faults(undefined, stream(1, 'test')).params, carbEvery: 1, carbGumEvery: 1, tapClogEvery: 1 }, () => 0);
    g.kinds = kindsOf('ursa');
    for (let i = 0; i < 100; i++) g.update(0.1, { running: true, speed: 6, throttle: 1 });
    expect([g.has('carb'), g.has('carbGum'), g.has('tapClog')]).toEqual([false, false, false]);
  });

  it('never deals a geared quad a belt, or an injected one a carb, in its history', () => {
    let n = 1;
    const random = () => ((n = (n * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 400; i++) {
      for (const id of ['farm300', 'hornet', 'rb300', 't185']) expect(pickHistory(spec(id), random, { faultChance: 1 }).faults.map((f) => f.kind), id).not.toContain('belt');
      for (const id of ['ursa', 'griffin']) expect(pickHistory(spec(id), random, { faultChance: 1 }).faults.map((f) => f.kind), id).not.toContain('carb');
    }
    const seen = new Set();
    for (let i = 0; i < 400; i++) for (const f of pickHistory(spec('bruin'), random, { faultChance: 1 }).faults) seen.add(f.kind);
    expect(seen.has('belt')).toBe(true); // the CVT ones still can
  });

  it('offers the bench boot job on the Griffin with a split boot, and it puts it right', () => {
    const f = new Faults(undefined, stream(1, 'test'));
    f.kinds = kindsOf('griffin');
    expect(f.begin('leak')).toBe(true);
    expect(f.fix('leak', { rough: true })).toBe(false); // not in the toolbox
    expect(jobAvailable('boot', { params: spec('griffin').engine })).toBe(true);
    expect(fixers(spec('griffin'), 'leak')).toEqual(['bench']);
    expect(f.fix('leak')).toBe(true);
    expect(jobAvailable('boot', { params: spec('vauclair').engine })).toBe(false); // a diesel has no boot
  });

  it('drops a belt fault from a geared quad restored from a save, and keeps it on a CVT', () => {
    const unit = (id) => {
      const s = spec(id);
      const faults = new Faults(undefined, stream(1, 'test'));
      faults.kinds = faultKindsFor(s);
      return {
        spec: s,
        dealtIdle: 1450,
        engine: new EngineModel({ strokes: 4 }, { random: stream(1, 'test') }),
        quad: { usage: { hours: 120, odoMiles: 800 }, faults, fuel: new FuelSystem({ tankCapacity: 10, bowlCapacity: 0.1, startLitres: 6, reserveLitres: 1 }), sump: new Sump({ level: 0.8 }), tyres: new TyreSet(newTyres(4)), filter: new AirFilter(), quirks: new QuirkSet([], undefined, stream(1, 'test')), motWear: new MotWear() },
        mud: { state: { body: 0, wheels: 0, wet: 0, washed: 0 } },
      };
    };
    const old = unit('bruin'); // a save from before #258: written by a vehicle that could have any fault
    old.quad.faults.kinds = new Set(FAULT_KINDS);
    old.quad.faults.leave('belt', 0.6);
    old.quad.faults.leave('cable', 0.4);
    const saved = JSON.parse(JSON.stringify(captureVehicle(old)));
    const geared = unit('farm300');
    restoreVehicle(geared, saved);
    expect(geared.quad.faults.has('belt')).toBe(false);
    expect(geared.quad.faults.levels.belt).toBe(0);
    expect(geared.quad.faults.has('cable')).toBe(true);
    expect(savedFaults(saved, geared.quad.faults).map((f) => f.kind)).toEqual(['cable']);
    const cvt = unit('bruin');
    restoreVehicle(cvt, saved);
    expect(cvt.quad.faults.has('belt')).toBe(true);
  });

  it('lets the panel and console set only a fault the vehicle can have, so no hidden level takes drive', () => {
    const f = new Faults(undefined, stream(1, 'test'));
    f.kinds = kindsOf('farm300');
    setFault(f, 'belt', 0.8);
    expect([f.has('belt'), f.levels.belt, f.slip, f.driveFactor]).toEqual([false, 0, 0, 1]);
    setFault(f, 'cable', 0.5);
    expect(f.has('cable')).toBe(true);
  });

  it('keeps the shed\'s tap job to vehicles with a fuel tap', () => {
    const shed = (hasTap) => shedJobWhyNot('tap', { have: () => true, hasTap });
    expect([shed(true), shed(false)]).toEqual([null, 'it has no fuel tap']);
  });
});
