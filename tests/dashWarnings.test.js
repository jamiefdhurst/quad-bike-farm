import { describe, it, expect, vi } from 'vitest';

// Every dash and pod paints on a canvas. This one records each colour set on it, and the wrapped warnSymbol notes the colour each warning
// symbol was painted in, so a test can compare a lit warning with an unlit one as the rider would see them (#254: the Bruin's lit and unlit
// thermometers were two dark shapes on its cyan LCD, about the same, so you couldn't tell it was hot).
let painted = [];
let stroke = '';
const ctx = new Proxy({}, {
  get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : () => new Proxy({}, { get: () => () => {} })),
  set: (t, k, v) => ((k === 'strokeStyle' ? (stroke = String(v)) : 0), true),
});
vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
vi.mock('../src/vehicle/dashParts.js', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    warnSymbol: (c, kind, ...rest) => {
      real.warnSymbol(c, kind, ...rest);
      painted.push([kind, stroke]); // every symbol sets its stroke to the colour it is painted in
    },
  };
});

const { buildDash } = await import('../src/vehicle/dash.js');
const { buildPod } = await import('../src/vehicle/dashPod.js');

// The key on, the engine running, past the bulb check and in the on half of a flash. Cold and half full, or hot and on reserve.
const state = (warn, seconds = 0) => ({
  ignition: true, keyOn: true, rpm: 2000, redline: 6000, maxRpm: 7000, speedMph: 0, fuelLevel: warn ? 0.05 : 0.5, reserveLevel: 0.1,
  gauge: { c: warn ? 150 : 70, air: 12, warm: 70, hot: 115, top: 170 }, hours: 100, odoMiles: 1000, tripMiles: 2, seconds, clock: '11:00',
  reverse: false, neutral: false, oilLow: false, glow: false, parkBrake: false, beltLamp: false, choke: 0, battery: 0.8,
  lightLamps: { lights: false, main: false }, indicatorLamps: { left: false, right: false }, sinceKeyOn: Infinity,
});

/** The colour each symbol of `kind` was painted in once the face has settled on a state (the cars' needles ease towards it). */
function symbols(face, s, kind) {
  for (let i = 0; i < 300; i++) face.update(s);
  face.update({ ...s, ignition: false });
  painted = [];
  face.update(s);
  return painted.filter(([k]) => k === kind).map(([, c]) => c);
}

const rgb = (c) => {
  const hex = /^#[0-9a-f]{3}$/i.test(c) ? `#${[...c.slice(1)].map((h) => h + h).join('')}` : c; // #bbb is #bbbbbb
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  expect(m, `${c} is not a #rgb or #rrggbb colour`).not.toBeNull();
  return m.slice(1).map((h) => parseInt(h, 16));
};
/** How far apart two colours are, 0 to 441: a lit warning has to stand out from its unlit self by more than CONTRAST. */
const apart = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
const CONTRAST = 80; // the Bruin's were 42 apart before #254; red against amber on the digital pod is about 100

const FACES = {
  temp: ['bruin', 'ursa', 'utv', 'tractor', 'tor', 'crag', 'finch', 'griffin', 'vauclair', 'pod analogue', 'pod digital'],
  fuel: ['bruin', 'ursa', 'pod analogue', 'pod digital'],
};
const build = (name) => (name.startsWith('pod ') ? buildPod(name.slice(4)) : buildDash(name));

describe('a lit warning stands out from an unlit one on every dash and pod (#254)', () => {
  for (const [kind, faces] of Object.entries(FACES)) {
    for (const name of faces) {
      it(`the ${name} shows its ${kind} warning`, () => {
        const off = symbols(build(name), state(false), kind);
        const on = symbols(build(name), state(true), kind);
        expect(on.length, 'no symbol drawn').toBeGreaterThan(0);
        expect(on.length).toBe(off.length);
        const gaps = on.map((c, i) => apart(c, off[i]));
        expect(Math.max(...gaps), `lit ${on} against unlit ${off}`).toBeGreaterThan(CONTRAST);
      });
    }
  }

  it('flashes the Bruin\'s and the digital pod\'s thermometer about twice a second, and leaves the fuel pump steady', () => {
    for (const name of ['bruin', 'pod digital']) {
      const at = (seconds, kind) => symbols(build(name), state(true, seconds), kind)[0];
      expect(at(0.3, 'temp'), name).not.toBe(at(0, 'temp'));
      expect(at(0.5, 'temp'), name).toBe(at(0, 'temp'));
      expect(at(0.3, 'fuel'), name).toBe(at(0, 'fuel'));
    }
  });

  it('paints the Bruin\'s unlit segments in its LCD\'s ghost, not a dark grey like the lit ones', () => {
    const [temp] = symbols(build('bruin'), state(false), 'temp');
    expect(temp).toBe('#55bfbb');
  });
});
