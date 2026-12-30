import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { spawnVehicle, removeVehicle, nearestFreeSpot, whySpawnNot, conditionsFor, SEEDED_SPAWN, SEEDED_REMOVE } from '../src/farm/spawnVehicle.ts';
import { Market, FOR_SALE, DEFAULT_MARKET_PARAMS, usedSpec } from '../src/farm/classifieds.ts';
import { dealBoughtCondition, isProject, wontStart } from '../src/farm/boughtCondition.ts';
import { isBrandNew } from '../src/vehicle/pristine.ts';
import { faultKindsFor, Faults } from '../src/vehicle/faults.ts';
import { EngineModel } from '../src/engine/engineModel.ts';
import { stillHeld } from '../src/farm/collectionJoin.ts';
import { BigFleet } from '../src/vehicle/bigFleet.ts';
import { stream } from '../src/core/random.ts';
import { QuirkSet } from '../src/vehicle/quirks.ts';
import { BrakeState } from '../src/vehicle/brakeState.ts';
import { FrozenCable } from '../src/vehicle/frozenCable.ts';
import { CarbIcing } from '../src/vehicle/carbIcing.ts';
import { FuelSystem, DEFAULT_FUEL_PARAMS } from '../src/vehicle/fuelSystem.ts';
import * as specModule from '../src/vehicle/quadSpecs.ts';

const allSpecs = Object.values(specModule).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((s) => s && typeof s === 'object' && typeof s.id === 'string' && 'bodyColor' in s);
const specsById = Object.fromEntries(allSpecs.map((s) => [s.id, s]));

/**
 * A stand-in game: a market, the farm's Farm 300 in the girls' list, and a build that makes what the mover's build makes of a bought record that a test can
 * read (its second-hand spec, its faults and its engine, with the condition dealt as the real build deals it), and a join that hands it to the farm.
 */
function farm({ seeded = false } = {}) {
  const market = new Market(DEFAULT_MARKET_PARAMS);
  market.purse = 250;
  const farm300 = { id: 'farm300', model: 'farm300', label: 'Farm 300', spec: { id: 'farm300' }, quad: { model: new THREE.Group(), velocity: { x: 0, y: 0, z: 0 } } };
  const saved = [];
  const g = {
    seed: 5,
    farmSeed: 9,
    history: { quads: {} },
    farm: { seeded, day: 4 },
    specsById,
    marketParams: DEFAULT_MARKET_PARAMS,
    market,
    units: [farm300],
    girlUnits: [farm300],
    bigs: new BigFleet(),
    stockedIds: ['farm300'],
    companions: [],
    interaction: { items: [], focused: null, clear() {} },
    podRack: { quadIds: [], takeOff() {} },
    player: { position: { x: 3, z: 1 }, yaw: 0.5, isRiding: false, vehicle: null },
    world: { heightAt: () => 0, layout: { yard: { x: 0, z: 0, radius: 20 } } },
    saveFarm: () => saved.push(JSON.parse(JSON.stringify(market.toJSON()))),
    refreshMarketViews: () => {},
  };
  const build = (record, spawn) => {
    const spec = usedSpec(specsById[record.specId], record);
    const faults = new Faults(undefined, stream(1, 'test'));
    faults.kinds = faultKindsFor(spec);
    const unit = { id: record.unitId, model: record.specId, label: spec.label, spec, spawn, engine: new EngineModel(undefined, { random: stream(1, 'test') }), quad: {
      faults, model: new THREE.Group(), velocity: { x: 0, y: 0, z: 0 }, fuel: new FuelSystem({ ...DEFAULT_FUEL_PARAMS }), brakes: new BrakeState(undefined, stream(1, 'test')),
      iceCable: new FrozenCable(undefined, stream(1, 'test')), carbIce: new CarbIcing(), quirks: new QuirkSet([], undefined, stream(1, 'test')),
    } };
    dealBoughtCondition(unit, g); // as the mover's build does (farm/deliveryJoin.ts buildDelivery)
    g.units = [...g.units, unit];
    return unit;
  };
  const join = (unit, record) => {
    g.girlUnits = [...g.girlUnits, unit];
    g.stockedIds = [...g.stockedIds, unit.id];
    market.delivered(record, g.farm.day);
    g.saveFarm();
  };
  return { g, market, farm300, saved, build, join };
}

