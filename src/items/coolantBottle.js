import { flushThermostat } from '../engine/coolant.js';
import { CarriedBottle } from './bottle.js';

// A bottle of coolant, which starts on the bottle shelf in the barn. Pick it up with E, carry it to a water-cooled vehicle and hold Y beside it to top
// the radiator up (the engine has to be off and cooled, or the cap spits). With the radiator full, keep holding Y on a cold engine
// and the coolant flushes through, which frees a stuck thermostat. G puts it down.

export const DEFAULT_COOLANT_BOTTLE_PARAMS = {
  pourRate: 0.08, // radiator level a second poured in (about twelve seconds from nearly dry to full)
  capSafeHeat: 0.25, // the cap won't be opened with the engine hotter than this (running heat or soak): it would scald
};

export const COOLANT_BOTTLE_PARAM_RANGES = {
  pourRate: [0.01, 1, 0.01],
  capSafeHeat: [0, 1, 0.05],
};

/**
 * One step of holding Y at a vehicle with the bottle. Changes the engine's coolant and thermostat; returns what happened:
 * 'air' (nothing to fill), 'hot' (too hot or running), 'pouring', 'full' (nothing to add, nothing stuck), 'flushing' or 'freed'.
 */
export function pourStep(engine, h, P = DEFAULT_COOLANT_BOTTLE_PARAMS) {
  if (!engine.params.waterCooled) return 'air';
  if (engine.isRunning || Math.max(engine.heat, engine.soak) > P.capSafeHeat) return 'hot';
  if (engine.coolant < 0.999) {
    engine.coolant = Math.min(1, engine.coolant + P.pourRate * h);
    return 'pouring';
  }
  if (engine.thermostat <= 0) return 'full';
  engine.thermostat = flushThermostat(engine.thermostat, h, engine.params);
  return engine.thermostat > 0 ? 'flushing' : 'freed';
}

export class CoolantBottle extends CarriedBottle {
  constructor({ params = { ...DEFAULT_COOLANT_BOTTLE_PARAMS }, ...rest }) {
    super({ name: 'coolantBottle', params, ...rest });
  }
}
