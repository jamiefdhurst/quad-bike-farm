import { describe, it, expect } from 'vitest';
import { makePristine, isBrandNew, DEFAULT_PRISTINE_PARAMS, PRISTINE_PARAM_RANGES } from '../src/vehicle/pristine.ts';
import { usedSpec, FOR_SALE } from '../src/farm/classifieds.ts';
import { EngineModel } from '../src/engine/engineModel.ts';
import { createRandom, stream } from '../src/core/random.ts';
import { pickInRange } from '../src/vehicle/quadVariation.ts';
import { registerTuning, TUNE } from '../src/core/tuning.ts';
import { buildGameTree } from '../src/console/gameTree.ts';
import { resolve } from '../src/console/shell.ts';
import { categoryInSource } from './helpers/tuneSource.js';
import { allSpecs, byId, secondHand, dealt, warmTickover } from './helpers/newAndUsed.js';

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

describe('a brand-new one runs smooth (#2124)', () => {
  it('ticks over warm far smoother than a used one of its model, dealt beside it', () => {
    const used = dealt('rb300').unit;
    const fresh = dealt('rb300', { brandNew: true }).unit;
    const u = warmTickover(used.engine.params, used.spec.vibration);
    const n = warmTickover(fresh.engine.params, fresh.spec.vibration);
    console.info(`RB300 warm at tickover: used built ${used.engine.params.baseRoughness}, roughness ${u.roughness.toFixed(3)}, shake ${u.shake.toFixed(2)} mm;`
      + ` brand new built ${fresh.engine.params.baseRoughness}, roughness ${n.roughness.toFixed(3)}, shake ${n.shake.toFixed(2)} mm`);
    expect(u.running && n.running).toBe(true);
    expect(n.roughness).toBeLessThan(u.roughness / 2);
    expect(n.shake).toBeLessThan(u.shake / 2);
  });

  it("is under a third of the lowest a used RB300 can be dealt, and the same on a second load; a used one's is unchanged for the same seed", () => {
    const [least] = byId.rb300.roughnessRange;
    const first = dealt('rb300', { brandNew: true, seed: 1 }).unit.engine.params.baseRoughness;
    const second = dealt('rb300', { brandNew: true, seed: 2 }).unit.engine.params.baseRoughness; // the next day's load deals from another seed
    expect(first).toBeLessThan(least / 3);
    expect(second).toBe(first);
    expect(first).toBeCloseTo(DEFAULT_PRISTINE_PARAMS.newRoughness * least, 9);
    const used = dealt('rb300', { seed: 1 }).unit.engine.params.baseRoughness;
    const r = stream(1, 'deal');
    r(); // its idle
    expect(used).toBe(pickInRange(byId.rb300.roughnessRange, r, 0.01)); // the stream's draw, as quadVariation.ts has always made it
    expect(used).toBe(0.59);
    expect(dealt('rb300', { seed: 2 }).unit.engine.params.baseRoughness).not.toBe(used); // a used one's still varies with the seed
  });

  it('is under a third of the least for every model that can be bought new', () => {
    const rows = [];
    for (const [id, sale] of Object.entries(FOR_SALE)) {
      if (sale.vintage) continue; // never sold new
      const range = byId[id].roughnessRange;
      const fresh = dealt(id, { brandNew: true }).unit.engine.params.baseRoughness;
      rows.push(`${id} used ${range[0]} to ${range[1]}, new ${fresh}`);
      expect(fresh, id).toBeLessThanOrEqual(range[0] / 3);
      if (range[0] > 0) expect(fresh, id).toBeGreaterThan(0); // its beat stays: never perfectly smooth unless its model is
    }
    console.info(rows.join('\n'));
    expect(rows.length).toBe(Object.values(FOR_SALE).filter((s) => !s.vintage).length);
  });

  it("deals every other draw of the same seed as a used one's: the idle, the fuel, the top revs and what is drawn after", () => {
    const used = dealt('rb300', { seed: 5 });
    const fresh = dealt('rb300', { brandNew: true, seed: 5 });
    const of = ({ unit }) => [unit.dealtIdle, unit.quad.fuel.litres, unit.topRpm, unit.engine.params.stallRpm, unit.quad.params.clutchEngageRpm];
    expect(of(fresh)).toEqual(of(used));
    const next = (r) => Array.from({ length: 20 }, () => r());
    expect(next(fresh.random)).toEqual(next(used.random)); // makePristine took no draw, nor left one out
    for (const k of Object.keys(used.unit.engine.params).filter((k) => k !== 'baseRoughness' && k !== 'coldRoughness')) {
      expect(fresh.unit.engine.params[k], k).toEqual(used.unit.engine.params[k]);
    }
  });

  it('changes nothing made again: the same figures however often it is put as new', () => {
    const { unit } = dealt('t185', { brandNew: true });
    const once = [unit.engine.params.baseRoughness, unit.engine.params.coldRoughness, unit.quad.wheelShake];
    makePristine(unit, undefined);
    expect([unit.engine.params.baseRoughness, unit.engine.params.coldRoughness, unit.quad.wheelShake]).toEqual(once);
  });

  it('eases its cold running by the same fraction, yet it still wants its choke and runs clean on it', () => {
    const fresh = dealt('rb300', { brandNew: true }).unit.engine.params;
    const used = dealt('rb300').unit.engine.params;
    expect(fresh.coldRoughness).toBeCloseTo(byId.rb300.engine.coldRoughness * DEFAULT_PRISTINE_PARAMS.newRoughness, 9);
    const cold = (params, seed) => new EngineModel({ ...params, initialTemperature: 0 }, { random: createRandom(seed) });
    const crank = (e, choke) => {
      e.setIgnition(true);
      for (let i = 0; i < 4 * 60 && !e.isRunning; i++) e.update(1 / 60, { starter: true, choke });
      e.update(1 / 60, { choke });
      return e.isRunning;
    };
    // Choke as a rider gives it: full to start, eased off as it warms, just rich of what it needs.
    const choke = (e) => Math.min(1, Math.max(0, (fresh.coldEnrichmentNeed * (1 - e.temperature)) / fresh.chokeEnrichment + 0.05));
    let withoutChoke = 0;
    for (let seed = 1; seed <= 10; seed++) {
      if (crank(cold(fresh, seed), 0)) withoutChoke++;
      const e = cold(fresh, seed);
      expect(crank(e, 1), `seed ${seed} on the choke`).toBe(true);
      let misfires = 0;
      for (let i = 0; i < 120 * 60; i++) {
        e.update(1 / 60, { choke: choke(e) });
        expect(e.isRunning, `seed ${seed} stalled at ${(i / 60).toFixed(1)} s`).toBe(true);
        expect(e.erratic).toBe(0);
        misfires += e.pulses.filter((p) => p.type === 'misfire').length;
      }
      const u = cold(used, seed);
      crank(u, 1);
      let usedMisfires = 0;
      for (let i = 0; i < 120 * 60 && u.isRunning; i++) {
        u.update(1 / 60, { choke: choke(u) });
        usedMisfires += u.pulses.filter((p) => p.type === 'misfire').length;
      }
      expect(misfires, `seed ${seed}`).toBeLessThanOrEqual(usedMisfires);
    }
    expect(withoutChoke).toBe(0); // stone cold with no choke it doesn't fire: that is the mixture, which a new one shares
  });

  it('roughens with wear as any does, from its lower start', () => {
    const fresh = dealt('rb300', { brandNew: true }).unit.engine.params;
    const used = { ...fresh, baseRoughness: byId.rb300.roughnessRange[0] }; // the smoothest a used one is dealt
    const warmAt = (params, wear) => {
      const e = new EngineModel({ ...params, initialTemperature: 1 }, { random: createRandom(3) });
      e.wear = wear;
      e.update(1 / 60, {});
      return e.roughness;
    };
    const wears = [0, 0.2, 0.4, 0.6, 0.8, 1];
    const n = wears.map((w) => warmAt(fresh, w));
    const u = wears.map((w) => warmAt(used, w));
    console.info(wears.map((w, i) => `wear ${w}: new ${n[i].toFixed(3)}, least used ${u[i].toFixed(3)}`).join('\n'));
    for (let i = 1; i < wears.length; i++) {
      expect(n[i]).toBeGreaterThanOrEqual(n[i - 1]);
      if (n[i] < 1) expect(n[i] - n[i - 1]).toBeCloseTo(wears[i] - wears[i - 1], 6); // wear adds as it does to any
      expect(n[i]).toBeLessThanOrEqual(u[i]); // only its lower start makes it smoother
      expect(u[i] - n[i]).toBeLessThanOrEqual(used.baseRoughness - fresh.baseRoughness + 1e-9);
    }
    expect(n.at(-1)).toBe(1); // worn out, it is as rough as any
  });

  it("eases only the looseness a model's wheels have of their own: the T185's, not the RB300's", () => {
    const f = DEFAULT_PRISTINE_PARAMS.newRoughness;
    expect(dealt('t185', { brandNew: true }).unit.quad.wheelShake).toBeCloseTo(byId.t185.wheelShake - (1 - f) * byId.t185.looseShake, 9);
    expect(dealt('t185').unit.quad.wheelShake).toBe(byId.t185.wheelShake);
    expect(dealt('rb300', { brandNew: true }).unit.quad.wheelShake).toBe(dealt('rb300').unit.quad.wheelShake);
    for (const s of allSpecs.filter((s) => s.looseShake)) {
      expect(FOR_SALE[s.id] && !FOR_SALE[s.id].vintage, `${s.id} is never sold new`).toBeTruthy();
      expect(s.looseShake).toBeLessThanOrEqual(s.wheelShake);
    }
  });

  it('takes its fraction from the Tune tab and the console, as tune.brand-new.newRoughness, for the next one dealt', () => {
    const P = { ...DEFAULT_PRISTINE_PARAMS };
    registerTuning(TUNE.engines, 'Brand new', P, PRISTINE_PARAM_RANGES);
    const { node, error } = resolve(buildGameTree({ units: [], companions: [], weather: {} }, {}), 'tune.brand-new.newRoughness');
    expect(error).toBeUndefined();
    expect(node.get()).toBe(0.3);
    expect([node.min, node.max]).toEqual([0, 1]);
    node.set(0.5);
    expect(dealt('rb300', { brandNew: true, params: P }).unit.engine.params.baseRoughness).toBeCloseTo(0.5 * byId.rb300.roughnessRange[0], 9);
    expect(categoryInSource('Brand new')).toBe(TUNE.engines);
  });
});
