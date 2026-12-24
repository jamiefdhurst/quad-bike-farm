import { describe, it, expect } from 'vitest';
import { TYRE_PSI, QUAD_SPECS, EXTRA_SPECS, PLOVER_SPEC, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC } from '../src/vehicle/quadSpecs.ts';
import { VEHICLE_BOOKS, bookChapters } from '../src/workshop/manual.ts';
import { againstBand, pressureSaid, settingOn, specRows } from '../src/workshop/specSheet.ts';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { DEFAULT_FUEL_PARAMS, FuelSystem } from '../src/vehicle/fuelSystem.ts';
import { DEFAULT_TUNE_PARAMS, stockSettings } from '../src/vehicle/tuneUp.ts';
import { TyreSet, dealTyres, DEFAULT_TYRE_PARAMS } from '../src/vehicle/tyres.ts';
import { finishJob } from '../src/workshop/benchJobs.ts';
import { Faults } from '../src/vehicle/faults.ts';
import { makePristine } from '../src/vehicle/pristine.ts';
import { createRandom, stream } from '../src/core/random.ts';
import { applyIdle, applyTopRpm, pickIdle } from '../src/vehicle/quadVariation.ts';
import { FOR_SALE } from '../src/farm/classifieds.ts';
import { dealt, secondHand } from './helpers/newAndUsed.js';

// The specifications page (#2123): its figures are read from what the game runs on, so a vehicle as it is built at its stock settings
// reads in tolerance on every row its page has, at either end of what it can be dealt.
const SPECS = [...QUAD_SPECS, ...EXTRA_SPECS, PLOVER_SPEC, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC];
const chapters = bookChapters(SPECS);

/** A vehicle of `spec` built as the game builds one (game.ts addCab, farm/vehicleDeal.ts), its idle and revs dealt at `at` (0 or 1). */
function built(spec, at) {
  const engine = { ...DEFAULT_ENGINE_PARAMS, ...spec.engine };
  const vehicle = { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle };
  const random = () => (at ? 0.999999 : 0);
  applyIdle(engine, vehicle, pickIdle(spec.idleRange, random));
  applyTopRpm(spec, engine, random);
  const fuel = new FuelSystem({ ...DEFAULT_FUEL_PARAMS, ...spec.fuel });
  return { engine, vehicle, fuel, tyres: fitted(spec), settings: stockSettings({ engine }) };
}

/** A new set of `spec`'s tyres as the game fits them (vehicle/quad.ts): on its kind's own stock, front and rear (#2183). */
function fitted(spec, set) {
  const t = new TyreSet(set);
  t.useStock(spec.tyrePsi);
  return t;
}

/** The band on the page wheel `i`'s reading of `row` goes against: the rear's own where the tyres row gives one (#2183). */
const bandOf = (row, v, i) => (row.key === 'tyres' && row.rear && !v.tyres.isFrontWheel(i) ? row.rear : row.band);

/** What the game holds for each row's setting on vehicle `v`. */
const READ = {
  idle: (v) => v.engine.idleRpmWarm,
  mixture: (v) => v.settings.mixture,
  jet: (v) => v.settings.jet,
  limiter: (v) => v.settings.limiter,
  revs: (v) => v.engine.maxRpm,
  clutch: (v) => v.vehicle.clutchEngageRpm,
  tyres: (v) => v.tyres.psi, // every wheel's
  fuel: (v) => (v.engine.runsOnDiesel ? v.fuel.diesel : v.fuel.oil),
};

