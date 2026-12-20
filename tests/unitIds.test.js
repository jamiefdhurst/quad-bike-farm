// Each vehicle has an id of its own beside its model (#1340): the first of a model keeps the model's id, so every old save loads as it was,
// and a second is `bruin-2`, with its own save, its own wear and its model's name.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { unitIdFor, modelOf, nextUnitId } from '../src/vehicle/unitIds.ts';
import { VEHICLE_NAMES, fullName, sayName, thePhrase } from '../src/vehicle/names.ts';
import { quadKey } from '../src/npc/quadNames.ts';
import { isOpenVehicle } from '../src/effects/lensMud.ts';
import { captureFleet, savedFor, restoreVehicle, overnight } from '../src/farm/farmState.ts';
import { validSave, migrateSave, SAVE_VERSION } from '../src/farm/farmSave.ts';
import { MotWear } from '../src/farm/mot.ts';
import { EngineModel } from '../src/engine/engineModel.ts';
import { Faults } from '../src/vehicle/faults.ts';
import { FuelSystem } from '../src/vehicle/fuelSystem.ts';
import { Sump } from '../src/vehicle/sump.ts';
import { TyreSet, newTyres } from '../src/vehicle/tyres.ts';
import { AirFilter } from '../src/vehicle/airFilter.ts';
import { QuirkSet } from '../src/vehicle/quirks.ts';
import { isSource, readSource } from '../tools/sourceFiles.mjs';
import { stream } from '../src/core/random.ts';

/** A stand-in unit of a model, with the parts the farm save reads (as tests/saveCompat.test.js builds one). */
function unit(model, id = model) {
  return {
    id,
    model,
    spec: { id: model },
    dealtIdle: 1450,
    engine: new EngineModel({ strokes: 4 }, { random: stream(1, 'test') }),
    quad: {
      usage: { hours: 0, odoMiles: 0 },
      faults: new Faults(undefined, stream(1, 'test')),
      fuel: new FuelSystem({ tankCapacity: 10, bowlCapacity: 0.1, startLitres: 5, reserveLitres: 1, startOil: 0 }),
      sump: new Sump({ level: 0.5 }),
      tyres: new TyreSet(newTyres(4)),
      filter: new AirFilter(),
      quirks: new QuirkSet([], undefined, stream(1, 'test')),
      motWear: new MotWear(),
    },
    mud: { state: { body: 0, wheels: 0, wet: 0, washed: 0 } },
  };
}

const DIR = new URL('./fixtures/saves/', import.meta.url);
const fixtures = readdirSync(DIR)
  .filter((f) => /^v\d+\.json$/.test(f))
  .map((f) => ({ version: Number(f.slice(1, -5)), save: JSON.parse(readFileSync(new URL(f, DIR), 'utf8')) }));

