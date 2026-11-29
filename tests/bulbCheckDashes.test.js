import { describe, it, expect, vi } from 'vitest';

// Every dash and pod paints on a canvas. This one records each call and each setting, so a test can tell whether the face redrew and whether
// it drew anything different.
let log = [];
const ctx = new Proxy({}, {
  get: (t, k) => (k in t ? t[k] : (...args) => (log.push([k, ...args.map(String)]), k === 'measureText' ? { width: 10 } : new Proxy({}, { get: () => () => {} }))),
  set: (t, k, v) => (log.push([k, String(v)]), true),
});
vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });

const { buildDash } = await import('../src/vehicle/dash.js');
const { buildPod } = await import('../src/vehicle/dashPod.js');
const { DASH_LAMPS, POD_LAMPS, DEFAULT_BULB_CHECK_PARAMS: P } = await import('../src/vehicle/dashState.js');

// The key on with power, the engine running (so the charge and oil lamps are really out), and every warning off: the fuel half full, the engine cold.
const state = (sinceKeyOn) => ({
  ignition: true, keyOn: true, rpm: 2000, redline: 6000, maxRpm: 7000, speedMph: 0, fuelLevel: 0.5, reserveLevel: 0.1, gauge: { c: 15, air: 12, warm: 70, hot: 115, top: 170 },
  hours: 100, odoMiles: 1000, tripMiles: 2, seconds: 0, clock: '11:00', reverse: false, neutral: false, oilLow: false, glow: false, parkBrake: false, beltLamp: false,
  choke: 0, battery: 0.8, lightLamps: { lights: false, main: false }, indicatorLamps: { left: false, right: false }, sinceKeyOn,
});

const drawn = (face, s) => {
  log = [];
  face.update(s);
  return log.map((l) => l.join(' ')).join('\n');
};

describe('every dash and pod with lamps runs the bulb check (#164)', () => {
  const faces = [...Object.entries(DASH_LAMPS).map(([style, order]) => [style, () => buildDash(style), order]), ...Object.entries(POD_LAMPS).map(([kind, order]) => [`pod ${kind}`, () => buildPod(kind), order])];
  for (const [name, build, order] of faces) {
    it(`the ${name} lights its lamps at key-on and puts them out once the check is over`, () => {
      const face = build();
      for (let i = 0; i < 300; i++) face.update(state(Infinity)); // let the needles and counters settle, with no check going on
      const settled = drawn(face, state(Infinity));
      expect(settled, 'still moving after it settled').toBe('');
      const atKeyOn = drawn(face, state(0));
      expect(atKeyOn.length, 'the face did not redraw at key-on').toBeGreaterThan(0);
      const after = drawn(face, state(P.hold + order.length * P.step + 0.5));
      expect(after.length, 'the face did not redraw when the check ended').toBeGreaterThan(0);
      expect(after).not.toBe(atKeyOn);
    });

    if (name.startsWith('pod ')) continue; // a pod has its own bulbs: the vehicle's blown one never reaches it
    it(`the ${name} draws each lamp it checks, so a blown bulb in any one of them changes its face`, () => {
      const atKeyOn = (blownLamp) => {
        const face = build();
        for (let i = 0; i < 300; i++) face.update(state(Infinity));
        return drawn(face, { ...state(0), blownLamp });
      };
      const whole = atKeyOn(null);
      for (const lamp of order) expect(atKeyOn(lamp), `${lamp} is not a lamp the ${name} draws`).not.toBe(whole);
    });
  }
});
