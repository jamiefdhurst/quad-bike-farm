import { describe, it, expect } from 'vitest';
import { EngineModel } from '../../src/engine/engineModel.ts';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/engineParams.ts';
import { QUAD_SPECS, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC } from '../../src/vehicle/quadSpecs.ts';
import { tempGaugeFraction, WARM_AT, HOT_FROM } from '../../src/vehicle/tempGauge.ts';

// What tests/overheat.test.js and the radiators' files share (#2022): each radiator revved hard is a file of three, as an hour of each at
// half-second steps was most of the time the one file took.

export const seeded = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** Where an engine's needle is. */
export const needle = (e) => tempGaugeFraction(e.gauge, true, e.overheat);

// Each vehicle with a radiator, built from its own spec: how long it lasts revved hard standing still (#860).
export const ADDER_SPEC = QUAD_SPECS.find((s) => s.id === 'adder');
export const BRUIN_SPEC = QUAD_SPECS.find((s) => s.id === 'bruin');
export const RADIATORS = [
  ['Adder', ADDER_SPEC, 120],
  ['Bruin', BRUIN_SPEC, 240],
  ['Finch', FINCH_SPEC, 240],
  ['Griffin', GRIFFIN_SPEC, 240],
  ['Vauclair', VAUCLAIR_SPEC, 240],
  ['Yak', YAK_SPEC, 240],
  ['Tor', TOR_SPEC, 300],
  ['Crag', CRAG_SPEC, 300],
  ['Hartley', HARTLEY_SPEC, null],
];

/** A warm, running engine from a vehicle's spec, on a day of `dayTemp` °C, with its setup (`coolant`, `thermostat`) applied first. */
export function vehicleEngine(spec, dayTemp, setup = {}) {
  const e = new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...spec.engine }, { random: seeded(5) });
  const diesel = spec.engine.runsOnDiesel ? 1 : 0;
  e.dayTemp = dayTemp;
  e.setTemperature(1);
  Object.assign(e, setup);
  e.setIgnition(true);
  for (let t = 0; t < 4; t += 0.05) e.update(0.05, { diesel, dayTemp }); // (the glow plugs)
  for (let t = 0; t < 20 && !e.isRunning; t += 0.05) e.update(0.05, { starter: true, choke: diesel ? 0 : 0.15, diesel, dayTemp });
  expect(e.isRunning, spec.id).toBe(true);
  return { e, diesel };
}

/** Runs it `seconds` with the same controls: when it first ran too hot, when it stalled from heat, and the needle when it first lost power. */
export function hold(spec, seconds, controls, setup) {
  const { e, diesel } = vehicleEngine(spec, controls.dayTemp, setup);
  const out = { e, hotAt: null, stallAt: null, needleAtHot: null, maxHot: 0 };
  for (let t = 0; t < seconds; t += 0.5) {
    if (spec.engine.strokes === 2) e.fouling = 0; // (a two-stroke idling for ages oils its plug: not what this is about)
    e.update(0.5, { diesel, ...controls });
    out.maxHot = Math.max(out.maxHot, e.hot);
    if (out.hotAt === null && e.hot > 0) {
      out.hotAt = t;
      out.needleAtHot = needle(e);
    }
    if (e.events.some((x) => x.type === 'overheated')) {
      out.stallAt = t;
      break;
    }
  }
  return out;
}

export const REVVED = { throttle: 1, ambient: 0.5, dayTemp: 12 }; // held near the limiter standing still on a mild day

/** The tests of each radiator in `names` (RADIATORS' first column). */
export function radiatorSuite(names) {
  describe('each radiator, revved hard standing still (#860)', () => {
    for (const [name, spec, seconds] of RADIATORS.filter(([n]) => names.includes(n))) {
      it(`${name}: idles an hour in full sun on the hottest day without running hot`, () => {
        const r = hold(spec, 3600, { ambient: 1, dayTemp: 29 });
        expect(r.maxHot).toBe(0);
        expect(r.e.isRunning).toBe(true);
        expect(needle(r.e)).toBeGreaterThan(WARM_AT - 0.02);
        expect(needle(r.e)).toBeLessThan(HOT_FROM); // mid-band while the fan copes
      });

      it(`${name}: stays cool riding along at speed on a warm sunny day`, () => {
        const r = hold(spec, 1800, { throttle: 0.6, driveLoad: 0.5, speed: 12, ambient: 1, dayTemp: 25 });
        expect(r.maxHot).toBe(0);
      });

      if (seconds) {
        it(`${name}: gets hot in about ${seconds / 60} minutes held near the limiter, the needle in the red before the power goes`, () => {
          const r = hold(spec, 1200, REVVED);
          expect(r.hotAt).not.toBeNull();
          expect(r.hotAt).toBeGreaterThan(seconds * 0.75);
          expect(r.hotAt).toBeLessThan(seconds * 1.25);
          expect(r.needleAtHot).toBeGreaterThanOrEqual(HOT_FROM - 0.005);
        });
      } else {
        it(`${name}: never runs hot at full revs standing still, even in full sun on the hottest day`, () => {
          const r = hold(spec, 1800, { throttle: 1, ambient: 1, dayTemp: 29 });
          expect(r.maxHot).toBe(0);
          expect(r.e.isRunning).toBe(true);
        });
      }

      it(`${name}: dry, it runs hot idling within about a minute and stalls within three, on a frosty day or a hot one`, () => {
        for (const day of [{ ambient: 0, dayTemp: -5 }, { ambient: 1, dayTemp: 28 }]) {
          const r = hold(spec, 600, day, { coolant: 0 });
          expect(r.hotAt).toBeLessThan(90);
          expect(r.stallAt).not.toBeNull();
          expect(r.stallAt).toBeLessThan(180);
          expect(r.needleAtHot).toBeGreaterThanOrEqual(HOT_FROM - 0.005);
        }
      });
    }
  });
}