describe('unit ids', () => {
  it('gives the first of a model the model id, and a second its own', () => {
    expect([unitIdFor('bruin'), unitIdFor('bruin', 1), unitIdFor('bruin', 2), unitIdFor('rb300', 3)]).toEqual(['bruin', 'bruin', 'bruin-2', 'rb300-3']);
    expect(nextUnitId('bruin', [])).toBe('bruin');
    expect(nextUnitId('bruin', ['bruin', 'tor'])).toBe('bruin-2');
    expect(nextUnitId('bruin', ['bruin', 'bruin-3'])).toBe('bruin-2');
  });

  it('reads any unit id back to its model', () => {
    for (const model of Object.keys(VEHICLE_NAMES)) for (const n of [1, 2, 12]) expect(modelOf(unitIdFor(model, n))).toBe(model);
    expect(modelOf(null)).toBe(null);
  });

  it('never has a model id that would read as a second unit of another (no hyphen in a spec id)', () => {
    for (const model of Object.keys(VEHICLE_NAMES)) expect(model, model).not.toMatch(/-/);
  });

  it("names a second unit as its model, in the panels, the girls' lines and the line keys", () => {
    expect(fullName('bruin-2')).toBe(fullName('bruin'));
    expect(sayName('bruin-2')).toBe(sayName('bruin'));
    expect(thePhrase('tz65-2')).toBe('the mini moto');
    expect(quadKey('startPat', 'bruin-2')).toBe(quadKey('startPat', 'bruin'));
    expect(quadKey('nameQuad', 'bruin-2', 'Bessie')).toBe('nameQuad:bruin:Bessie');
    expect(isOpenVehicle('tor-2')).toBe(false);
    expect(isOpenVehicle('bruin-2')).toBe(true);
  });

  it('carries its model beside its id on the unit itself', () => {
    const src = readSource('src/vehicle/quadUnit.ts');
    expect(src).toMatch(/this\.model = spec\.id;/);
    expect(src).toMatch(/this\.id = id \?\? spec\.id;/);
  });

  // The guard on the sweep: a unit is asked what it is with `model` and which one it is with `id`, never through its spec's id, and never
  // compared to a model's name by its id (which a second unit would fail).
  it('leaves nothing in src asking a unit its model by its id or its spec id', () => {
    const models = Object.keys(VEHICLE_NAMES).join('|');
    const byId = new RegExp(`\\b(u|x|unit|ridden|board|driven|q\\.unit\\??)\\.id\\s*[!=]==\\s*'(${models})'`);
    const specVsId = /\bs\.id\s*[!=]==\s*(u|x|unit|ridden|board|driven)\.id\b/; // a spec's id against a unit's: the model is what a spec has
    const bySpec = /\b(u|unit|ridden|board|driven|quad\.unit\??|q\.unit\??|this\.washing)\??\.spec\??\.id\b/;
    const bad = [];
    const walk = (dir) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(p);
        else if (isSource(p)) readFileSync(p, 'utf8').split('\n').forEach((l, i) => (byId.test(l) || bySpec.test(l) || specVsId.test(l)) && bad.push(`${p}:${i + 1}`));
      }
    };
    walk(new URL('../src', import.meta.url).pathname);
    expect(bad).toEqual([]);
  });
});

describe('the farm save with two of one model', () => {
  it('keeps both, each under its own id', () => {
    const a = unit('bruin');
    const b = unit('bruin', 'bruin-2');
    const vehicles = captureFleet([a, b]);
    expect(Object.keys(vehicles)).toEqual(['bruin', 'bruin-2']);
    const save = { ...fixtures.find((f) => f.version === SAVE_VERSION).save, vehicles };
    expect(validSave(save)).toBe(true);
    expect(Object.keys(migrateSave(JSON.parse(JSON.stringify(save))).vehicles)).toEqual(['bruin', 'bruin-2']);
  });

  it('restores both, each with its own wear', () => {
    const a = unit('bruin');
    const b = unit('bruin', 'bruin-2');
    a.engine.wear = 0.12;
    b.engine.wear = 0.61;
    a.quad.usage.hours = 140;
    b.quad.usage.hours = 910;
    const save = migrateSave(JSON.parse(JSON.stringify({ version: SAVE_VERSION, vehicles: captureFleet([a, b]) })));
    const [a2, b2] = [unit('bruin'), unit('bruin', 'bruin-2')];
    for (const u of [b2, a2]) restoreVehicle(u, overnight(savedFor(save, u))); // order doesn't matter: each finds its own by id
    expect([a2.engine.wear, a2.quad.usage.hours]).toEqual([0.12, 140]);
    expect([b2.engine.wear, b2.quad.usage.hours]).toEqual([0.61, 910]);
  });

  it('gives a second unit nothing from a save that has only the first', () => {
    const save = { vehicles: captureFleet([unit('bruin')]) };
    expect(savedFor(save, unit('bruin', 'bruin-2'))).toBe(null);
  });
});

describe('a save made before units had ids of their own', () => {
  for (const { version, save: raw } of fixtures) {
    it(`loads every vehicle of a version ${version} save as it was, on the first unit of its model`, () => {
      const save = migrateSave(raw);
      const ids = Object.keys(save.vehicles);
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) {
        expect(modelOf(id), `${id} reads as a second unit`).toBe(id); // no old key reads as anything but the first of its model
        const u = unit(id, unitIdFor(id));
        const saved = savedFor(save, u);
        expect(saved, id).toBe(save.vehicles[id]);
        restoreVehicle(u, overnight(saved));
        const back = captureFleet([u])[id];
        expect([back.engine.wear, back.hours, back.odo, back.fuel.litres], id).toEqual([saved.engine.wear, saved.hours, saved.odo, saved.fuel.litres]);
        expect(back.tyres, id).toEqual(saved.tyres);
      }
    });
  }
});
