import { describe, it, expect } from 'vitest';
import { CONTEXTS } from '../src/input/controlMap.ts';
import { canBind } from '../src/input/keyMap.ts';
import { RIDES_LEFT_OUT, RIDE_KEYS, RIDE_MIN_M } from '../tools/smokeActions.mjs';

// The smoke test's rides press the keys a player would (#1990): these hold what it presses to the key map, so a key moved there moves here.
const ride = (key) => CONTEXTS.ride.keys.find(([code, mode]) => code === key && mode === 'press')?.[2];

describe('the smoke test rides with the keys a player uses', () => {
  it('the throttle, the parking brake and first gear are the riding keys that do those things', () => {
    expect(ride(RIDE_KEYS.throttle)).toBe('Throttle');
    expect(ride(RIDE_KEYS.parkBrake)).toMatch(/^Parking brake/);
    expect(ride(RIDE_KEYS.first)).toBe('Gear 1');
  });

  it('the clutch is Shift, a key the key map keeps fixed', () => {
    expect(RIDE_KEYS.clutch).toMatch(/^Shift/);
    expect(canBind(RIDE_KEYS.clutch)).toBe(false);
  });

  it('a ride has to move its vehicle half a metre, and a ride left out says why', () => {
    expect(RIDE_MIN_M).toBe(0.5);
    for (const r of RIDES_LEFT_OUT) expect(r.why.length, r.name).toBeGreaterThan(20);
  });
});
