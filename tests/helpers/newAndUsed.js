// A vehicle dealt as the game deals one, second-hand or brand new, and its engine run warm at tickover into its own vibration (#1694, #2124).
// The deal is the load's and the mover's: the model's roughness and fuel drawn from a stream (vehicle/quadVariation.ts applyVariation), then,
// for a brand-new one, made as it left the factory (vehicle/pristine.ts makePristine, which farm/boughtCondition.ts runs).

import { Faults } from '../../src/vehicle/faults.ts';
import { QuirkSet } from '../../src/vehicle/quirks.ts';
import { TyreSet, dealTyres } from '../../src/vehicle/tyres.ts';
import { MotWear } from '../../src/farm/mot.ts';
import { BrakeState } from '../../src/vehicle/brakeState.ts';
import { CarbIcing } from '../../src/vehicle/carbIcing.ts';
import { FrozenCable } from '../../src/vehicle/frozenCable.ts';
import { FuelSystem, DEFAULT_FUEL_PARAMS } from '../../src/vehicle/fuelSystem.ts';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/engineParams.ts';
import { EngineModel } from '../../src/engine/engineModel.ts';
import { VibrationModel } from '../../src/vibration/vibrationModel.ts';
import { DEFAULT_VIBRATION_PARAMS } from '../../src/vibration/vibrationParams.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../../src/vehicle/vehicleParams.ts';
import { applyIdle, applyTopRpm, applyVariation, pickIdle } from '../../src/vehicle/quadVariation.ts';
import { makePristine } from '../../src/vehicle/pristine.ts';
import { createRandom, stream } from '../../src/core/random.ts';
import { usedSpec } from '../../src/farm/classifieds.ts';
import * as specModule from '../../src/vehicle/quadSpecs.ts';

export const allSpecs = Object.values(specModule).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((s) => s && typeof s === 'object' && typeof s.id === 'string' && 'bodyColor' in s);
export const byId = Object.fromEntries(allSpecs.map((s) => [s.id, s]));

/** A unit as the load leaves a second-hand one: worn, faulty, tinkered with, odd tyres, quirks and MOT wear, its engine on its spec's numbers. */
export function secondHand(spec) {
  const faults = new Faults(undefined, stream(1, 'test'));
  faults.leave('carb', 0.8);
  faults.leave('puncture', 0.6);
  const motWear = new MotWear();
  motWear.deal(createRandom(3));
  const tyres = new TyreSet({ ...dealTyres(createRandom(4)), tread: { front: 0.4, rear: 0.1 }, brand: { front: 'trackmaster', rear: 'other' } });
  tyres.useStock(spec.tyrePsi); // on its kind's own pressures, as vehicle/quad.ts puts a dealt set (#2183)
  return {
    spec,
    engine: {
      wear: 0.6, fouling: 0.3, clog: 0.4, silencerBlown: 0.4, coolant: 0.3, coolantLeak: 2, thermostat: 1, battery: 0.5,
      params: { ...DEFAULT_ENGINE_PARAMS, ...spec.engine },
    },
    leftovers: { stock: {}, settings: { limiter: 2 } },
    quad: {
      startTrouble: 2, faults, motWear, tyres,
      quirks: Object.assign(new QuirkSet(['hornFlaky', 'tapStiff'], undefined, stream(1, 'test')), { blownLamp: 'oil' }),
      sump: { level: 0.3 },
      fuel: Object.assign(new FuelSystem({ ...DEFAULT_FUEL_PARAMS, ...spec.fuel }), { water: 0.05 }),
      brakes: Object.assign(new BrakeState(undefined, stream(1, 'test')), { binding: true }),
      iceCable: new FrozenCable(undefined, stream(1, 'test')), carbIce: new CarbIcing(),
      sticky: { stuck: true },
      wheelShake: spec.wheelShake ?? 0.6, // as vehicle/quad.ts takes it
      params: { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle },
    },
  };
}

/** What an ad for a brand-new one of `id` says, as the cork board deals one (farm/classifieds.ts makeAd). */
export const newRecord = (id) => ({ specId: id, colour: byId[id].bodyColor, hours: 0.2, miles: 0, wear: 0, bodyWear: 0, brandNew: true });

/**
 * One of model `id` dealt from `stream(seed, 'deal')` as a late quad is (farm/deliveryJoin.ts addLateQuad: its idle, then its roughness and fuel,
 * then its top revs): the farm's own (its model's spec) or one bought brand new. Returns the unit and the stream, so what is drawn after it can
 * be compared.
 */
export function dealt(id, { brandNew = false, seed = 1, params } = {}) {
  const spec = brandNew ? usedSpec(byId[id], newRecord(id)) : byId[id];
  const unit = secondHand(spec);
  const random = stream(seed, 'deal');
  const e = unit.engine.params;
  unit.dealtIdle = applyIdle(e, unit.quad.params, pickIdle(spec.idleRange ?? [e.idleRpmWarm, e.idleRpmWarm], random));
  unit.variation = applyVariation(spec, e, unit.quad.fuel, random);
  unit.topRpm = applyTopRpm(spec, e, random);
  if (brandNew) makePristine(unit, undefined, params);
  return { unit, random };
}

/**
 * Runs `params` (an engine's) warm at tickover for `seconds` after a settle, kicking a vibration model of `vibration` as the game does
 * (vehicle/quadUnit.ts), and returns its mean roughness and the body's shake: the root mean square of how far the body moves half a metre
 * out from its middle (its heave, and its pitch and roll at that lever), in millimetres. No wear on either, so only what was dealt differs.
 */
export function warmTickover(params, vibration, { seconds = 20, seed = 7 } = {}) {
  const e = new EngineModel({ ...params, initialTemperature: 1 }, { random: createRandom(seed) });
  e.setIgnition(true);
  for (let i = 0; i < 600 && !e.isRunning; i++) e.update(1 / 60, { starter: true });
  const v = new VibrationModel({ ...DEFAULT_VIBRATION_PARAMS, ...vibration }, { random: createRandom(seed + 1) });
  const dt = 1 / 60;
  let rough = 0;
  let sq = 0;
  let n = 0;
  for (let t = 0; t < seconds + 3; t += dt) {
    e.update(dt, {});
    v.update(dt, e);
    if (t < 3) continue; // settled first
    rough += e.roughness;
    sq += v.body.heave ** 2 + (0.5 * v.body.pitch) ** 2 + (0.5 * v.body.roll) ** 2;
    n++;
  }
  return { running: e.isRunning, roughness: rough / n, shake: Math.sqrt(sq / n) * 1000 };
}