describe('putting a vehicle on the farm at once (#2006)', () => {
  it('comes in each condition as asked, and is in the save as bought for nothing', () => {
    const want = {
      normal: (u) => !isBrandNew(u) && !isProject(u),
      new: (u) => isBrandNew(u) && !isProject(u),
      'project-running': (u) => isProject(u) && !u.spec.projectNonRunner && !wontStart(u),
      'project-broken': (u) => isProject(u) && u.spec.projectNonRunner && wontStart(u),
    };
    for (const [condition, ok] of Object.entries(want)) {
      const { g, market, saved, build, join } = farm();
      const { unit, record, said } = spawnVehicle(g, 'bruin', condition, { build, join });
      expect(said).toContain(`(bruin) is on the yard, ${condition}`);
      expect(ok(unit)).toBe(true);
      expect(record).toMatchObject({ specId: 'bruin', unitId: 'bruin', price: 0, boughtDay: 4, deliveredDay: 4 });
      expect(market.purse).toBe(250); // the tin is not touched
      expect(market.ledger).toEqual([]); // and it is no deal
      expect(record.due).toBeUndefined(); // so the mover is never sent
      expect(saved.at(-1).bought).toEqual([expect.objectContaining({ specId: 'bruin', unitId: 'bruin', price: 0 })]);
      const again = new Market(DEFAULT_MARKET_PARAMS);
      again.restore(saved.at(-1));
      expect(again.bought).toEqual([record]); // there the next day, in the same colour and condition
    }
  });

  it('has the crack in its plastics drawn at once, not in a frame after (#2334)', () => {
    const { g, build, join } = farm();
    let drawn = 0;
    const cracked = (r, s) => { const unit = build(r, s); unit.quad.syncPlastics = () => drawn++; return unit; };
    spawnVehicle(g, 'hornet', 'project-broken', { build: cracked, join });
    expect(drawn).toBe(1);
  });

  it('is normal with no condition, and stands on free ground on the yard, facing the way you face', () => {
    const { g, build, join } = farm();
    const { unit, said } = spawnVehicle(g, 'farm300', undefined, { build, join });
    expect(said).toContain('is on the yard, normal');
    expect(unit.id).toBe('farm300-2'); // a second Farm 300 beside the farm's own
    expect(unit.spawn).toMatchObject({ x: 3, z: 1.5, yaw: 0.5 + Math.PI, where: 'in the yard' }); // the nearest point of the yard's grid to you; you look down -z at your yaw, it faces +z at its own
  });

  it('deals its colour afresh on each call, from the colours its ads can have', () => {
    const colours = new Set();
    const { g, market, build, join } = farm();
    for (let i = 0; i < 12; i++) {
      const { record } = spawnVehicle(g, 'hornet', 'normal', { build, join });
      colours.add(record.colour);
      market.bought = []; // room for the next
    }
    expect(colours.size).toBeGreaterThan(1);
    for (const c of colours) expect(FOR_SALE.hornet.colours).toContain(c);
  });

  it('lists the right ones for a wrong model or condition, and never makes the vintage Plover new', () => {
    expect(whySpawnNot('lambo', 'normal', specsById)).toMatch(/^There is no "lambo" for sale\. There are farm300, bruin/);
    expect(whySpawnNot('bruin', 'shiny', specsById)).toBe('"shiny" is not a condition. It can be normal, new, project-running, project-broken');
    expect(whySpawnNot('plover', 'new', specsById)).toBe('The plover is never sold new. It can be normal, project-running, project-broken');
    expect(conditionsFor('plover')).not.toContain('new');
    const { g, market, build, join } = farm();
    expect(spawnVehicle(g, 'bruin', 'shiny', { build, join }).said).toContain('not a condition');
    expect(market.bought).toEqual([]);
  });

  it('refuses past the bought vehicles you may have, and in a seeded game', () => {
    const { g, market, build, join } = farm();
    for (let i = 0; i < DEFAULT_MARKET_PARAMS.maxBought; i++) expect(spawnVehicle(g, 'bruin', 'normal', { build, join }).unit).toBeTruthy();
    expect(spawnVehicle(g, 'bruin', 'normal', { build, join }).said).toBe(`You can't take on more than ${DEFAULT_MARKET_PARAMS.maxBought} bought vehicles`);
    expect(market.bought.length).toBe(DEFAULT_MARKET_PARAMS.maxBought);
    const seeded = farm({ seeded: true });
    expect(spawnVehicle(seeded.g, 'bruin', 'normal', { build: seeded.build, join: seeded.join }).said).toBe(SEEDED_SPAWN);
    expect(seeded.market.bought).toEqual([]);
  });

  it('finds the free ground nearest you inside the yard, or none', () => {
    const yard = { x: 0, z: 0, radius: 6 };
    expect(nearestFreeSpot({ x: 0.2, z: 0 }, yard, () => true, 1.5)).toEqual({ x: 0, z: 0 });
    expect(nearestFreeSpot({ x: 0, z: 0 }, yard, (x) => x >= 3, 1.5)).toEqual({ x: 3, z: 0 });
    expect(nearestFreeSpot({ x: 40, z: 0 }, yard, () => true, 1.5)).toEqual({ x: 6, z: 0 }); // you off the yard: its edge nearest you
    expect(nearestFreeSpot({ x: 0, z: 0 }, yard, () => false, 1.5)).toBeNull();
  });
});

