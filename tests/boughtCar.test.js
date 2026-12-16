import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { Game } from '../src/game.js';
import { FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC } from '../src/vehicle/quadSpecs.js';
import { BigFleet } from '../src/vehicle/bigFleet.js';
import { TractorGo, DEFAULT_TRACTORGO_PARAMS } from '../src/npc/tractorGo.js';
import { CarsHost } from '../src/npc/carsHost.ts';
import { usedSpec } from '../src/farm/classifieds.js';

// A car bought from the cork board belongs to nobody (#1343): a stand-in game (game.js is never built in a test) with the girls' own cars,
// yours and a bought Finch as `bigs` entries, run through the game's own code (Game.prototype).

function unitFor(spec, id, x) {
  const quad = { rider: null, driver: null, passenger: null, speed: 0, position: new THREE.Vector3(x, 0, 0), engine: { isRunning: false } };
  const unit = { id, model: spec.id, spec, quad };
  quad.unit = unit;
  return unit;
}

function girl(id) {
  return {
    character: { id },
    quad: null,
    onHayRide: false,
    trailer: null,
    root: { position: new THREE.Vector3() },
    fsm: { is: () => false },
    availability: () => ({ free: true }),
    voice: { say: vi.fn(() => 'a line'), whichOf: vi.fn() },
    requestDrive: vi.fn(),
  };
}

function standIn() {
  const bought = usedSpec(FINCH_SPEC, { specId: 'finch', unitId: 'finch-2', colour: 0x2e2e30, hours: 0, miles: 40000, wear: 0.3, bodyWear: 0.3 });
  const amy = girl('amy');
  const jess = girl('jess');
  const h = Object.create(Game.prototype);
  Object.assign(h, {
    bigs: new BigFleet(),
    companions: [amy, jess],
    tractorGo: new TractorGo({ ...DEFAULT_TRACTORGO_PARAMS, jessAfter: 0 }, () => 0.5),
    carGo: { started: vi.fn() },
    tractorSeen: {},
  });
  h.carsHost = new CarsHost(h); // the goes the game's own lines hand to (npc/carsHost.ts)
  const own = { finch: unitFor(FINCH_SPEC, 'finch', 0), griffin: unitFor(GRIFFIN_SPEC, 'griffin', 5), vauclair: unitFor(VAUCLAIR_SPEC, 'vauclair', 10) };
  for (const spec of [FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC]) h.bigs.push({ kind: spec.id, spec, car: true, unit: own[spec.id], mount: {}, ride: {} });
  const unit = unitFor(bought, 'finch-2', 40);
  h.units = [...Object.values(own), unit];
  h.bigs.push({ kind: 'finch', spec: bought, car: true, unit, mount: {}, ride: {} });
  return { h, amy, jess, unit, own };
}

describe('a car you bought', () => {
  it('is offered for either girl\'s go, and nobody\'s own car is', () => {
    const { h } = standIn();
    expect(h.tractorGoContext(null).vehicles).toEqual(['finch-2']);
  });

  it('is driven by whichever girl you ask, Jess as well as Amy, with no refusal and on the go clock, not her car\'s', () => {
    for (const who of ['amy', 'jess']) {
      const { h, unit } = standIn();
      const c = h.companions.find((g) => g.character.id === who);
      h.askDriveVehicle(c, 'finch-2');
      expect(c.requestDrive).toHaveBeenCalledWith(unit.quad);
      expect(c.voice.say).toHaveBeenCalledWith('carGoOff', { force: true });
      expect(h.carGo.started).not.toHaveBeenCalled();
    }
  });

  it('leaves her own car hers: Jess asked to drive Amy\'s Finch says it is not hers', () => {
    const { h, jess } = standIn();
    h.askDriveVehicle(jess, 'finch');
    expect(jess.requestDrive).not.toHaveBeenCalled();
    expect(jess.voice.say).toHaveBeenCalledWith('carNotMine', { force: true });
  });

  it('is what Jess says she is off in when she takes it for a go of her own', () => {
    const { h, jess, unit } = standIn();
    h.handleGoEvent({ type: 'jessGo', girl: 'jess', vehicle: 'finch-2' });
    expect(jess.voice.say).toHaveBeenCalledWith('carGoOff', { force: true });
    expect(jess.requestDrive).toHaveBeenCalledWith(unit.quad);
  });

  it('a Vauclair bought beside yours is anyone\'s too, and Jess says she is off in it (#1438)', () => {
    const { h, jess } = standIn();
    const spec = usedSpec(VAUCLAIR_SPEC, { specId: 'vauclair', unitId: 'vauclair-2', colour: 0x2e2e30, hours: 0, miles: 130000, wear: 0.3, bodyWear: 0.3 });
    const unit = unitFor(spec, 'vauclair-2', 60);
    h.units.push(unit);
    h.bigs.push({ kind: 'vauclair', spec, car: true, unit, mount: {}, ride: {} });
    expect(h.tractorGoContext(null).vehicles).toEqual(['finch-2', 'vauclair-2']);
    expect(h.bigs.unitOf('vauclair').id).toBe('vauclair'); // yours is still "the Vauclair"
    h.handleGoEvent({ type: 'jessGo', girl: 'jess', vehicle: 'vauclair-2' });
    expect(jess.voice.say).toHaveBeenCalledWith('carGoOff', { force: true });
    expect(jess.requestDrive).toHaveBeenCalledWith(unit.quad);
  });

  it('is not "the Finch": that is still Amy\'s', () => {
    const { h, own } = standIn();
    expect(h.bigs.unitOf('finch')).toBe(own.finch);
  });
});

describe('buying one from the console or the panel (#1343)', () => {
  it('orders a second of a model the farm has, for the next morning, topping the tin up to its price', async () => {
    const { debugBuy } = await import('../src/farm/secondBigs.js');
    const { Market, DEFAULT_MARKET_PARAMS } = await import('../src/farm/classifieds.js');
    const { BRUIN_SPEC } = await import('../src/vehicle/quadSpecs.js');
    const spec = BRUIN_SPEC ?? Object.values(await import('../src/vehicle/quadSpecs.js')).flat().find((s) => s?.id === 'bruin');
    const g = { specsById: { bruin: spec }, marketParams: { ...DEFAULT_MARKET_PARAMS }, market: new Market(), farm: { day: 3 }, units: [{ id: 'bruin' }], saveFarm: vi.fn(), refreshMarketViews: vi.fn() };
    expect(debugBuy({ ...g, farm: { day: 3, seeded: true } }, 'bruin')).toBeNull(); // a seeded game keeps no sale
    g.market.purse = 0;
    expect(debugBuy(g, 'bruin', () => 0.5)).toMatchObject({ specId: 'bruin', unitId: 'bruin-2', boughtDay: 3 });
    expect(g.market.ads).toEqual([]);
    expect(g.saveFarm).toHaveBeenCalled();
  });
});