describe('the specifications page against the game', () => {
  it('reads in tolerance on every row its page has, for every vehicle with a book, as the game builds it at stock', () => {
    expect(chapters.map((c) => c.id).sort()).toEqual(Object.keys(VEHICLE_BOOKS).sort());
    for (const c of chapters) {
      const spec = SPECS.find((s) => s.id === c.id);
      for (const at of [0, 1]) {
        const v = built(spec, at);
        for (const row of c.pages[0].specs) {
          const read = READ[row.key];
          expect(read, `${c.id}: no reading for ${row.key}`).toBeTypeOf('function');
          const values = [read(v)].flat();
          values.forEach((value, i) => expect(againstBand(value, bandOf(row, v, i), row.unit), `${c.id} ${row.key} at ${value}`).toBe('in tolerance'));
        }
      }
    }
  });

  it("has the toolbox's settings for each vehicle, the same the toolbox offers", () => {
    for (const c of chapters) {
      const spec = SPECS.find((s) => s.id === c.id);
      const e = { ...DEFAULT_ENGINE_PARAMS, ...spec.engine };
      const keys = c.pages[0].specs.map((r) => r.key);
      for (const k of ['mixture', 'jet', 'limiter', 'revs']) expect(keys.includes(k), `${c.id} ${k}`).toBe(settingOn(k, e));
    }
  });

  it('reads in tolerance on every row for a brand-new one, its smooth running eased and nothing it is set to moved (#2124)', () => {
    const sold = chapters.filter((c) => FOR_SALE[c.id] && !FOR_SALE[c.id].vintage); // the vintage one is never sold new
    expect(sold.length).toBe(Object.values(FOR_SALE).filter((s) => !s.vintage).length);
    for (const c of sold) {
      for (const seed of [1, 2]) {
        const { unit } = dealt(c.id, { brandNew: true, seed });
        const engine = unit.engine.params;
        const v = { engine, vehicle: unit.quad.params, fuel: unit.quad.fuel, tyres: unit.quad.tyres, settings: stockSettings({ engine }) };
        for (const row of c.pages[0].specs) {
          [READ[row.key](v)].flat().forEach((value, i) => expect(againstBand(value, bandOf(row, v, i), row.unit), `new ${c.id} ${row.key} at ${value}`).toBe('in tolerance'));
        }
      }
    }
  });

  it('says how far out a reading is past the nearer end of its band, in rpm or a tenth of a psi', () => {
    expect(againstBand(1100, [1050, 1150], 'rpm')).toBe('in tolerance');
    expect(againstBand(1200, [1050, 1150], 'rpm')).toBe('50 rpm high');
    expect(againstBand(950, [1050, 1150], 'rpm')).toBe('100 rpm low');
    expect(againstBand(4.5, [3.5, 4.5], 'psi')).toBe('in tolerance');
    expect(againstBand(2.04, [3.5, 4.5], 'psi')).toBe('1.5 psi low');
    expect(pressureSaid(5, DEFAULT_TUNE_PARAMS)).toBe('5.0 psi, 0.5 psi high');
    expect(pressureSaid(4, DEFAULT_TUNE_PARAMS)).toBe('4.0 psi, in tolerance');
  });

  it("reads the tyres row from the toolbox's tunables it is handed: a stock pressure and a click of the setting", () => {
    const farm300 = QUAD_SPECS.find((s) => s.id === 'farm300');
    const tyres = specRows(farm300, { springs: true }, { stockPsi: 5, psiStep: 1 }).find((r) => r.key === 'tyres');
    expect(tyres).toMatchObject({ factory: '5 psi (0.34 bar)', tolerance: '4 to 6 psi', band: [4, 6] });
  });
});

// Each kind of vehicle runs its own pressures (#2183): a car's page reads 28 psi front and 30 rear, and nothing sets a tyre to stock outside it.
describe('each kind\'s own tyre pressures (#2183)', () => {
  const tyresRow = (spec) => specRows(spec, { springs: false }).find((r) => r.key === 'tyres');

  it('gives every vehicle the pressures of its kind in the book, and a quad none of its own but the toolbox\'s', () => {
    for (const c of chapters) {
      const spec = SPECS.find((s) => s.id === c.id);
      const kind = VEHICLE_BOOKS[c.id].kind;
      expect(spec.tyrePsi ?? null, c.id).toEqual(kind === 'quad' ? null : TYRE_PSI[kind]);
    }
  });

  it('a car\'s page reads 28 psi front and 30 rear, with their bar and a click either way', () => {
    for (const spec of [TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC]) {
      expect(tyresRow(spec), spec.id).toMatchObject({
        what: 'Tyres', factory: '28 psi (1.93 bar) front, 30 psi (2.07 bar) rear', tolerance: '26 to 30 psi front, 28 to 32 psi rear', band: [26, 30], rear: [28, 32],
      });
    }
    expect(tyresRow(HARTLEY_SPEC)).toMatchObject({ factory: '20 psi (1.38 bar) front, 14 psi (0.97 bar) rear', tolerance: '18 to 22 psi front, 12 to 16 psi rear' });
    expect(tyresRow(QUAD_SPECS[0])).toMatchObject({ what: 'Tyres, front and rear', factory: '4 psi (0.28 bar)', tolerance: '3.5 to 4.5 psi' });
  });

  it('no vehicle is dealt, set to stock or made brand new at a pressure outside its own page\'s tolerance', () => {
    const still = { ...DEFAULT_TYRE_PARAMS, startBias: 0, startSpread: 0, oddOneChance: 0 }; // the deal with nothing off: what it is dealt round
    const check = (c, t, how) => {
      const row = c.pages[0].specs.find((r) => r.key === 'tyres');
      t.psi.forEach((psi, i) => expect(againstBand(psi, t.isFrontWheel(i) === false && row.rear ? row.rear : row.band, 'psi'), `${c.id} ${how} wheel ${i} at ${psi}`).toBe('in tolerance'));
    };
    for (const c of chapters) {
      const spec = SPECS.find((s) => s.id === c.id);
      check(c, fitted(spec, dealTyres(createRandom(5), DEFAULT_TUNE_PARAMS.stockPsi, still)), 'dealt');
      const t = fitted(spec, dealTyres(createRandom(6), DEFAULT_TUNE_PARAMS.stockPsi));
      t.level(stockSettings({ engine: DEFAULT_ENGINE_PARAMS }).tyres); // the toolbox's back to stock
      check(c, t, 'back to stock');
      const bench = fitted(spec, dealTyres(createRandom(7), DEFAULT_TUNE_PARAMS.stockPsi));
      finishJob({ kind: 'newTyres', tyres: { axle: 'rear' } }, { engine: { params: {} }, faults: new Faults(undefined, stream(1, 'test')), tyres: bench });
      check(c, bench, 'new tyres at the bench');
      const unit = secondHand(spec);
      makePristine(unit, undefined);
      check(c, unit.quad.tyres, 'brand new');
    }
  });
});