describe('taking a vehicle off the farm at once (#2006)', () => {
  it('takes it out of every list and out of the save, with no money: a spawned one, and one the farm was dealt', () => {
    const { g, market, farm300, saved, build, join } = farm();
    const { unit } = spawnVehicle(g, 'bruin', 'normal', { build, join });
    for (const u of [unit, farm300]) {
      expect(removeVehicle(g, u.id).said).toBe(`The ${u.label} (${u.id}) has gone from the farm`);
      expect(g.units).not.toContain(u);
      expect(stillHeld(g, u)).toBeNull();
      expect(u.gone).toBe(true);
    }
    expect(market.purse).toBe(250);
    expect(market.collections).toEqual([]); // nobody comes for it
    expect(saved.at(-1).bought).toEqual([]);
    expect(saved.at(-1).sold).toEqual(['farm300']); // a dealt one leaves the fleet as a sold one does
  });

  it('refuses your car, a girl\'s car, and one you or a girl are on or towing, each saying why', () => {
    const { g, farm300 } = farm();
    const car = (id, owner) => ({ id, label: id, spec: { id, car: true, owner }, quad: { model: new THREE.Group() } });
    g.units.push(car('vauclair', 'you'), car('finch', 'amy'));
    expect(removeVehicle(g, 'vauclair').said).toBe('That is your own car');
    expect(removeVehicle(g, 'finch').said).toBe('That is Amy\'s car');
    g.player = { isRiding: true, vehicle: { unit: farm300 } };
    expect(removeVehicle(g, 'farm300').said).toBe('You are on it: get off first');
    g.player = { isRiding: false, vehicle: null };
    const girl = { quad: farm300.quad, fsm: { is: (...s) => s.includes('driving') }, requestStandBeside() {} };
    g.companions = [girl];
    expect(removeVehicle(g, 'farm300').said).toBe('A girl is driving it');
    girl.fsm.is = (...s) => s.includes('seated');
    expect(removeVehicle(g, 'farm300').said).toBe('A girl is on it');
    g.companions = [];
    g.towRope = { state: 'hooked', target: new THREE.Group(), puller: farm300.quad };
    expect(removeVehicle(g, 'farm300').said).toMatch(/^It is towing or being towed/);
    g.towRope = { state: 'hooked', target: farm300.quad, puller: new THREE.Group() };
    expect(removeVehicle(g, 'farm300').said).toMatch(/^It is towing or being towed/);
    expect(g.units).toContain(farm300);
    expect(g.girlUnits).toContain(farm300);
    expect(removeVehicle(g, 'tor').said).toMatch(/^There is no "tor" on the farm/);
    const rusty = { id: 'rusty', label: 'rusty', barnFind: {}, spec: { id: 'rusty' }, quad: { model: new THREE.Group() } };
    const plover = { id: 'plover', label: 'Plover', spec: { id: 'plover' }, quad: { model: new THREE.Group() } };
    Object.assign(g, { rustyUnit: rusty, ploverUnit: plover });
    g.units.push(rusty, plover);
    expect(removeVehicle(g, 'rusty').said).toBe('The barn finds stay: they come with the farm');
    expect(removeVehicle(g, 'plover').said).toBe('The barn finds stay: they come with the farm');
  });

  it('hands what falls out of its back to the collection to land, alongside any still landing', () => {
    const { g, farm300 } = farm();
    const landing = [];
    g.trafficHost = { collector: { land: (s) => landing.push(s) } };
    const cargo = { items: [{}], tipOut() {}, update() {}, flying: [{}] };
    g.bigs.push({ kind: 'tor', spec: farm300.spec, unit: farm300, cargo });
    farm300.quad.model.updateMatrixWorld();
    removeVehicle(g, 'farm300');
    expect(landing).toEqual([cargo]);
  });

  it('never gives a spawn the id of a dealt one it removed, which the save has as gone', () => {
    const { g, build, join } = farm();
    removeVehicle(g, 'farm300');
    const { record } = spawnVehicle(g, 'farm300', 'normal', { build, join });
    expect(record.unitId).toBe('farm300-2');
  });

  it('does nothing in a seeded game', () => {
    const { g, farm300 } = farm({ seeded: true });
    expect(removeVehicle(g, 'farm300').said).toBe(SEEDED_REMOVE);
    expect(g.units).toContain(farm300);
  });
});
