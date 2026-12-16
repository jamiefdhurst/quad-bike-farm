import { describe, it, expect } from 'vitest';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { DEFAULT_FUEL_PARAMS } from '../src/vehicle/fuelSystem.ts';
import { captureStock } from '../src/vehicle/tuneUp.ts';

// The stock snapshot reads the spec's safe idle and idle range by name (#1891): its safe idle is the spec's, else the bottom of its
// range, else the warm idle; its top idle the top of the range, else the warm idle.
const target = (spec) => ({
  engine: { ...DEFAULT_ENGINE_PARAMS, idleRpmWarm: 1000 },
  vehicle: { ...DEFAULT_VEHICLE_PARAMS },
  fuel: { ...DEFAULT_FUEL_PARAMS },
  smoke: { warmDensity: 0.2 },
  spec,
});

describe('captureStock: the safe and top idle', () => {
  it('takes both from the idle range', () => {
    const s = captureStock(target({ idleRange: [850, 1150] }));
    expect([s.safeIdle, s.topIdle]).toEqual([850, 1150]);
  });

  it('takes the safe idle from the spec before the range', () => {
    const s = captureStock(target({ safeIdle: 700, idleRange: [850, 1150] }));
    expect([s.safeIdle, s.topIdle]).toEqual([700, 1150]);
  });

  it('falls back to the warm idle with neither', () => {
    const s = captureStock(target({}));
    expect([s.safeIdle, s.topIdle]).toEqual([1000, 1000]);
    expect(Object.keys(s)).toEqual(['safeIdle', 'topIdle', 'engine', 'vehicle', 'fuel', 'smoke']);
  });
});
