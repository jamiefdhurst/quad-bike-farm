import { describe, it, expect } from 'vitest';
import { bulbCheck, lampStates, keyOnClock, DASH_LAMPS, POD_LAMPS, WARNING_LAMPS, DEFAULT_BULB_CHECK_PARAMS as P } from '../src/vehicle/dashState.ts';
import { dealBlownBulb, bulbLamps, QuirkSet } from '../src/vehicle/quirks.ts';
import { DASH_STYLES } from '../src/vehicle/dash.ts';
import { setBlownBulb } from '../src/debug/vehicleDebug.ts';
import { buildGameTree } from '../src/console/gameTree.ts';
import { createRandom, stream } from '../src/core/random.ts';

const dark = (order) => Object.fromEntries(order.map((k) => [k, false]));
// Which lamps are lit at each moment after the key goes on, sampled every 0.05 s.
const sweep = (order, extra = {}) => {
  const out = [];
  for (let t = 0; t < P.hold + order.length * P.step + 0.5; t += 0.05) out.push({ t, lit: bulbCheck(dark(order), order, { ignition: true, sinceKeyOn: t, ...extra }) });
  return out;
};
// When each lamp goes out for good.
const outAt = (order, extra) => {
  const s = sweep(order, extra);
  return order.map((k) => s.find((f) => !f.lit[k])?.t ?? null);
};

describe('the bulb check at key-on (#164)', () => {
  for (const [style, order] of Object.entries({ ...DASH_LAMPS, ...Object.fromEntries(Object.entries(POD_LAMPS).map(([k, v]) => [`pod ${k}`, v])) })) {
    it(`lights every lamp on the ${style} dash for about a second, then they go out one by one`, () => {
      const first = bulbCheck(dark(order), order, { ignition: true, sinceKeyOn: 0 });
      expect(order.every((k) => first[k])).toBe(true);
      const outs = outAt(order);
      expect(outs.every((t) => t !== null)).toBe(true);
      expect(outs[0]).toBeGreaterThanOrEqual(0.9);
      expect(outs[0]).toBeLessThanOrEqual(1.2);
      for (let i = 1; i < outs.length; i++) expect(outs[i]).toBeGreaterThan(outs[i - 1]); // one at a time, in order
    });
  }

  it('leaves a lamp lit after its turn if its warning is really on, and does nothing with the key off', () => {
    const order = DASH_LAMPS.bruin;
    expect(bulbCheck({ fuel: true, temp: false }, order, { ignition: true, sinceKeyOn: 10 })).toEqual({ fuel: true, temp: false });
    expect(bulbCheck(dark(order), order, { ignition: false, sinceKeyOn: 0 })).toEqual(dark(order));
    expect(bulbCheck(dark(order), order, { ignition: true })).toEqual(dark(order)); // no key-on seen: no check
  });

  it('counts from the moment the key goes on with power', () => {
    let t = Infinity;
    t = keyOnClock(t, true, 0.1);
    expect(t).toBe(Infinity); // on before anyone looked
    t = keyOnClock(t, false, 0.1);
    expect(t).toBe(0);
    t = keyOnClock(keyOnClock(t, true, 0.1), true, 0.1);
    expect(t).toBeCloseTo(0.2, 9);
  });

  it('names only lamps its dash style has, and only styles that exist', () => {
    for (const style of Object.keys(DASH_LAMPS)) expect(DASH_STYLES).toContain(style);
  });
});

describe('a blown bulb (#164)', () => {
  const hot = { ignition: true, gauge: { c: 150, air: 12, warm: 70, hot: 115, top: 170 }, fuelLevel: 0.05, reserveLevel: 0.1, reverse: true, neutral: false, oilLow: true };

  it('stays dark at key-on and when its warning is on', () => {
    const real = lampStates(hot, DASH_LAMPS.bruin);
    expect(real.temp).toBe(true);
    for (const sinceKeyOn of [0, 0.5, 1.1, 5, Infinity]) {
      const l = lampStates({ ...hot, sinceKeyOn, blownLamp: 'temp' }, DASH_LAMPS.bruin);
      expect(l.temp, `at ${sinceKeyOn} s`).toBe(false);
      expect(l.fuel).toBe(true); // the others still work
    }
    const s = sweep(DASH_LAMPS.tor, { blownLamp: 'oil' });
    expect(s.some((f) => f.lit.oil)).toBe(false);
    expect(s[0].lit.charge).toBe(true);
  });

  it('is one warning lamp on one vehicle, the same each time from the same farm seed', () => {
    const fleet = ['farm300', 'bruin', 'ursa', 'rb300', 'hornet', 'asp'].map((id) => ({ id, dashStyle: id === 'asp' ? 'kidsKey' : id }));
    const deal = (seed) => dealBlownBulb(fleet, createRandom(seed));
    expect(deal(7)).toEqual(deal(7));
    const seen = new Set();
    for (let seed = 1; seed < 200; seed++) {
      const b = deal(seed);
      expect(['farm300', 'bruin', 'ursa']).toContain(b.id); // the rb300's only lamps are R and N, the hornet and kids' quad have none
      expect(WARNING_LAMPS).toContain(b.lamp);
      expect(bulbLamps(fleet.find((f) => f.id === b.id).dashStyle)).toContain(b.lamp);
      seen.add(`${b.id}.${b.lamp}`);
    }
    expect(seen.size).toBe(5); // farm300 oil, bruin fuel and temp, ursa temp and fuel
    expect(dealBlownBulb([{ id: 'hornet', dashStyle: 'hornet' }], createRandom(1))).toBe(null);
  });

  it('can be set and cleared from the Vehicles tab and at vehicle.<id>.quirks.blownBulb', () => {
    const q = new QuirkSet([], undefined, stream(1, 'test'));
    setBlownBulb(q, 'fuel');
    expect(q.blownLamp).toBe('fuel');
    setBlownBulb(q, 'none');
    expect(q.blownLamp).toBe(null);

    const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : deep()), apply: () => deep() });
    const standIn = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : deep()) });
    const unit = standIn({ id: 'bruin', name: 'Bruin', spec: { id: 'bruin', dashStyle: 'bruin' }, bodyAge: null, barnFind: null, quad: standIn({ quirks: q }) });
    const quirks = buildGameTree(standIn({ units: [unit], companions: [], weather: {}, podRack: { podOn: () => null } }), {}).children().vehicle.children().bruin.children().quirks.children();
    expect(quirks.blownBulb.get()).toBe('none');
    quirks.blownBulb.set('temp');
    expect([q.blownLamp, quirks.blownBulb.get()]).toEqual(['temp', 'temp']);
    quirks.blownBulb.set('none');
    expect(q.blownLamp).toBe(null);
  });
});
