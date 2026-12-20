import { describe, it, expect } from 'vitest';
import { makePristine, isBrandNew } from '../src/vehicle/pristine.ts';
import { Faults } from '../src/vehicle/faults.ts';
import { QuirkSet } from '../src/vehicle/quirks.ts';
import { TyreSet, dealTyres } from '../src/vehicle/tyres.ts';
import { MotWear } from '../src/farm/mot.ts';
import { BrakeState } from '../src/vehicle/brakeState.ts';
import { CarbIcing } from '../src/vehicle/carbIcing.ts';
import { FrozenCable } from '../src/vehicle/frozenCable.ts';
import { FuelSystem, DEFAULT_FUEL_PARAMS } from '../src/vehicle/fuelSystem.ts';
import { createRandom, stream } from '../src/core/random.ts';
import { usedSpec } from '../src/farm/classifieds.ts';
import * as specModule from '../src/vehicle/quadSpecs.ts';

const allSpecs = Object.values(specModule).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((s) => s && typeof s === 'object' && typeof s.id === 'string' && 'bodyColor' in s);
const byId = Object.fromEntries(allSpecs.map((s) => [s.id, s]));

// A unit as the load leaves a second-hand one: worn, faulty, tinkered with, odd tyres, quirks and MOT wear.
function secondHand(spec) {
  const faults = new Faults(undefined, stream(1, 'test'));
  faults.leave('carb', 0.8);
  faults.leave('puncture', 0.6);
  const motWear = new MotWear();
  motWear.deal(createRandom(3));
  const tyres = new TyreSet({ ...dealTyres(createRandom(4)), tread: { front: 0.4, rear: 0.1 }, brand: { front: 'trackmaster', rear: 'other' } });
  return {
    spec,
    engine: { wear: 0.6, fouling: 0.3, clog: 0.4, silencerBlown: 0.4, coolant: 0.3, coolantLeak: 2, thermostat: 1, battery: 0.5 },
    leftovers: { stock: {}, settings: { limiter: 2 } },
    quad: {
      startTrouble: 2, faults, motWear, tyres,
      quirks: Object.assign(new QuirkSet(['hornFlaky', 'tapStiff'], undefined, stream(1, 'test')), { blownLamp: 'oil' }),
      sump: { level: 0.3 },
      fuel: Object.assign(new FuelSystem({ ...DEFAULT_FUEL_PARAMS }), { water: 0.05 }),
      brakes: Object.assign(new BrakeState(undefined, stream(1, 'test')), { binding: true }),
      iceCable: new FrozenCable(undefined, stream(1, 'test')), carbIce: new CarbIcing(),
      sticky: { stuck: true },
    },
  };
}

describe('a brand-new vehicle (#1694)', () => {
  it('starts with no faults, no tinkering, no engine wear, new tyres, no quirks and no MOT wear', () => {
    const unit = secondHand(usedSpec(byId.bruin, { specId: 'bruin', colour: 0x1d4fa3, hours: 1, miles: 0, wear: 0, bodyWear: 0, brandNew: true }));
    const h = makePristine(unit, undefined);
    expect(h).toEqual({ wear: 0, faults: [], tinker: null, lastRider: null });
    expect(unit.engine.wear).toBe(0);
    expect(unit.engine.coolantLeak).toBe(0);
    expect(unit.quad.faults.has('carb')).toBe(false);
    expect(unit.quad.faults.has('puncture')).toBe(false);
    expect(unit.leftovers).toBeNull();
    expect(unit.quad.quirks.kinds).toEqual([]);
    expect(unit.quad.quirks.blownLamp ?? null).toBeNull();
    expect(unit.quad.quirks.tapStiff).toBe(0);
    expect(unit.quad.tyres.tread).toEqual({ front: 1, rear: 1 });
    expect(new Set(unit.quad.tyres.psi).size).toBe(1);
    expect(unit.quad.tyres.brand.front).toBe(unit.quad.tyres.brand.rear);
    expect([unit.quad.motWear.bulbs, unit.quad.motWear.blades, unit.quad.motWear.horn]).toEqual([0, 0, 0]);
    expect(unit.quad.brakes.binding).toBe(false);
    expect(unit.quad.sticky).toBeNull();
  });

  it('is bought with no body wear and no engine wear to deal, and says it is brand new; a second-hand one does not', () => {
    const spec = usedSpec(byId.bruin, { specId: 'bruin', colour: 0x1d4fa3, hours: 1, miles: 0, wear: 0, bodyWear: 0, brandNew: true });
    expect(spec.bodyWear).toBe(0);
    expect(spec.wearRange).toEqual([0, 0]);
    expect(isBrandNew({ spec })).toBe(true);
    const old = usedSpec(byId.bruin, { specId: 'bruin', colour: 0x1d4fa3, hours: 300, miles: 0, wear: 0.4, bodyWear: 0.4 });
    expect(isBrandNew({ spec: old })).toBe(false);
    expect(old.wearRange[1]).toBeGreaterThan(0);
  });
});

describe('a brand-new one\'s meters (#1694)', () => {
  it('read what the ad said, give or take a tenth', () => {
    const spec = usedSpec(byId.crag, { specId: 'crag', colour: 0x3f5f7a, hours: 0, miles: 19, wear: 0, bodyWear: 0, brandNew: true });
    expect(spec.odoRange[1]).toBeLessThan(20);
    expect(spec.odoRange[1]).toBeGreaterThan(spec.odoRange[0]);
  });
});
